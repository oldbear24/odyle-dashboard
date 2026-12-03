package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// Game keys (backend/odyle/keys.go): characters.keys holds the key counts the Windows app read
// from the character's own game traffic, as {"shugo":{"base","bonus","at"},"invasion":{...}},
// null until the app sends the first. Rooms see it with the shared character, like Odyle; only
// the server writes it (POST /api/odyle/keys), and no history is kept.
func init() {
	register("1791763293_character_keys.go", func(app core.App) error {
		characters, err := app.FindCollectionByNameOrId("characters")
		if err != nil {
			return err
		}
		characters.Fields.Add(field(&core.JSONField{}, m{"name": "keys", "maxSize": 2000}))
		return app.Save(characters)
	}, func(app core.App) error {
		return removeFields(app, "characters", "keys")
	})
}
