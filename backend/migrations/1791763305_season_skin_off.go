package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// users.seasonSkinOff: the season whose skin the account turned off (backend/odyle/skins.go), by the
// season's id, the seasonal skin and the year the season began (christmas-2026), empty while it
// wears the season's skin. A season's skin goes on for everyone in its season, over the skin the
// account chose (users.skin), unless it was turned off for that very season, so last year's answer
// says nothing about this one. Like users.skin it is visible to the account itself, so a sign-in
// or its renewal brings it to every dashboard; only POST /api/odyle/skin writes it.
func init() {
	register("1791763305_season_skin_off.go", func(app core.App) error {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		users.Fields.Add(field(&core.TextField{}, m{"name": "seasonSkinOff", "max": 30}))
		return app.Save(users)
	}, func(app core.App) error { return removeFields(app, "users", "seasonSkinOff") })
}
