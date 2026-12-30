package migrations

import (
	_ "embed"
	"encoding/json"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The armory AI's knowledge base brought up to the patches of 23 and 30 December 2026, from their
// official notes: Dying Dramata's Nest, the crafting step in between (Celestial and Demonic Dragon
// Lord), six Stigma skills, the halved PvP damage and the class changes, the Middle Abyss and Abyss
// Outland. As with Season 2 (1791763303_season_2_knowledge.go), an entry a superuser changed or
// deleted stays as it is.
func init() {
	register("1791763313_december_patches_knowledge.go", decemberKnowledgeUp, decemberKnowledgeDown)
}

//go:embed 1791763313_december_patches_knowledge.json
var decemberKnowledge []byte

func decemberEntries() ([]knowledgeEntry, error) {
	var entries []knowledgeEntry
	err := json.Unmarshal(decemberKnowledge, &entries)
	return entries, err
}

func decemberKnowledgeUp(app core.App) error { return turnDecember(app, true) }

// Going down gives the entries their Season 2 texts back.
func decemberKnowledgeDown(app core.App) error { return turnDecember(app, false) }

func turnDecember(app core.App, up bool) error {
	season, err := seasonTwoEntries()
	if err != nil {
		return err
	}
	december, err := decemberEntries()
	if err != nil {
		return err
	}
	return turnKnowledge(app, season, december, up)
}
