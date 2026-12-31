package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// users.deckPresets: the looks the account saved for its deck (backend/odyle/deckpresets.go), a
// list of {id, name, worn}, empty until it saves one. Hidden like users.deck: only the card
// reading's answers and the data download carry it. A field of its own, so a reading that wins
// a colour and a preset saved at once never write over each other.
func init() {
	register("1791763314_deck_presets.go", func(app core.App) error {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		users.Fields.Add(field(&core.JSONField{}, m{"name": "deckPresets", "maxSize": 20000, "hidden": true}))
		return app.Save(users)
	}, func(app core.App) error { return removeFields(app, "users", "deckPresets") })
}
