package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// The alerts a player chooses (backend/odyle/playeralerts.go): enough Odyle for a dungeon, short
// for a planned run, weekly entries left before the reset. users.alertsTold is what was last told of
// each, so a restart repeats none; it is hidden, only the job and the data export read it. The
// settings themselves are part of users.notifications, which holds the characters and dungeons
// chosen from now on and needs more room for them.
func init() {
	register("1791763311_player_alerts.go", func(app core.App) error {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		users.Fields.Add(field(&core.JSONField{}, m{"name": "alertsTold", "hidden": true}))
		if f, ok := users.Fields.GetByName("notifications").(*core.JSONField); ok {
			f.MaxSize = 10000
		}
		return app.Save(users)
	}, func(app core.App) error { return removeFields(app, "users", "alertsTold") })
}
