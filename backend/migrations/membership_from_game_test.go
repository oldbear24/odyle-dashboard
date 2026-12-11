package migrations

import (
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Since 3.0.0 only the game answers the membership: accounts it has not reported an end for become
// "no" with the smaller cap, whatever they answered; one with an end from the game keeps "yes".
func TestOnlyTheGamesMembershipStays(t *testing.T) {
	app := newMigratedApp(t)
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatal(err)
	}
	characters, err := app.FindCollectionByNameOrId("characters")
	if err != nil {
		t.Fatal(err)
	}
	account := func(name, membership, until string) (*core.Record, *core.Record) {
		t.Helper()
		user := core.NewRecord(users)
		user.SetEmail(name + "@test.invalid")
		user.SetPassword("password-for-tests-only")
		user.Set("displayName", name)
		user.Set("membership", membership)
		user.Set("membershipUntil", until)
		user.Set("membershipTold", "soon")
		if err := app.Save(user); err != nil {
			t.Fatal(err)
		}
		c := core.NewRecord(characters)
		c.Set("user", user.Id)
		c.Set("characterName", name)
		c.Set("server", "Lumiel")
		c.Set("region", "GLOBAL_EU")
		c.Set("answeredCap", 840)
		if err := app.Save(c); err != nil {
			t.Fatal(err)
		}
		return user, c
	}
	said, saidChar := account("Said", "yes", "")
	open, openChar := account("Open", "", "")
	game, gameChar := account("Game", "yes", time.Now().Add(20*24*time.Hour).UTC().Format("2006-01-02 15:04:05.000Z"))
	if err := membershipFromGame(app); err != nil {
		t.Fatal(err)
	}
	for _, check := range []struct {
		user, character  *core.Record
		membership, told string
		cap              int64
	}{{said, saidChar, "no", "", 560}, {open, openChar, "no", "", 560}, {game, gameChar, "yes", "soon", 840}} {
		user, _ := app.FindRecordById("users", check.user.Id)
		c, _ := app.FindRecordById("characters", check.character.Id)
		if user.GetString("membership") != check.membership || user.GetString("membershipTold") != check.told || c.GetInt64("answeredCap") != check.cap {
			t.Fatalf("%s: %q %q, cap %d", check.user.GetString("displayName"), user.GetString("membership"), user.GetString("membershipTold"), c.GetInt64("answeredCap"))
		}
	}
}
