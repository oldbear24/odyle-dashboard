package odyle

import (
	"regexp"
	"slices"
	"strconv"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Skins colour the whole dashboard (src/skins.js and src/skins.css, from 2.1.0). The account keeps
// the one it chose last (users.skin, from 2.3.0), so every dashboard it signs in to wears it; an
// account that never chose one leaves each browser its own (localStorage odyle.skin). The nine
// after starlight came in 3.11.0.
var skins = []string{
	"ivory", "midnight", "emerald", "starlight",
	"amethyst", "bordeaux", "mint", "ember", "slate", "lagoon", "porcelain", "vellum", "dawn",
	"christmas",
}

// Seasonal skins (from 3.8.0) are offered and worn only in their season, which the dashboard keeps
// (src/skins.js): everyone wears the season's skin then, over the one they chose, unless they turned
// it off for that season (users.seasonSkinOff, the season's id: christmas-2026 for the Christmas
// that began in December 2026).
var seasonSkins = []string{"christmas"}

var seasonID = regexp.MustCompile(`^([a-z]+)-(\d{4})$`)

// A season the dashboard can be in now: a seasonal skin and a year from the last to the next, as
// the browsers' clocks and time zones see it.
func seasonOffered(id string, now time.Time) bool {
	m := seasonID.FindStringSubmatch(id)
	if m == nil || !slices.Contains(seasonSkins, m[1]) {
		return false
	}
	year, _ := strconv.Atoi(m[2])
	return year >= now.Year()-1 && year <= now.Year()+1
}

// POST /api/odyle/skin {skin, season} saves the account's skin and tells its open dashboards at
// once. A lasting skin becomes the account's skin and, with the season the dashboard is in, turns
// that season's skin off; a seasonal skin puts it on again and keeps the lasting one for after the
// season. It answers and sends what the account keeps, {skin, seasonSkinOff}, and writes only those
// fields, so a save of the account elsewhere keeps them.
func skinChoice(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, _ *[]string) (any, error) {
		skin, season := b.str("skin"), b.str("season")
		if !slices.Contains(skins, skin) {
			return nil, badRequest("Choose one of the skins offered.")
		}
		kept, off := user.GetString("skin"), user.GetString("seasonSkinOff")
		switch {
		case slices.Contains(seasonSkins, skin):
			off = ""
		case season != "":
			if !seasonOffered(season, time.Now()) {
				return nil, badRequest("Choose one of the seasons offered.")
			}
			kept, off = skin, season
		default:
			kept = skin
		}
		if _, err := app.DB().NewQuery("UPDATE users SET skin = {:skin}, seasonSkinOff = {:off} WHERE id = {:id}").Bind(dbx.Params{"skin": kept, "off": off, "id": user.Id}).Execute(); err != nil {
			return nil, err
		}
		changes(app).user(app, user.Id, func(n *userNews) { n.skin = &accountSkin{Skin: kept, SeasonSkinOff: off} })
		return map[string]any{"skin": kept, "seasonSkinOff": off}, nil
	})
}

// What the account keeps of its skins, as its news and the answer carry it.
type accountSkin struct {
	Skin          string `json:"skin"`
	SeasonSkinOff string `json:"seasonSkinOff"`
}
