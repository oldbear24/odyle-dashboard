package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// card_gifts: the card readings superusers gave players (backend/odyle/gifts.go), one row per
// account and gift: how many readings, the message, the send it came with (batch, the same for
// everyone who got that gift, and no account gets one twice) and when the player put its note
// away (seenAt, empty until then). Deleted with the account; no API rules, so only the gift
// routes read them and superusers see them under Collections.
func init() {
	register("1791763307_card_gifts.go", func(app core.App) error {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		return app.Save(collection(m{"name": "card_gifts", "type": "base", "fields": fields(
			m{"name": "user", "type": "relation", "collectionId": users.Id, "maxSelect": 1, "cascadeDelete": true, "required": true},
			m{"name": "readings", "type": "number", "onlyInt": true, "min": 1, "required": true},
			m{"name": "message", "type": "text", "max": 200},
			m{"name": "batch", "type": "text", "max": 40, "required": true},
			m{"name": "everyone", "type": "bool"},
			m{"name": "seenAt", "type": "date"},
			m{"name": "created", "type": "autodate", "onCreate": true},
		), "indexes": []string{
			"CREATE INDEX idx_card_gifts_user ON card_gifts (user, seenAt)",
			"CREATE UNIQUE INDEX idx_card_gifts_batch ON card_gifts (batch, user)",
			"CREATE INDEX idx_card_gifts_created ON card_gifts (created)",
		}}))
	}, func(app core.App) error { return deleteCollections(app, "card_gifts") })
}
