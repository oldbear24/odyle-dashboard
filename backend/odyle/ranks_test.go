package odyle

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
)

// rankRow is a character's row among the top players, as the tests read it.
type rankRow struct {
	Name        string `db:"name"`
	Class       string `db:"class"`
	CombatPower int64  `db:"combatPower"`
	Portrait    string `db:"portrait"`
	Build       string `db:"build"`
	BuiltAt     string `db:"builtAt"`
	Hidden      bool   `db:"hidden"`
}

func rankAt(t *testing.T, app interface {
	DB() dbx.Builder
}, characterId string) (rankRow, bool) {
	t.Helper()
	var row rankRow
	err := app.DB().NewQuery("SELECT name, class, combatPower, portrait, COALESCE(CAST(build AS TEXT), '') AS build, builtAt, hidden FROM armory_ranks WHERE characterId = {:id}").Bind(dbx.Params{"id": characterId}).One(&row)
	if isNoRows(err) {
		return row, false
	}
	if err != nil {
		t.Fatal(err)
	}
	return row, true
}

// A lookup keeps the character among the top players with its build: the gear as the Upgrade tab
// compares it, rolled stats included, without what it does not read; a character PLAYNC no longer lists leaves them, and
// hiding its profile hides it there too.
func TestArmoryLookupsKeepTheTopPlayers(t *testing.T) {
	fastArmory(t)
	stand := &armoryStand{}
	stand.serve(t)
	app := newTestApp(t)
	const id = "kdPX-_ocYSqMloiCy7IXZ0CDm-uNeqFNcUjEyfl3We4="
	ask(t, app, "GET", armoryPath(id), nil, "", 200)
	stateOf(app).armory.wait()
	row, ok := rankAt(t, app, id)
	if !ok || row.Name != "Hero" || row.Class != "Chanter" || row.CombatPower != 107458 || !strings.HasPrefix(row.Portrait, "portrait-") || row.BuiltAt == "" || row.Hidden {
		t.Fatalf("rank %+v", row)
	}
	var build armoryProfile
	if err := json.Unmarshal([]byte(row.Build), &build); err != nil {
		t.Fatal(err)
	}
	main := build.Gear[0].Detail
	if build.Gear[0].Slot != "MainHand" || main == nil || main.ItemLevel != 102 || main.MaxEnchant != 15 || len(main.Stones) != 1 || main.Stones[0] != (armoryStone{Name: "Attack", Grade: "Unique"}) ||
		len(main.Main) != 3 || main.Main[0] != (armoryLine{Name: "Attack", Value: "630", Extra: "174"}) || main.Main[2] != (armoryLine{Name: "Attack", Value: "0", Extra: "40", Exceed: true}) ||
		main.Set.Name != "Primal Vigor" || len(main.Set.Bonuses) != 1 || main.Set.Bonuses[0].Count != 2 ||
		len(main.Sub) != 2 || main.Sub[0] != (armoryLine{Name: "Combat Speed", Value: "13%"}) || main.Sub[1] != (armoryLine{Name: "Might", Value: "32"}) ||
		len(build.Stats) != 0 || len(build.Skills) != 1 || build.Skills[0].Name != "Earth's Retribution" || len(build.Boards) != 2 || len(build.Boards[0].Nodes) != 0 || build.Boards[0].Open != 12 || build.Portrait != "" {
		t.Fatalf("build %s", row.Build)
	}
	if len(row.Build) > 4000 {
		t.Fatalf("a build of %d bytes", len(row.Build))
	}
	// Hidden with its profile.
	profile, err := keptProfile(app, 2304, id)
	if err != nil {
		t.Fatal(err)
	}
	profile.Set("hidden", true)
	if err := app.Save(profile); err != nil {
		t.Fatal(err)
	}
	if row, _ := rankAt(t, app, id); !row.Hidden {
		t.Fatal("the rank stays shown")
	}
	// A character PLAYNC does not list leaves the top players.
	rankOf(t, app, 1, "Chanter", 1000, false, map[string]any{"characterId": "missingAAAAAAAAAAAAAAAA"})
	ask(t, app, "GET", armoryPath("missingAAAAAAAAAAAAAAAA"), nil, "", 200)
	stateOf(app).armory.wait()
	if row, ok := rankAt(t, app, "missingAAAAAAAAAAAAAAAA"); !ok || !row.Hidden {
		t.Fatal("a character PLAYNC does not list stays ranked")
	}
}

// The top players page lists the classes in their class ids' order with how many characters of
// each the armory knows, and the strongest of the class asked for, hidden ones left out and those
// whose combat power their item level does not give too, with how many.
func TestTopPlayersByClass(t *testing.T) {
	app := newTestApp(t)
	rankOf(t, app, 1, "Chanter", 100000, true, map[string]any{"portrait": "portrait-a.jpg"})
	rankOf(t, app, 2, "Chanter", 300000, false, map[string]any{"serverId": 1101, "region": "nae"})
	rankOf(t, app, 3, "Chanter", 900000, false, map[string]any{"hidden": true})
	rankOf(t, app, 4, "Cleric", 200000, false, nil)
	// As PLAYNC lists a few: far more combat power than their item level gives, told among the
	// class's others (curveLeast at least).
	rankOf(t, app, 5, "Chanter", 405617, false, map[string]any{"itemLevel": 1734})
	for n := 10; n < 30; n++ {
		rankOf(t, app, n, "Chanter", int64(n)*2000, false, nil)
	}
	top := ask(t, app, "GET", "/api/odyle/armory/top?class=Chanter", nil, "", 200)
	// The classes the Global pages named on 2026-10-16 are built in (classes.go).
	classes := []string{}
	for _, c := range top["classes"].([]any) {
		classes = append(classes, fmt.Sprintf("%s %v", c.(map[string]any)["name"], c.(map[string]any)["characters"]))
	}
	if strings.Join(classes, ",") != "Gladiator 0,Templar 0,Ranger 0,Assassin 0,Spiritmaster 0,Sorcerer 0,Cleric 1,Chanter 23" || top["class"] != "Chanter" || top["characters"].(float64) != 23 || top["excluded"].(float64) != 1 {
		t.Fatalf("classes %v, %v", classes, top)
	}
	players := top["players"].([]any)
	first, second := players[0].(map[string]any), players[1].(map[string]any)
	if len(players) != 22 || first["place"].(float64) != 1 || players[21].(map[string]any)["place"].(float64) != 22 || first["name"] != "Hero2" || first["server"] != "Siel" || first["region"] != "nae" || first["built"] != false ||
		second["name"] != "Hero1" || second["portrait"] != "portrait-a.jpg" || second["built"] != true || !strings.HasSuffix(second["checkedAt"].(string), "Z") {
		t.Fatalf("players %v", players)
	}
	// Without a class, the first; a class the armory does not know is no page.
	if first := ask(t, app, "GET", "/api/odyle/armory/top", nil, "", 200); first["class"] != "Gladiator" || len(first["players"].([]any)) != 0 {
		t.Fatalf("first class %v", first)
	}
	ask(t, app, "GET", "/api/odyle/armory/top?class=Nobody", nil, "", 404)
}

// The nightly clean-up forgets the characters checked more than 30 days ago that are not in their
// class's top, and keeps the top and hidden ones.
func TestTopPlayersBelowTheTopAreForgotten(t *testing.T) {
	app := newTestApp(t)
	old := ago(rankKeep + time.Hour)
	if _, err := app.DB().NewQuery(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < {:count})
		INSERT INTO armory_ranks (id, region, serverId, characterId, class, combatPower, checkedAt, hidden) SELECT printf('rank%011d', i), 'eu', 2304, printf('AAAAAAAAAAAAAA%010d', i), 'Chanter', i, {:old}, i = 2 FROM n`).
		Bind(dbx.Params{"count": rankLimit + 3, "old": old}).Execute(); err != nil {
		t.Fatal(err)
	}
	rankOf(t, app, 1, "Chanter", 1, false, nil) // checked now, the weakest
	n, err := cleanRanks(app)
	if err != nil || n != 2 {
		t.Fatalf("forgot %d (%v)", n, err)
	}
	var weakest int64
	if err := app.DB().NewQuery("SELECT MIN(combatPower) FROM armory_ranks WHERE hidden = FALSE AND checkedAt < {:old}").Bind(dbx.Params{"old": ago(rankKeep)}).Row(&weakest); err != nil || weakest != 4 {
		t.Fatalf("the weakest old one left has %d (%v)", weakest, err)
	}
	if countOf(t, app, "armory_ranks") != int64(rankLimit+2) {
		t.Fatalf("%d left", countOf(t, app, "armory_ranks"))
	}
}

// A character PLAYNC no longer lists (deleted in the game) leaves the top players at once; the
// scout asks for it again every goneAgain and, a day after the first time, deletes it with its
// history. One PLAYNC lists again meanwhile (an outage) comes back with its gear, its history kept.
func TestDeletedCharactersLeaveTheTopPlayers(t *testing.T) {
	fastArmory(t)
	fastScout(t)
	stand := &armoryStand{}
	stand.serve(t)
	app := newTestApp(t)
	if _, err := writeSettings(app, body{"scoutLanes": 0.0}); err != nil {
		t.Fatal(err)
	}
	const id = "AAAAAAAAAAAAAAAAAAAAA001"
	listed := func() int {
		t.Helper()
		return len(ask(t, app, "GET", "/api/odyle/armory/top?class=Chanter", nil, "", 200)["players"].([]any))
	}
	points := func() int {
		t.Helper()
		n, err := app.CountRecords("armory_history", dbx.HashExp{"characterId": id})
		if err != nil {
			t.Fatal(err)
		}
		return int(n)
	}
	set := func(values string) {
		t.Helper()
		if _, err := app.DB().NewQuery("UPDATE armory_ranks SET " + values + " WHERE characterId = {:id}").Bind(dbx.Params{"id": id}).Execute(); err != nil {
			t.Fatal(err)
		}
	}
	step := func(lookups int32) {
		t.Helper()
		// What an earlier step tried or its search listed does not count.
		clear(stateOf(app).scout.tried)
		stateOf(app).scout.hits = nil
		before := stand.lookups.Load()
		if _, err := stateOf(app).scout.step(app); err != nil {
			t.Fatal(err)
		}
		if got := stand.lookups.Load() - before; got != lookups {
			t.Fatalf("%d info pages read, not %d", got, lookups)
		}
	}
	rankOf(t, app, 1, "Chanter", 900000, true, map[string]any{"checkedAt": ago(topRecheck + time.Hour)})
	if err := keepHistory(app, 2304, id, armoryProfile{CombatPower: 900000, ItemLevel: 3000, Level: 45}); err != nil {
		t.Fatal(err)
	}

	// PLAYNC answers 404: off the list at once, and not asked for again right away.
	stand.outage.Store(true)
	step(1)
	if n := listed(); n != 0 {
		t.Fatalf("%d players listed", n)
	}
	step(0)
	// A quarter of an hour later once more, since one 404 may be a stray one, then every goneAgain.
	set("goneAt = '" + ago(goneSoon+time.Minute) + "', checkedAt = '" + ago(goneSoon+time.Minute) + "'")
	step(1)
	// Checked after it went (not in the same millisecond, which nextGone takes for the first time).
	set("checkedAt = '" + ago(goneSoon+30*time.Second) + "'")
	step(0)
	// The nightly clean-up keeps its history meanwhile.
	if _, err := cleanHistory(app); err != nil || points() != 1 {
		t.Fatalf("history %d: %v", points(), err)
	}
	// PLAYNC lists it again: back in its place, with its gear.
	stand.outage.Store(false)
	set("checkedAt = '" + ago(goneAgain+time.Minute) + "'")
	step(1)
	if row, _ := rankAt(t, app, id); row.Hidden || row.Build == "" || listed() != 1 {
		t.Fatalf("not back: %+v", row)
	}
	// Gone for a day: deleted with its history.
	stand.outage.Store(true)
	set("checkedAt = '" + ago(topRecheck+time.Hour) + "'")
	step(1)
	set("goneAt = '" + ago(goneFor+time.Minute) + "', checkedAt = '" + ago(goneAgain+time.Minute) + "'")
	step(1)
	if _, ok := rankAt(t, app, id); ok || points() != 0 {
		t.Fatalf("kept: row %v, %d points", ok, points())
	}
	// A row a superuser hid is neither asked for nor deleted.
	rankOf(t, app, 1, "Chanter", 900000, true, map[string]any{"hidden": true, "checkedAt": ago(rankKeep)})
	step(0)
	if err := loseRank(app, 2304, id); err != nil {
		t.Fatal(err)
	}
	if row, ok := rankAt(t, app, id); !ok || !row.Hidden {
		t.Fatal("a hidden row went")
	}
}

// Once PLAYNC lists none of goneDoubt characters in a row it is failing: the rest stay in their place
// and none is deleted until it lists one again.
func TestAnOutageTakesFewFromTheTopPlayers(t *testing.T) {
	app := newTestApp(t)
	id := func(n int) string { return fmt.Sprintf("AAAAAAAAAAAAAAAAAAAAA%03d", n) }
	hidden := func() int {
		t.Helper()
		n, err := app.CountRecords("armory_ranks", dbx.HashExp{"hidden": true})
		if err != nil {
			t.Fatal(err)
		}
		return int(n)
	}
	for n := range goneDoubt + 5 {
		rankOf(t, app, n, "Chanter", int64(100000+n), false, nil)
	}
	for n := range goneDoubt + 5 {
		if err := loseRank(app, 2304, id(n)); err != nil {
			t.Fatal(err)
		}
	}
	if n := hidden(); n != goneDoubt {
		t.Fatalf("%d characters hidden", n)
	}
	if _, err := app.DB().NewQuery("UPDATE armory_ranks SET goneAt = {:at} WHERE characterId = {:id}").Bind(dbx.Params{"at": ago(goneFor + time.Minute), "id": id(0)}).Execute(); err != nil {
		t.Fatal(err)
	}
	if err := loseRank(app, 2304, id(0)); err != nil {
		t.Fatal(err)
	}
	if _, ok := rankAt(t, app, id(0)); !ok {
		t.Fatal("deleted while PLAYNC lists nobody")
	}
	if err := keepRank(app, "eu", 2304, id(1), armoryProfile{Name: "Back", Class: "Chanter", Level: 45, CombatPower: 100001}, false); err != nil {
		t.Fatal(err)
	}
	if err := loseRank(app, 2304, id(0)); err != nil {
		t.Fatal(err)
	}
	if _, ok := rankAt(t, app, id(0)); ok || hidden() != goneDoubt-2 {
		t.Fatalf("still there: %v, %d hidden", ok, hidden())
	}
}

// Looking for characters PLAYNC does not list reads only those, whatever the ranking holds.
func TestGoneCharactersAreFoundByTheirIndex(t *testing.T) {
	app := newTestApp(t)
	plan := []struct {
		Detail string `db:"detail"`
	}{}
	if err := app.DB().NewQuery("EXPLAIN QUERY PLAN " + goneDue).Bind(dbx.Params{"soon": ago(goneSoon), "before": ago(goneAgain), "picks": scoutGone}).All(&plan); err != nil {
		t.Fatal(err)
	}
	if len(plan) == 0 || !strings.Contains(plan[0].Detail, "idx_armory_ranks_gone") {
		t.Fatalf("plan %+v", plan)
	}
}

// Room snapshots carry the combat power the armory knows of the characters shown, more than 26 of
// them too, and none of a hidden one or one the armory does not know.
func TestSnapshotsCarryTheCombatPowerOfTheirCharacters(t *testing.T) {
	app := newTestApp(t)
	user := newUser(t, app, "Lead")
	room := saved(t, app, "party_rooms", map[string]any{"name": "Room", "owner": user.Id})
	ids := []string{}
	for n := range 30 {
		c := saved(t, app, "characters", map[string]any{"user": user.Id, "characterName": fmt.Sprintf("Hero%d", n), "server": "Lumiel", "region": "GLOBAL_EU",
			"officialId": fmt.Sprintf("AAAAAAAAAAAAAAAAAAAAA%03d", n), "officialRegion": "eu", "officialServerId": 2304})
		ids = append(ids, c.Id)
		if n < 29 {
			rankOf(t, app, n, "Chanter", int64(100000+n), false, map[string]any{"hidden": n == 28})
		}
	}
	sharingMember(t, app, map[string]any{"room": room.Id, "user": user.Id, "role": "owner"}, ids...)
	powers := ask(t, app, "GET", "/api/odyle/snapshot/"+room.Id, tokenOf(t, user), "", 200)["powers"].(map[string]any)
	first, _ := powers[ids[0]].(map[string]any)
	if len(powers) != 28 || first["combatPower"].(float64) != 100000 || first["itemLevel"].(float64) != 1000 || !strings.HasSuffix(first["checkedAt"].(string), "Z") {
		t.Fatalf("powers %v", powers)
	}
}

// The combat power of a character its player's Windows app read in the last days is read again
// once it is a day old, others only once the armory would forget them.
func TestPlayedCharactersAreReadDaily(t *testing.T) {
	app := newTestApp(t)
	user := newUser(t, app, "Lead")
	for n, seen := range []time.Duration{time.Hour, time.Hour, ownPlayed + time.Hour, ownPlayed + time.Hour} {
		saved(t, app, "characters", map[string]any{"user": user.Id, "characterName": fmt.Sprintf("Hero%d", n), "server": "Lumiel", "region": "GLOBAL_EU", "level": 45, "lastSeenAt": ago(seen),
			"officialId": fmt.Sprintf("AAAAAAAAAAAAAAAAAAAAA%03d", n), "officialRegion": "eu", "officialServerId": 2304})
		// Read yesterday, an hour ago, yesterday and before the armory forgets.
		rankOf(t, app, n, "Chanter", 100000, false, map[string]any{"checkedAt": ago([]time.Duration{25 * time.Hour, time.Hour, 25 * time.Hour, rankKeep + time.Hour}[n])})
	}
	if n := pendingOwn(app, 45); n != 2 {
		t.Fatalf("%d characters due", n)
	}
	scout := stateOf(app).scout
	scout.level = 45
	due := map[string]bool{}
	for range 3 {
		hit, ok, err := scout.nextOwn(app)
		if err != nil {
			t.Fatal(err)
		}
		if ok {
			due[hit.characterId] = true
		}
	}
	if len(due) != 2 || !due["AAAAAAAAAAAAAAAAAAAAA000"] || !due["AAAAAAAAAAAAAAAAAAAAA003"] {
		t.Fatalf("due %v", due)
	}
}
