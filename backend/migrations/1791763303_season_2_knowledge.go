package migrations

import (
	_ "embed"
	"encoding/json"
	"strings"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The armory AI's knowledge base (1791763290_armory_ai_knowledge.go) brought up to Season 2 of AION 2
// Global (16 December 2026): a rule and a guide about the season, and the seeded entries it made
// wrong (grade names, item level gates, five arcana, six Daevanion boards, what only Korea has),
// rewritten from the official patch notes and PLAYNC's pages. An entry a superuser changed since the
// seed, or deleted, stays as it is; the new rule tells the AI that Season 2 applies where an older
// entry says otherwise.
func init() {
	register("1791763303_season_2_knowledge.go", seasonTwoKnowledgeUp, seasonTwoKnowledgeDown)
}

//go:embed 1791763303_season_2_knowledge.json
var seasonTwoKnowledge []byte

func seasonTwoEntries() ([]knowledgeEntry, error) {
	var entries []knowledgeEntry
	err := json.Unmarshal(seasonTwoKnowledge, &entries)
	return entries, err
}

func seasonTwoKnowledgeUp(app core.App) error {
	return turnSeasonTwo(app, true)
}

// Going down gives the seeded entries their first text back and deletes the season's own, those a
// superuser changed meanwhile excepted.
func seasonTwoKnowledgeDown(app core.App) error {
	return turnSeasonTwo(app, false)
}

func turnSeasonTwo(app core.App, up bool) error {
	seed, err := knowledgeSeed()
	if err != nil {
		return err
	}
	season, err := seasonTwoEntries()
	if err != nil {
		return err
	}
	return turnKnowledge(app, seed, season, up)
}

// turnKnowledge brings the entries from their texts before to those after, or back again (up false);
// one that before does not list is new. An entry that no longer reads as it was left stays.
func turnKnowledge(app core.App, before, after []knowledgeEntry, up bool) error {
	knowledge, err := app.FindCollectionByNameOrId("armory_ai_knowledge")
	if err != nil {
		return err
	}
	earlier := map[string]knowledgeEntry{}
	for _, entry := range before {
		earlier[entry.Name] = entry
	}
	for _, entry := range after {
		first, old := earlier[entry.Name]
		record, _ := app.FindFirstRecordByFilter("armory_ai_knowledge", "name = {:name}", dbx.Params{"name": entry.Name})
		from, to := first, entry
		if !up {
			from, to = entry, first
		}
		switch {
		case record == nil && up && !old:
			record = core.NewRecord(knowledge)
		case record == nil || (old || !up) && !from.kept(record):
			continue
		case !up && !old:
			if err := app.Delete(record); err != nil {
				return err
			}
			continue
		case up && !old:
			continue // a superuser already keeps an entry of that name
		}
		// One a superuser moved among the others keeps its place.
		place, moved := record.GetInt("position"), !record.IsNew() && record.GetInt("position") != from.Position
		to.write(record)
		if moved {
			record.Set("position", place)
		}
		if err := app.Save(record); err != nil {
			return err
		}
	}
	return nil
}

// kept says whether the record still reads as the entry wrote it.
func (e knowledgeEntry) kept(r *core.Record) bool {
	return r.GetString("kind") == e.Kind && r.GetString("title") == e.Title && r.GetString("summary") == e.Summary &&
		r.GetString("body") == e.Body && r.GetString("sources") == strings.Join(e.Sources, "\n")
}

// write sets the record to the entry, leaving its switch.
func (e knowledgeEntry) write(r *core.Record) {
	r.Set("name", e.Name)
	r.Set("kind", e.Kind)
	r.Set("title", e.Title)
	r.Set("summary", e.Summary)
	r.Set("body", e.Body)
	r.Set("sources", strings.Join(e.Sources, "\n"))
	r.Set("position", e.Position)
}
