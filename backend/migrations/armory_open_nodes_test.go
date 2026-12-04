package migrations

import (
	"encoding/base64"
	"encoding/json"
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The builds kept before 1.12.0 take which Daevanion nodes are open from the kept profile of their
// character: each board with open nodes from the profile's board of the same id, as a bitmap, when
// the profile lists as many open nodes as the build counts. A board whose count differs, one with
// a bitmap already, and a build without a kept profile stay as they were.
func TestArmoryBuildsTakeOpenNodesFromTheirProfiles(t *testing.T) {
	app := newMigratedApp(t)
	save := func(name string, values m) *core.Record {
		t.Helper()
		c, err := app.FindCollectionByNameOrId(name)
		if err != nil {
			t.Fatal(err)
		}
		r := core.NewRecord(c)
		for k, v := range values {
			r.Set(k, v)
		}
		if err := app.Save(r); err != nil {
			t.Fatal(err)
		}
		return r
	}
	node := func(row, col int, open bool) m { return m{"r": row, "c": col, "g": "Common", "t": "Stat", "o": open} }
	profile := m{"v": 2, "name": "Ka", "boards": []any{
		m{"id": 71, "name": "Nezekan", "open": 2, "total": 88, "nodes": []any{node(3, 3, true), node(15, 15, true), node(3, 4, false), m{"r": 8, "c": 8, "t": "Start"}}},
		m{"id": 72, "name": "Zikel", "open": 1, "total": 88, "nodes": []any{node(3, 3, true)}},
		m{"id": 73, "name": "Vaizel", "open": 1, "total": 88, "nodes": []any{node(3, 3, true)}},
	}}
	build := m{"v": 2, "name": "Ka", "gear": []any{m{"slot": "MainHand", "name": "Rod"}}, "boards": []any{
		m{"id": 71, "name": "Nezekan", "open": 2, "total": 88, "nodes": []any{}},
		m{"id": 72, "name": "Zikel", "open": 3, "total": 88, "nodes": []any{}},     // read since: more open
		m{"id": 73, "name": "Vaizel", "open": 1, "total": 88, "openNodes": "kept"}, // has its bitmap
		m{"id": 74, "name": "Triniel", "open": 0, "total": 116, "nodes": []any{}},  // none open
	}}
	rank := func(n string) *core.Record {
		return save("armory_ranks", m{"region": "eu", "serverId": 2304, "characterId": n, "name": "Ka", "class": "Assassin", "combatPower": 1000, "build": build, "builtAt": "2026-12-01 10:00:00.000Z"})
	}
	withProfile, alone := rank("A"), rank("B")
	save("armory_profiles", m{"region": "eu", "serverId": 2304, "characterId": "A", "name": "Ka", "profile": profile, "fetchedAt": "2026-11-20 10:00:00.000Z"})
	if err := armoryOpenNodesUp(app); err != nil {
		t.Fatal(err)
	}
	boards := func(r *core.Record) []any {
		t.Helper()
		fresh, err := app.FindRecordById("armory_ranks", r.Id)
		if err != nil {
			t.Fatal(err)
		}
		var b m
		if err := json.Unmarshal([]byte(fresh.GetString("build")), &b); err != nil {
			t.Fatal(err)
		}
		if len(b["gear"].([]any)) != 1 {
			t.Fatalf("the gear changed: %v", b["gear"])
		}
		return b["boards"].([]any)
	}
	// Bits 3*16+3 = 51 (byte 6, bit 3) and 15*16+15 = 255 (byte 31, bit 7), as odyle's nodeBits.
	var want [32]byte
	want[6], want[31] = 1<<3, 1<<7
	b := boards(withProfile)
	if got := b[0].(m)["openNodes"]; got != base64.RawURLEncoding.EncodeToString(want[:]) {
		t.Fatalf("Nezekan's open nodes: %v", got)
	}
	if b[1].(m)["openNodes"] != nil || b[2].(m)["openNodes"] != "kept" || b[3].(m)["openNodes"] != nil {
		t.Fatalf("the other boards changed: %v", b)
	}
	for _, x := range boards(alone) {
		if x.(m)["id"] != 73.0 && x.(m)["openNodes"] != nil {
			t.Fatalf("a build without a profile changed: %v", x)
		}
	}
}
