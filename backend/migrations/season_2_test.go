package migrations

import (
	"encoding/json"
	"regexp"
	"strings"
	"testing"
	"unicode/utf8"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The catalog gets Season 2's dungeons, each after the last of its category, and the combat power
// its dungeons ask for; everything else of an entry stays. The class roles get the Brawler.
func TestTheGameRulesGetSeasonTwo(t *testing.T) {
	app := newMigratedApp(t)
	collection, err := app.FindCollectionByNameOrId("odyle_settings")
	if err != nil {
		t.Fatal(err)
	}
	record := core.NewRecord(collection)
	record.Set("odylePerCube", 40)
	run := func(dungeons, roles string) (string, string) {
		t.Helper()
		record.Set("dungeons", json.RawMessage(dungeons))
		record.Set("classRoles", json.RawMessage(roles))
		if err := app.Save(record); err != nil {
			t.Fatal(err)
		}
		if err := seasonTwoRulesUp(app); err != nil {
			t.Fatal(err)
		}
		fresh, err := app.FindRecordById("odyle_settings", record.Id)
		if err != nil {
			t.Fatal(err)
		}
		record = fresh
		return fresh.GetString("dungeons"), fresh.GetString("classRoles")
	}
	names := func(raw string) string {
		t.Helper()
		var list []struct {
			Name  string
			Modes []struct{ CombatPower int64 }
		}
		if err := json.Unmarshal([]byte(raw), &list); err != nil {
			t.Fatal(err)
		}
		out := []string{}
		for _, d := range list {
			for _, mode := range d.Modes {
				d.Name += " " + string(rune('0'+mode.CombatPower/60000))
			}
			out = append(out, d.Name)
		}
		return strings.Join(out, ", ")
	}
	dungeons, roles := run(`[{"name":"krao  cave","cost":20,"partySize":4,"category":"expedition","unconfirmed":true},{"name":"Deus Research Base","cost":0,"partySize":5,"category":"Transcendence","unconfirmed":false},{"name":"Ludra","cost":80,"category":"Sancturary"}]`,
		`[{"class":"Templar","role":"tank"}]`)
	if got := names(dungeons); got != "krao  cave 0 2, Cradle of Nihility 3 3, Deus Research Base 1 1, Submerged Life Temple 3 3 4, Ludra" {
		t.Fatalf("catalog %s", got)
	}
	if !strings.Contains(dungeons, `"category":"expedition","cost":20,"modes":[{"combatPower":40000,"name":"Normal"},{"combatPower":120000,"name":"Hard"}],"name":"krao  cave","partySize":4,"unconfirmed":true`) ||
		!strings.Contains(dungeons, `"name":"Cradle of Nihility","partySize":5,"unconfirmed":true`) {
		t.Fatalf("entries %s", dungeons)
	}
	if roles != `[{"class":"Templar","role":"tank"},{"class":"Brawler","role":"damage"}]` {
		t.Fatalf("roles %s", roles)
	}
	// What is there already stays: a dungeon listed, its modes, the Brawler's role.
	dungeons, roles = run(`[{"name":"cradle of nihility","cost":60,"modes":[{"name":"","combatPower":1}]},{"name":"Submerged Life Temple"}]`, `[{"class":"brawler","role":"tank"}]`)
	if got := names(dungeons); got != "cradle of nihility 0, Submerged Life Temple 3 3 4" || !strings.Contains(dungeons, `"cost":60`) || roles != `[{"class":"brawler","role":"tank"}]` {
		t.Fatalf("catalog %s, roles %s", dungeons, roles)
	}
	// An empty catalog takes any name and stays empty, and a table without roles stays without.
	if dungeons, roles = run(`[]`, `[]`); dungeons != "[]" || roles != "[]" {
		t.Fatalf("catalog %s, roles %s", dungeons, roles)
	}
	// Going down takes the modes back.
	run(`[{"name":"Fire Temple"}]`, `null`)
	if err := seasonTwoRulesDown(app); err != nil {
		t.Fatal(err)
	}
	if fresh, err := app.FindRecordById("odyle_settings", record.Id); err != nil || strings.Contains(fresh.GetString("dungeons"), "modes") {
		t.Fatalf("down: %v %v", fresh.GetString("dungeons"), err)
	}
}

// The knowledge base is brought up to Season 2, an entry a superuser changed or deleted left as it
// is, and going down brings the first texts back.
func TestTheKnowledgeBaseGetsSeasonTwo(t *testing.T) {
	app := newMigratedApp(t)
	body := func(name string) string {
		t.Helper()
		r, err := app.FindFirstRecordByFilter("armory_ai_knowledge", "name = {:name}", dbx.Params{"name": name})
		if err != nil {
			return ""
		}
		return r.GetString("body")
	}
	seed, err := knowledgeSeed()
	if err != nil {
		t.Fatal(err)
	}
	first := map[string]knowledgeEntry{}
	for _, e := range seed {
		first[e.Name] = e
	}
	season, err := seasonTwoEntries()
	if err != nil {
		t.Fatal(err)
	}
	// The later texts (1791763313_december_patches_knowledge.go) taken back first.
	if err := decemberKnowledgeDown(app); err != nil {
		t.Fatal(err)
	}
	for _, e := range season {
		if body(e.Name) != e.Body {
			t.Fatalf("%s is not brought up to Season 2", e.Name)
		}
	}
	if err := seasonTwoKnowledgeDown(app); err != nil {
		t.Fatal(err)
	}
	for _, e := range season {
		if body(e.Name) != first[e.Name].Body {
			t.Fatalf("%s did not get its first text back", e.Name)
		}
	}
	mine, err := app.FindFirstRecordByFilter("armory_ai_knowledge", "name = 'arcana'")
	if err != nil {
		t.Fatal(err)
	}
	mine.Set("body", "My own words")
	if err := app.Save(mine); err != nil {
		t.Fatal(err)
	}
	dropped, err := app.FindFirstRecordByFilter("armory_ai_knowledge", "name = 'enchanting'")
	if err != nil {
		t.Fatal(err)
	}
	if err := app.Delete(dropped); err != nil {
		t.Fatal(err)
	}
	if err := seasonTwoKnowledgeUp(app); err != nil {
		t.Fatal(err)
	}
	if body("arcana") != "My own words" || body("enchanting") != "" || !strings.Contains(body("season-2"), "Cradle of Nihility") {
		t.Fatal("a superuser's entries did not stay")
	}
}

// The season's entries fit the knowledge base as the seed does.
func TestTheSeasonTwoKnowledgeIsSound(t *testing.T) {
	season, err := seasonTwoEntries()
	if err != nil {
		t.Fatal(err)
	}
	names, seen := regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`), map[string]bool{}
	for _, e := range season {
		sources, limit := strings.Join(e.Sources, "\n"), map[string]int{"rule": 600, "guide": 20000}[e.Kind]
		if !names.MatchString(e.Name) || seen[e.Name] || e.Title == "" || utf8.RuneCountInString(e.Title) > 120 || utf8.RuneCountInString(e.Summary) > 300 || (e.Kind == "guide") != (e.Summary != "") ||
			e.Body == "" || utf8.RuneCountInString(e.Body) > limit || sources == "" || utf8.RuneCountInString(sources) > 4000 {
			t.Fatalf("entry %s: %d characters", e.Name, utf8.RuneCountInString(e.Body))
		}
		seen[e.Name] = true
	}
}
