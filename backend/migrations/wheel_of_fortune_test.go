package migrations

import (
	"encoding/json"
	"slices"
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The slot machine's accounts move to the Wheel of Fortune: a reading back for every item they
// owned (achievement items too), free spins and shards gone, and a deck that owns the defaults and
// the colour of each achievement they reached. An account that never played starts with the
// defaults. The rules start at their defaults, with the spins per character read the operator set
// as readings per character, and running the conversion again counts nothing twice and keeps
// rules a superuser saved since.
func TestSlotMachineAccountsMoveToTheWheelOfFortune(t *testing.T) {
	app := newMigratedApp(t)
	if err := wheelOfFortuneDown(app); err != nil {
		t.Fatal(err)
	}
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatal(err)
	}
	account := func(name string, values m) *core.Record {
		t.Helper()
		u := core.NewRecord(users)
		u.SetEmail(name + "@test.invalid")
		u.SetPassword("password-for-tests-only")
		u.Set("displayName", name)
		for k, v := range values {
			u.Set(k, v)
		}
		if err := app.Save(u); err != nil {
			t.Fatal(err)
		}
		return u
	}
	player := account("Spinner", m{"spins": 2,
		"cosmetics":    m{"owned": []string{"color-mint", "badge-crate", "frame-runic"}, "equipped": m{"badge": "badge-crate"}, "shards": 2, "started": true, "day": "2026-12-05", "daily": 3},
		"achievements": m{"counts": m{"spent": 25000}, "unlocked": m{"cube-hunter": "2026-11-01", "odyle-legend": "2026-11-20", "regular": "2026-11-02"}}})
	newcomer := account("Newcomer", nil)
	if _, err := app.DB().NewQuery(`UPDATE odyle_settings SET slots = '{"dailySpins":3,"perCharacter":2}'`).Execute(); err != nil {
		t.Fatal(err)
	}

	if err := wheelOfFortuneUp(app); err != nil {
		t.Fatal(err)
	}
	type deck struct {
		Owned    []string          `json:"owned"`
		Worn     map[string]string `json:"worn"`
		Custom   any               `json:"custom"`
		CustomOn bool              `json:"customOn"`
	}
	check := func(u *core.Record, readings int, owned []string) {
		t.Helper()
		fresh, err := app.FindRecordById("users", u.Id)
		if err != nil {
			t.Fatal(err)
		}
		var d deck
		if err := json.Unmarshal([]byte(fresh.GetString("deck")), &d); err != nil {
			t.Fatal(err)
		}
		if fresh.GetInt("spins") != readings || !slices.Equal(d.Owned, owned) || d.Worn["face"] != "face-ivory" || d.Worn["main"] != "main-gold" || d.Custom != nil || d.CustomOn {
			t.Fatalf("%s: %d readings, deck %+v", u.GetString("displayName"), fresh.GetInt("spins"), d)
		}
	}
	defaults := []string{"face-ivory", "line-ink", "accent-gold", "main-gold"}
	check(player, 2+3, append(slices.Clone(defaults), "custom", "face-amber"))
	check(newcomer, 0, defaults)

	users, err = app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatal(err)
	}
	if users.Fields.GetByName("cosmetics") != nil || !users.Fields.GetByName("deck").GetHidden() {
		t.Fatal("users.cosmetics kept, or users.deck not hidden")
	}
	readings, err := app.FindCollectionByNameOrId("fortune_readings")
	if err != nil {
		t.Fatal(err)
	}
	if readings.ListRule != nil || readings.ViewRule != nil || readings.CreateRule != nil || readings.UpdateRule != nil || readings.DeleteRule != nil {
		t.Fatal("fortune_readings has API rules")
	}
	settings, err := app.FindFirstRecordByFilter("odyle_settings", `id != ""`)
	if err != nil {
		t.Fatal(err)
	}
	var rules struct {
		PerCharacter float64            `json:"perCharacter"`
		Multiplier   float64            `json:"multiplier"`
		Weights      map[string]float64 `json:"weights"`
		Loot         map[string]float64 `json:"loot"`
	}
	if err := json.Unmarshal([]byte(settings.GetString("fortune")), &rules); err != nil {
		t.Fatal(err)
	}
	if rules.PerCharacter != 2 || rules.Multiplier != 2 || rules.Weights["future"] != 0.30 || rules.Loot["legendary"] != 1 || settings.Collection().Fields.GetByName("slots") != nil {
		t.Fatalf("rules %+v", rules)
	}

	// Again: nothing counted twice, saved rules kept.
	settings.Set("fortune", m{"perCharacter": 3})
	if err := app.Save(settings); err != nil {
		t.Fatal(err)
	}
	if err := wheelOfFortuneUp(app); err != nil {
		t.Fatal(err)
	}
	check(player, 2+3, append(slices.Clone(defaults), "custom", "face-amber"))
	if again, err := app.FindRecordById("odyle_settings", settings.Id); err != nil || again.GetString("fortune") != `{"perCharacter":3}` {
		t.Fatalf("saved rules replaced: %v %v", again, err)
	}
}
