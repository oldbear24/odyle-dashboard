package migrations

import (
	"encoding/json"
	"slices"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The Wheel of Fortune replaces the slot machine (2.0.0, backend/odyle/fortune.go and
// deckcolors.go). users.deck (hidden) holds the deck colours an account owns and wears;
// fortune_readings keeps each account's last card readings (the cards, the score, the chance, the
// fate roll and the colour won, "" for none), deleted with the account, with no API rules: only
// the fortune routes read them. odyle_settings.fortune replaces odyle_settings.slots, with the
// defaults.
//
// Every account is converted, as the owner ruled: one card reading (users.spins, which keeps its
// name) back for each cosmetic item it owned, achievement items included; free spins left of the
// day and shards lapse with users.cosmetics. Its deck owns the defaults and the colour of each
// achievement it reached that gives one, so nothing an achievement gave is lost.
//
// Going down brings back the empty fields and collections of the slot machine, not its items:
// they were turned into readings, which stay.
func init() {
	register("1791763296_wheel_of_fortune.go", wheelOfFortuneUp, wheelOfFortuneDown)
}

// deckDefaults are the colours every deck owns, one per part: face, line, accent and main.
var deckDefaults = []string{"face-ivory", "line-ink", "accent-gold", "main-gold"}

// achievementColors are the colours achievements give, by achievement, as
// backend/odyle/achievements.go had them in 2.0.0.
var achievementColors = map[string]string{
	"cube-hunter":    "face-amber",
	"cube-master":    "main-runic",
	"odyle-legend":   "custom",
	"no-waste":       "accent-aquamarine",
	"devoted":        "face-wax",
	"veteran":        "main-laurel",
	"rallying-cry":   "line-bronze",
	"legion-builder": "main-crimson",
	"raid-leader":    "face-map",
	"lucky-find":     "face-midnight",
	"jackpot":        "accent-starlight",
}

func wheelOfFortuneUp(app core.App) error {
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		return err
	}
	users.Fields.Add(field(&core.JSONField{}, m{"name": "deck", "maxSize": 4000, "hidden": true}))
	if err := app.Save(users); err != nil {
		return err
	}
	if _, err := app.FindCollectionByNameOrId("fortune_readings"); err != nil {
		if err := app.Save(collection(m{"name": "fortune_readings", "type": "base", "fields": fields(
			m{"name": "user", "type": "relation", "collectionId": users.Id, "maxSelect": 1, "cascadeDelete": true, "required": true},
			m{"name": "cards", "type": "json", "maxSize": 200},
			m{"name": "score", "type": "number"},
			m{"name": "chance", "type": "number"},
			m{"name": "roll", "type": "number"},
			m{"name": "prize", "type": "text", "max": 40},
			m{"name": "created", "type": "autodate", "onCreate": true},
		), "indexes": []string{"CREATE INDEX idx_fortune_readings_user ON fortune_readings (user, created)"}})); err != nil {
			return err
		}
	}
	settings, err := app.FindCollectionByNameOrId("odyle_settings")
	if err != nil {
		return err
	}
	// The readings per character read keep what the operator set for the slot machine's spins.
	perCharacter := 1
	if settings.Fields.GetByName("slots") != nil {
		var saved struct {
			PerCharacter *int `json:"perCharacter"`
		}
		var raw string
		if err := app.DB().NewQuery("SELECT COALESCE(CAST(slots AS TEXT), '') FROM odyle_settings LIMIT 1").Row(&raw); err == nil &&
			json.Unmarshal([]byte(raw), &saved) == nil && saved.PerCharacter != nil && *saved.PerCharacter >= 0 && *saved.PerCharacter <= 10 {
			perCharacter = *saved.PerCharacter
		}
	}
	settings.Fields.Add(field(&core.JSONField{}, m{"name": "fortune", "maxSize": 2000}))
	settings.Fields.RemoveByName("slots")
	if err := app.Save(settings); err != nil {
		return err
	}
	// The defaults (backend/odyle/settings.go defaultFortune), where no rules are saved yet.
	rules, err := json.Marshal(m{"perCharacter": perCharacter, "multiplier": 2,
		"weights": m{"past": 0.10, "present": 0.20, "challenge": 0.15, "advice": 0.25, "future": 0.30},
		"loot":    m{"common": 50, "uncommon": 30, "rare": 15, "epic": 4, "legendary": 1}})
	if err != nil {
		return err
	}
	if _, err := app.DB().NewQuery("UPDATE odyle_settings SET fortune = {:rules} WHERE COALESCE(CAST(fortune AS TEXT), '') IN ('', 'null')").Bind(dbx.Params{"rules": string(rules)}).Execute(); err != nil {
		return err
	}
	// Only once: run again, users.cosmetics is gone and nothing is counted twice.
	if users.Fields.GetByName("cosmetics") == nil {
		return nil
	}
	if err := convertWardrobes(app); err != nil {
		return err
	}
	users.Fields.RemoveByName("cosmetics")
	return app.Save(users)
}

// convertWardrobes gives every account its readings back and its deck. Single-field updates, so
// no account is saved whole (nor its hooks run).
func convertWardrobes(app core.App) error {
	rows := []struct {
		Id           string `db:"id"`
		Cosmetics    string `db:"cosmetics"`
		Achievements string `db:"achievements"`
	}{}
	if err := app.DB().NewQuery("SELECT id, COALESCE(CAST(cosmetics AS TEXT), '') AS cosmetics, COALESCE(CAST(achievements AS TEXT), '') AS achievements FROM users").All(&rows); err != nil {
		return err
	}
	for _, r := range rows {
		var wardrobe struct {
			Owned []string `json:"owned"`
		}
		var progress struct {
			Unlocked map[string]string `json:"unlocked"`
		}
		_ = json.Unmarshal([]byte(r.Cosmetics), &wardrobe)
		_ = json.Unmarshal([]byte(r.Achievements), &progress)
		owned := append([]string{}, deckDefaults...)
		for id := range progress.Unlocked {
			if color := achievementColors[id]; color != "" {
				owned = append(owned, color)
			}
		}
		// After the defaults in a steady order, not the map's.
		slices.Sort(owned[len(deckDefaults):])
		deck, err := json.Marshal(m{"owned": owned, "worn": m{"face": "face-ivory", "line": "line-ink", "accent": "accent-gold", "main": "main-gold"}, "custom": nil, "customOn": false})
		if err != nil {
			return err
		}
		if _, err := app.DB().NewQuery("UPDATE users SET spins = COALESCE(spins, 0) + {:back}, deck = {:deck} WHERE id = {:id}").
			Bind(dbx.Params{"back": len(wardrobe.Owned), "deck": string(deck), "id": r.Id}).Execute(); err != nil {
			return err
		}
	}
	return nil
}

func wheelOfFortuneDown(app core.App) error {
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		return err
	}
	users.Fields.Add(field(&core.JSONField{}, m{"name": "cosmetics", "maxSize": 8000, "hidden": true}))
	users.Fields.RemoveByName("deck")
	if err := app.Save(users); err != nil {
		return err
	}
	if _, err := app.FindCollectionByNameOrId("fortune_readings"); err == nil {
		if err := deleteCollections(app, "fortune_readings"); err != nil {
			return err
		}
	}
	settings, err := app.FindCollectionByNameOrId("odyle_settings")
	if err != nil {
		return err
	}
	settings.Fields.Add(field(&core.JSONField{}, m{"name": "slots", "maxSize": 2000}))
	settings.Fields.RemoveByName("fortune")
	return app.Save(settings)
}
