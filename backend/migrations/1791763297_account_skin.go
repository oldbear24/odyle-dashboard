package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// The account keeps the dashboard skin it chose last (backend/odyle/skins.go): users.skin, one of
// the dashboard's skin ids, empty until one is chosen. Like the account's other fields it is
// visible to the account itself, so a sign-in or its renewal brings it to every dashboard; only
// POST /api/odyle/skin writes it (users have no update rule).
func init() {
	register("1791763297_account_skin.go", func(app core.App) error {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		users.Fields.Add(field(&core.TextField{}, m{"name": "skin", "max": 20}))
		return app.Save(users)
	}, func(app core.App) error { return removeFields(app, "users", "skin") })
}
