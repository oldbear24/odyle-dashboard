package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// armory_ranks.goneAt: since when PLAYNC no longer lists the character (it was deleted, or moved to
// another server), empty for one it lists. Such a row is hidden from the top players and every list
// at once, asked for again for a day, and then deleted with its history (backend/odyle/ranks.go,
// loseRank). Until 3.4.0 one answer that PLAYNC does not know a character deleted its row.
func init() {
	register("1791763304_armory_gone.go", armoryGoneUp, armoryGoneDown)
}

func armoryGoneUp(app core.App) error {
	ranks, err := app.FindCollectionByNameOrId("armory_ranks")
	if err != nil {
		return err
	}
	ranks.Fields.Add(field(&core.DateField{}, m{"name": "goneAt"}))
	// The scout looks for such rows before each page it asks for, and nearly always there is none.
	ranks.AddIndex("idx_armory_ranks_gone", false, "`checkedAt`", "`goneAt` != ''")
	return app.Save(ranks)
}

// Going down, the rows of characters PLAYNC no longer lists go: hidden without goneAt would read as
// hidden by a superuser.
func armoryGoneDown(app core.App) error {
	if _, err := app.DB().NewQuery("DELETE FROM armory_ranks WHERE goneAt != ''").Execute(); err != nil {
		return err
	}
	ranks, err := app.FindCollectionByNameOrId("armory_ranks")
	if err != nil {
		return err
	}
	ranks.RemoveIndex("idx_armory_ranks_gone")
	if err := app.Save(ranks); err != nil {
		return err
	}
	return removeFields(app, "armory_ranks", "goneAt")
}
