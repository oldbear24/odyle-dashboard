package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// One card reading a day for the account, not one for each character (2.8.0, the owner's call):
// the first character the reader reads in a daily period earns its account the day's readings
// (backend/odyle/fortune.go grantDailyReading), and the others that day earn nothing. The day is
// claimed on the account, users.readingDay (hidden, like users.spins), in place of each
// character's character_jobs.spinDay, which goes. An account whose character already earned
// today's reading keeps that day, so nobody earns twice on the day this runs. Going down gives the
// characters their field back, empty: each earns its reading again from the next one.
func init() {
	register("1791763299_one_reading_a_day.go", oneReadingADayUp, oneReadingADayDown)
}

func oneReadingADayUp(app core.App) error {
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		return err
	}
	users.Fields.Add(field(&core.TextField{}, m{"name": "readingDay", "max": 10, "hidden": true}))
	if err := app.Save(users); err != nil {
		return err
	}
	if _, err := app.DB().NewQuery("UPDATE users SET readingDay = COALESCE((SELECT MAX(j.spinDay) FROM character_jobs j JOIN characters c ON c.id = j.character " +
		"WHERE c.user = users.id), '')").Execute(); err != nil {
		return err
	}
	return removeFields(app, "character_jobs", "spinDay")
}

func oneReadingADayDown(app core.App) error {
	jobs, err := app.FindCollectionByNameOrId("character_jobs")
	if err != nil {
		return err
	}
	jobs.Fields.Add(field(&core.TextField{}, m{"name": "spinDay", "max": 10}))
	if err := app.Save(jobs); err != nil {
		return err
	}
	return removeFields(app, "users", "readingDay")
}
