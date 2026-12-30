package migrations

import (
	"encoding/json"
	"slices"
	"strings"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Season 2 of AION 2 Global (16 December 2026) in the game rules superusers keep:
//
//   - the dungeon catalog: the season's two new dungeons, Cradle of Nihility and Submerged Life
//     Temple, when it does not list them yet (their cost unconfirmed, since the patch notes name
//     none), and the combat power the game asks for to enter each mode of the dungeons it lists,
//     from the notes' table. Names, costs, party sizes and categories stay as they are, and an empty
//     catalog stays empty: wishlists and runs take any name with it.
//   - the class roles: the Brawler, a damage class, when a saved table does not name it.
func init() {
	register("1791763302_season_2_rules.go", seasonTwoRulesUp, seasonTwoRulesDown)
}

// requiredPower is the combat power a dungeon's modes ask for, by its name in lower case.
// Exploration asks for as much as Normal or less, so it is not listed.
var requiredPower = map[string][]m{
	"krao cave":             {{"name": "Normal", "combatPower": 40000}, {"name": "Hard", "combatPower": 120000}},
	"draupnir":              {{"name": "Normal", "combatPower": 40000}, {"name": "Hard", "combatPower": 120000}},
	"urugugu canyon":        {{"name": "Normal", "combatPower": 60000}, {"name": "Hard", "combatPower": 120000}},
	"vakron sky island":     {{"name": "Normal", "combatPower": 60000}, {"name": "Hard", "combatPower": 120000}},
	"fire temple":           {{"name": "Normal", "combatPower": 80000}, {"name": "Hard", "combatPower": 120000}},
	"ferocious horn den":    {{"name": "Normal", "combatPower": 80000}, {"name": "Hard", "combatPower": 120000}},
	"cradle of nihility":    {{"name": "Normal", "combatPower": 180000}, {"name": "Hard", "combatPower": 220000}},
	"deus research base":    {{"name": "Stage 1", "combatPower": 60000}, {"name": "Stage 2", "combatPower": 100000}},
	"shattered arkanis":     {{"name": "Stage 1", "combatPower": 60000}, {"name": "Stage 2", "combatPower": 100000}},
	"submerged life temple": {{"name": "Stage 1", "combatPower": 180000}, {"name": "Stage 2", "combatPower": 210000}, {"name": "Stage 3", "combatPower": 240000}},
}

func seasonTwoRulesUp(app core.App) error {
	return changeGameRules(app, func(catalog []m) []m {
		for _, d := range catalog {
			if modes := requiredPower[catalogKey(d)]; modes != nil && d["modes"] == nil {
				d["modes"] = modes
			}
		}
		for _, d := range []m{{"name": "Cradle of Nihility", "category": "Expedition"}, {"name": "Submerged Life Temple", "category": "Transcendence"}} {
			if len(catalog) == 0 || len(catalog) >= 200 || slices.ContainsFunc(catalog, func(listed m) bool { return catalogKey(listed) == catalogKey(d) }) {
				continue
			}
			d["cost"], d["partySize"], d["unconfirmed"], d["modes"] = 0, 5, true, requiredPower[catalogKey(d)]
			// After the last dungeon of its category, else at the end.
			at := len(catalog)
			for i, listed := range catalog {
				if category, _ := listed["category"].(string); strings.EqualFold(category, d["category"].(string)) {
					at = i + 1
				}
			}
			catalog = slices.Insert(catalog, at, d)
		}
		return catalog
	}, func(roles []m) []m {
		if len(roles) == 0 || slices.ContainsFunc(roles, func(r m) bool { class, _ := r["class"].(string); return strings.EqualFold(class, "Brawler") }) {
			return roles
		}
		return append(roles, m{"class": "Brawler", "role": "damage"})
	})
}

// Going down drops the modes; the dungeons and the role stay, as a superuser may use them.
func seasonTwoRulesDown(app core.App) error {
	return changeGameRules(app, func(catalog []m) []m {
		for _, d := range catalog {
			delete(d, "modes")
		}
		return catalog
	}, func(roles []m) []m { return roles })
}

func catalogKey(d m) string {
	name, _ := d["name"].(string)
	return strings.ToLower(strings.Join(strings.Fields(name), " "))
}

// changeGameRules rewrites the dungeon catalog and the class roles of the kept settings.
func changeGameRules(app core.App, catalog, roles func([]m) []m) error {
	return changeSettingsLists(app, map[string]func([]m) []m{"dungeons": catalog, "classRoles": roles})
}

// changeSettingsLists rewrites lists of the kept settings, each by its field; a field that holds no
// list of objects stays as it is.
func changeSettingsLists(app core.App, changes map[string]func([]m) []m) error {
	records, err := app.FindAllRecords("odyle_settings")
	if err != nil {
		return err
	}
	for _, r := range records {
		for field, change := range changes {
			var items []m
			if json.Unmarshal([]byte(r.GetString(field)), &items) == nil && len(items) > 0 {
				r.Set(field, change(items))
			}
		}
		if err := app.Save(r); err != nil {
			return err
		}
	}
	return nil
}
