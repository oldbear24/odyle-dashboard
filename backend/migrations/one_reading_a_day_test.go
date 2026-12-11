package migrations

import (
	"testing"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The day's card reading moves from each character to the account: an account keeps the latest
// day one of its characters earned, so nobody earns twice on the day it runs; an account none of
// whose characters earned one starts empty; the characters' field goes, and comes back going down.
func TestTheDailyReadingMovesToTheAccount(t *testing.T) {
	app := newMigratedApp(t)
	if err := oneReadingADayDown(app); err != nil {
		t.Fatal(err)
	}
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatal(err)
	}
	characters, err := app.FindCollectionByNameOrId("characters")
	if err != nil {
		t.Fatal(err)
	}
	account := func(name string, days ...string) *core.Record {
		t.Helper()
		u := core.NewRecord(users)
		u.SetEmail(name + "@test.invalid")
		u.SetPassword("password-for-tests-only")
		u.Set("displayName", name)
		if err := app.Save(u); err != nil {
			t.Fatal(err)
		}
		for i, day := range days {
			c := core.NewRecord(characters)
			c.Set("user", u.Id)
			c.Set("characterName", name+string(rune('A'+i)))
			c.Set("server", "Lumiel")
			c.Set("region", "GLOBAL_EU")
			if err := app.Save(c); err != nil {
				t.Fatal(err)
			}
			if _, err := app.DB().NewQuery("INSERT INTO character_jobs (id, character, spinDay) VALUES ({:id}, {:character}, {:day})").
				Bind(dbx.Params{"id": c.Id, "character": c.Id, "day": day}).Execute(); err != nil {
				t.Fatal(err)
			}
		}
		return u
	}
	played := account("Played", "2026-12-10", "2026-12-11", "")
	idle := account("Idle", "")
	none := account("None")

	if err := oneReadingADayUp(app); err != nil {
		t.Fatal(err)
	}
	for u, want := range map[*core.Record]string{played: "2026-12-11", idle: "", none: ""} {
		got, err := app.FindRecordById("users", u.Id)
		if err != nil {
			t.Fatal(err)
		}
		if got.GetString("readingDay") != want {
			t.Fatalf("%s: readingDay %q, want %q", u.GetString("displayName"), got.GetString("readingDay"), want)
		}
	}
	jobs, err := app.FindCollectionByNameOrId("character_jobs")
	if err != nil {
		t.Fatal(err)
	}
	if jobs.Fields.GetByName("spinDay") != nil {
		t.Fatal("character_jobs still has spinDay")
	}

	if err := oneReadingADayDown(app); err != nil {
		t.Fatal(err)
	}
	if jobs, err = app.FindCollectionByNameOrId("character_jobs"); err != nil || jobs.Fields.GetByName("spinDay") == nil {
		t.Fatalf("character_jobs has no spinDay again: %v", err)
	}
	if users, err = app.FindCollectionByNameOrId("users"); err != nil || users.Fields.GetByName("readingDay") != nil {
		t.Fatalf("users still has readingDay: %v", err)
	}
}
