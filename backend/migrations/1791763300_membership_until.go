package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// The membership's end as the game reports it (backend/odyle/membership.go): the Windows app reads
// it at each character login and sends it, the odyle-membership job warns before it and switches
// the account to "no" once it passed. users.membershipUntil is that end (empty while the game has
// not reported one), users.membershipTold the last warning sent for it ("soon", "today", "ended",
// or empty), so a restart repeats none. Like the account's other fields they are visible to the
// account itself; only the backend writes them.
func init() {
	register("1791763300_membership_until.go", func(app core.App) error {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		users.Fields.Add(field(&core.DateField{}, m{"name": "membershipUntil"}))
		users.Fields.Add(field(&core.TextField{}, m{"name": "membershipTold", "max": 10}))
		return app.Save(users)
	}, func(app core.App) error { return removeFields(app, "users", "membershipUntil", "membershipTold") })
}
