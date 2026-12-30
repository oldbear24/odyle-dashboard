package migrations

import (
	"slices"
	"strings"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The patches of 23 and 30 December 2026 in the game rules superusers keep:
//
//   - the dungeon catalog: Dying Dramata's Nest, open since 23 December, when it is not listed yet (its
//     cost unconfirmed, since the patch notes name none), after the last Expedition; one listed
//     already gets the combat power it asks for when it names none. A category typed "Sancturary"
//     becomes "Sanctuary". An empty catalog stays empty: wishlists and runs take any name with it.
//   - the maps: TH.GL calls the Outer Abyss "Chaotic Outer Reshanta" now and answers its old name,
//     "Chaotic Upper Reshanta", with an error, so a map linked to it is linked to the new one.
//
// Going down leaves them: the old release reads every one of them.
func init() {
	register("1791763312_december_patches_rules.go", decemberRulesUp, func(core.App) error { return nil })
}

func decemberRulesUp(app core.App) error {
	return changeSettingsLists(app, map[string]func([]m) []m{"dungeons": decemberCatalog, "maps": outerReshanta})
}

func decemberCatalog(catalog []m) []m {
	nest := m{"name": "Dying Dramata's Nest", "category": "Expedition", "cost": 0, "partySize": 5, "unconfirmed": true}
	modes := []m{{"name": "Normal", "combatPower": 180000}, {"name": "Hard", "combatPower": 220000}}
	at, listed := len(catalog), false
	for i, d := range catalog {
		category, _ := d["category"].(string)
		if strings.EqualFold(category, "Sancturary") {
			d["category"] = "Sanctuary"
		}
		if strings.EqualFold(category, "Expedition") {
			at = i + 1
		}
		if strings.ReplaceAll(catalogKey(d), "’", "'") == "dying dramata's nest" {
			listed = true
			if d["modes"] == nil {
				d["modes"] = modes
			}
		}
	}
	if listed || len(catalog) >= 200 {
		return catalog
	}
	nest["modes"] = modes
	return slices.Insert(catalog, at, nest)
}

func outerReshanta(maps []m) []m {
	for _, one := range maps {
		if one["thgl"] == "Chaotic Upper Reshanta" {
			one["thgl"] = "Chaotic Outer Reshanta"
		}
		if one["name"] == "Chaotic Upper Reshanta" {
			one["name"] = "Chaotic Outer Reshanta"
		}
	}
	return maps
}
