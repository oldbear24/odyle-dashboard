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

// The catalog gets Dying Dramata's Nest once, after the last Expedition, and "Sancturary" is spelled
// right; a map linked to the Outer Abyss's old name at TH.GL follows it to the new one.
func TestTheGameRulesGetTheDecemberPatches(t *testing.T) {
	app := newMigratedApp(t)
	collection, err := app.FindCollectionByNameOrId("odyle_settings")
	if err != nil {
		t.Fatal(err)
	}
	record := core.NewRecord(collection)
	record.Set("odylePerCube", 40)
	run := func(dungeons, maps string) (string, string) {
		t.Helper()
		record.Set("dungeons", json.RawMessage(dungeons))
		record.Set("maps", json.RawMessage(maps))
		if err := app.Save(record); err != nil {
			t.Fatal(err)
		}
		if err := decemberRulesUp(app); err != nil {
			t.Fatal(err)
		}
		fresh, err := app.FindRecordById("odyle_settings", record.Id)
		if err != nil {
			t.Fatal(err)
		}
		record = fresh
		return fresh.GetString("dungeons"), fresh.GetString("maps")
	}
	nest := `{"category":"Expedition","cost":0,"modes":[{"combatPower":180000,"name":"Normal"},{"combatPower":220000,"name":"Hard"}],"name":"Dying Dramata's Nest","partySize":5,"unconfirmed":true}`
	dungeons, maps := run(`[{"name":"Cradle of Nihility","category":"Expedition"},{"name":"Deus Research Base","category":"Transcendence"},{"name":"Ludra","cost":80,"category":"Sancturary"}]`,
		`[{"id":20,"name":"Lower","thgl":"Chaotic Lower Reshanta"},{"id":23,"name":"My name","thgl":"Chaotic Upper Reshanta"}]`)
	if dungeons != `[{"category":"Expedition","name":"Cradle of Nihility"},`+nest+`,{"category":"Transcendence","name":"Deus Research Base"},{"category":"Sanctuary","cost":80,"name":"Ludra"}]` {
		t.Fatalf("catalog %s", dungeons)
	}
	if maps != `[{"id":20,"name":"Lower","thgl":"Chaotic Lower Reshanta"},{"id":23,"name":"My name","thgl":"Chaotic Outer Reshanta"}]` {
		t.Fatalf("maps %s", maps)
	}
	// Listed already, it stays as a superuser typed it and only learns its combat power.
	dungeons, _ = run(`[{"name":"dying  Dramata’s nest","cost":20}]`, `[]`)
	if strings.Count(dungeons, "ramata") != 1 || !strings.Contains(dungeons, `"cost":20`) || !strings.Contains(dungeons, `"combatPower":180000`) {
		t.Fatalf("catalog %s", dungeons)
	}
	if dungeons, _ = run(`[{"name":"Dying Dramata's Nest","modes":[{"name":"","combatPower":1}]}]`, `[]`); !strings.Contains(dungeons, `"combatPower":1,`) || strings.Contains(dungeons, "180000") {
		t.Fatalf("catalog %s", dungeons)
	}
	// An empty catalog stays empty.
	if dungeons, maps = run(`[]`, `[]`); dungeons != "[]" || maps != "[]" {
		t.Fatalf("catalog %s, maps %s", dungeons, maps)
	}
}

// The knowledge base is brought up to the December patches, going down brings the Season 2 texts
// back, and an entry a superuser changed or deleted stays as it is.
func TestTheKnowledgeBaseGetsTheDecemberPatches(t *testing.T) {
	app := newMigratedApp(t)
	find := func(name string) *core.Record {
		r, _ := app.FindFirstRecordByFilter("armory_ai_knowledge", "name = {:name}", dbx.Params{"name": name})
		return r
	}
	body := func(name string) string {
		if r := find(name); r != nil {
			return r.GetString("body")
		}
		return ""
	}
	season, err := seasonTwoEntries()
	if err != nil {
		t.Fatal(err)
	}
	earlier := map[string]knowledgeEntry{}
	for _, e := range season {
		earlier[e.Name] = e
	}
	december, err := decemberEntries()
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range december {
		if earlier[e.Name].Name == "" || body(e.Name) != e.Body || e.Body == earlier[e.Name].Body {
			t.Fatalf("%s is not brought up to the December patches", e.Name)
		}
	}
	if err := decemberKnowledgeDown(app); err != nil {
		t.Fatal(err)
	}
	for _, e := range december {
		if body(e.Name) != earlier[e.Name].Body {
			t.Fatalf("%s did not get its Season 2 text back", e.Name)
		}
	}
	moved := find("season-2")
	moved.Set("position", 7777)
	if err := app.Save(moved); err != nil {
		t.Fatal(err)
	}
	mine := find("item-level-gates")
	mine.Set("body", "My own words")
	if err := app.Save(mine); err != nil {
		t.Fatal(err)
	}
	if err := app.Delete(find("transfer-before-replacing")); err != nil {
		t.Fatal(err)
	}
	if err := decemberKnowledgeUp(app); err != nil {
		t.Fatal(err)
	}
	if body("item-level-gates") != "My own words" || body("transfer-before-replacing") != "" || !strings.Contains(body("season-2"), "Abyss Outland") {
		t.Fatal("a superuser's entries did not stay")
	}
	if place, other := find("season-2").GetInt("position"), find("season-2-rules").GetInt("position"); place != 7777 || other != earlier["season-2-rules"].Position {
		t.Fatalf("a moved entry is at %d, one left alone at %d", place, other)
	}
}

// The entries fit the knowledge base as the seed does.
func TestTheDecemberKnowledgeIsSound(t *testing.T) {
	december, err := decemberEntries()
	if err != nil {
		t.Fatal(err)
	}
	names, seen := regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`), map[string]bool{}
	// The notes of 23 or 30 December, or MetaBot's page of the dungeon for its gates.
	fresh := regexp.MustCompile(`6b2b7f80792f576aeb6565a1|6b34a86c792f576aeb656741|dungeons/dying-dramatas-nest`)
	for _, e := range december {
		sources, limit := strings.Join(e.Sources, "\n"), map[string]int{"rule": 600, "guide": 20000}[e.Kind]
		if !names.MatchString(e.Name) || seen[e.Name] || e.Title == "" || utf8.RuneCountInString(e.Title) > 120 || utf8.RuneCountInString(e.Summary) > 300 || (e.Kind == "guide") != (e.Summary != "") ||
			e.Body == "" || utf8.RuneCountInString(e.Body) > limit || utf8.RuneCountInString(sources) > 4000 || !fresh.MatchString(sources) {
			t.Fatalf("entry %s: %d characters", e.Name, utf8.RuneCountInString(e.Body))
		}
		seen[e.Name] = true
	}
}
