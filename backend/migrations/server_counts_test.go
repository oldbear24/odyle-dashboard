package migrations

import (
	"testing"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The Shugo and invasion keys move from the characters to their server, the count shown last winning,
// and back when the migration is undone; a character's other counts stay with it.
func TestKeyCountsMoveToTheirServer(t *testing.T) {
	app := newMigratedApp(t)
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatal(err)
	}
	characters, err := app.FindCollectionByNameOrId("characters")
	if err != nil {
		t.Fatal(err)
	}
	user := core.NewRecord(users)
	user.SetEmail("counts@test.invalid")
	user.SetPassword("password-for-tests-only")
	user.Set("displayName", "Counts")
	if err := app.Save(user); err != nil {
		t.Fatal(err)
	}
	character := func(name, server, keys string) string {
		t.Helper()
		c := core.NewRecord(characters)
		c.Set("user", user.Id)
		c.Set("characterName", name)
		c.Set("server", server)
		c.Set("region", "GLOBAL_EU")
		if keys != "" {
			c.Set("keys", keys)
		}
		if err := app.Save(c); err != nil {
			t.Fatal(err)
		}
		return c.Id
	}
	main := character("Main", "Lumiel", `{"shugo":{"base":0,"bonus":4,"at":"2026-12-24T15:05:46.000Z"},"invasion":{"base":2,"bonus":0,"at":"2026-12-20T10:00:00.000Z"},"nightmare":{"base":8,"bonus":19,"at":"2026-12-24T10:00:00.000Z"}}`)
	alt := character("Alt", "Lumiel", `{"shugo":{"base":2,"bonus":5,"at":"2026-12-22T20:01:32.000Z"},"invasion":{"base":1,"bonus":0,"at":"2026-12-24T13:34:20.000Z"}}`)
	unread, elsewhere := character("Unread", "Lumiel", ""), character("Elsewhere", "Gauss", `{"shugo":{"base":7,"bonus":0,"at":"2026-12-01T10:00:00.000Z"}}`)
	text := func(query string, params dbx.Params) string {
		t.Helper()
		var out string
		if err := app.DB().NewQuery(query).Bind(params).Row(&out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	keys := func(id string) string {
		return text("SELECT COALESCE(json(keys), 'null') FROM characters WHERE id = {:id}", dbx.Params{"id": id})
	}
	counts := func(server string) string {
		return text("SELECT json(counts) FROM server_counts WHERE user = {:user} AND region = 'GLOBAL_EU' AND server = {:server}", dbx.Params{"user": user.Id, "server": server})
	}
	if err := countsToServers(app); err != nil {
		t.Fatal(err)
	}
	const shugo, invasion = `{"base":0,"bonus":4,"at":"2026-12-24T15:05:46.000Z"}`, `{"base":1,"bonus":0,"at":"2026-12-24T13:34:20.000Z"}`
	if got := text("SELECT json_extract(counts, '$.shugo') || json_extract(counts, '$.invasion') FROM server_counts WHERE server = 'Lumiel'", nil); got != shugo+invasion {
		t.Fatalf("Lumiel has %s", got)
	}
	if got := counts("Gauss"); got != `{"shugo":{"base":7,"bonus":0,"at":"2026-12-01T10:00:00.000Z"}}` {
		t.Fatalf("Gauss has %s", got)
	}
	if rows := text("SELECT COUNT(*) FROM server_counts", nil); rows != "2" {
		t.Fatalf("%s rows, want one a server", rows)
	}
	if got := keys(main); got != `{"nightmare":{"base":8,"bonus":19,"at":"2026-12-24T10:00:00.000Z"}}` {
		t.Fatalf("the main keeps %s", got)
	}
	for _, id := range []string{alt, unread, elsewhere} {
		if got := keys(id); got != "null" {
			t.Fatalf("a character without counts of its own keeps %s", got)
		}
	}
	// PocketBase reads the rows as records.
	if row, err := app.FindFirstRecordByFilter("server_counts", "server = 'Lumiel'"); err != nil || len(row.Id) != 15 || row.GetDateTime("created").IsZero() {
		t.Fatalf("the row %v: %v", row, err)
	}

	if err := countsToCharacters(app); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{main, alt, unread} {
		if got := text("SELECT json_extract(keys, '$.shugo') || json_extract(keys, '$.invasion') FROM characters WHERE id = {:id}", dbx.Params{"id": id}); got != shugo+invasion {
			t.Fatalf("a character of the server got %s back", got)
		}
	}
	if got := text("SELECT json_extract(keys, '$.nightmare.base') FROM characters WHERE id = {:id}", dbx.Params{"id": main}); got != "8" {
		t.Fatalf("the main lost its own count: %s", got)
	}
}
