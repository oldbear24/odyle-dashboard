package migrations

import (
	"encoding/json"
	"maps"
	"slices"
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Free line and accent colours: every line, accent and custom the Wheel gave comes back as a card
// reading, the decks keep their look (custom colours that were on become the line and accent), and
// the achievements that gave a line, an accent or custom give their frame or texture. custom given
// only by odyle-legend gives no reading; won on the Wheel as well, it does. Running it again
// counts nothing twice, and an account that never played keeps its empty deck.
func TestLineAndAccentColoursBecomeFreeAndComeBackAsReadings(t *testing.T) {
	app := newMigratedApp(t)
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
	defaults := []string{"face-ivory", "line-ink", "accent-gold", "main-gold", "pattern-none"}
	winner := account("Winner", m{"spins": 1, "deck": m{
		"owned": append(slices.Clone(defaults), "line-gold", "accent-ember", "face-rose", "custom", "pattern-dots"),
		"worn":  m{"face": "face-rose", "line": "line-gold", "accent": "accent-ember", "main": "main-gold", "pattern": "pattern-dots"},
	}})
	legend := account("Legend", m{"deck": m{
		"owned":    append(slices.Clone(defaults), "custom", "accent-aquamarine", "line-blue", "main-runic"),
		"worn":     m{"face": "face-ivory", "line": "line-blue", "accent": "accent-aquamarine", "main": "main-runic", "pattern": "pattern-none"},
		"custom":   m{"line": "#1D6B8A", "accent": "#e0569b"},
		"customOn": true,
	}, "achievements": m{"unlocked": m{"odyle-legend": "2026-11-20", "no-waste": "2026-11-21", "cube-master": "2026-11-10"}}})
	lucky := account("Lucky", m{"spins": 2, "deck": m{
		"owned": append(slices.Clone(defaults), "custom"),
		"worn":  m{"face": "face-ivory", "line": "line-ink", "accent": "accent-gold", "main": "main-gold", "pattern": "pattern-none"},
	}, "achievements": m{"unlocked": m{"odyle-legend": "2026-11-20"}}})
	newcomer := account("Newcomer", nil)
	readings, err := app.FindCollectionByNameOrId("fortune_readings")
	if err != nil {
		t.Fatal(err)
	}
	won := core.NewRecord(readings)
	won.Set("user", lucky.Id)
	won.Set("prize", "custom")
	if err := app.Save(won); err != nil {
		t.Fatal(err)
	}

	type deck struct {
		Owned    []string          `json:"owned"`
		Worn     map[string]string `json:"worn"`
		Custom   any               `json:"custom"`
		CustomOn bool              `json:"customOn"`
	}
	check := func(u *core.Record, spins int, owned []string, worn map[string]string) {
		t.Helper()
		fresh, err := app.FindRecordById("users", u.Id)
		if err != nil {
			t.Fatal(err)
		}
		var d deck
		_ = json.Unmarshal([]byte(fresh.GetString("deck")), &d)
		if fresh.GetInt("spins") != spins || !slices.Equal(d.Owned, owned) || !maps.Equal(d.Worn, worn) || d.Custom != nil || d.CustomOn {
			t.Fatalf("%s: %d readings, deck %+v", u.GetString("displayName"), fresh.GetInt("spins"), d)
		}
	}
	verify := func() {
		t.Helper()
		check(winner, 1+3, append(slices.Clone(defaults), "face-rose", "pattern-dots"),
			map[string]string{"face": "face-rose", "line": "line-gold", "accent": "accent-ember", "main": "main-gold", "pattern": "pattern-dots"})
		check(legend, 1, append(slices.Clone(defaults), "texture-sand", "main-runic", "frame-crest"),
			map[string]string{"face": "face-ivory", "line": "#1d6b8a", "accent": "#e0569b", "main": "main-runic", "pattern": "pattern-none"})
		check(lucky, 2+1, append(slices.Clone(defaults), "frame-crest"),
			map[string]string{"face": "face-ivory", "line": "line-ink", "accent": "accent-gold", "main": "main-gold", "pattern": "pattern-none"})
		check(newcomer, 0, nil, nil)
	}
	if err := freeDeckColoursUp(app); err != nil {
		t.Fatal(err)
	}
	verify()
	if err := freeDeckColoursUp(app); err != nil {
		t.Fatal(err)
	}
	verify()
}
