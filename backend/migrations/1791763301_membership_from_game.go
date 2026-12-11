package migrations

import (
	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Since dashboard 3.0.0 the game alone says whether an account has the membership
// (backend/odyle/membership.go): players no longer answer it. Every account the game has not
// reported a membership for (no membershipUntil) is set to "no", so no answer of the player's
// stays for good; one that has it gets "yes" at the next character login read by Odyle for
// Windows 1.5.0. Each character's answeredCap follows its account's answer under the caps the
// clock uses.
func init() {
	register("1791763301_membership_from_game.go", membershipFromGame, func(core.App) error { return nil })
}

func membershipFromGame(app core.App) error {
	least, most := int64(560), int64(840)
	if record, err := app.FindFirstRecordByFilter("odyle_settings", "id != ''"); err == nil {
		var clock struct {
			Caps []int64 `json:"caps"`
		}
		if record.UnmarshalJSONField("clock", &clock) == nil && len(clock.Caps) > 0 {
			least, most = clock.Caps[0], clock.Caps[len(clock.Caps)-1]
		}
	}
	if _, err := app.DB().NewQuery("UPDATE users SET membership = 'no', membershipTold = '' WHERE COALESCE(membershipUntil, '') = ''").Execute(); err != nil {
		return err
	}
	_, err := app.DB().NewQuery("UPDATE characters SET answeredCap = CASE (SELECT membership FROM users WHERE users.id = characters.user) WHEN 'yes' THEN {:most} ELSE {:least} END").
		Bind(dbx.Params{"most": most, "least": least}).Execute()
	return err
}
