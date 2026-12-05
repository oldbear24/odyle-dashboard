package odyle

import (
	"slices"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Skins colour the whole dashboard (src/skins.js and src/skins.css, from 2.1.0). The account keeps
// the one it chose last (users.skin, from 2.3.0), so every dashboard it signs in to wears it; an
// account that never chose one leaves each browser its own (localStorage odyle.skin).
var skins = []string{"ivory", "midnight", "emerald", "starlight"}

// POST /api/odyle/skin {skin} saves the account's skin and tells its open dashboards at once. It
// writes only that field, so a save of the account elsewhere keeps it.
func skinChoice(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, _ *[]string) (any, error) {
		skin := b.str("skin")
		if !slices.Contains(skins, skin) {
			return nil, badRequest("Choose one of the skins offered.")
		}
		if _, err := app.DB().NewQuery("UPDATE users SET skin = {:skin} WHERE id = {:id}").Bind(dbx.Params{"skin": skin, "id": user.Id}).Execute(); err != nil {
			return nil, err
		}
		changes(app).user(app, user.Id, func(n *userNews) { n.skin = skin })
		return map[string]any{"skin": skin}, nil
	})
}
