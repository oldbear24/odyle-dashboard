package migrations

import (
	"testing"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The Ascension Trial's entries join the server's other counts, the count shown last winning, also where
// the server has no row yet, and go back when the migration is undone; nothing else moves.
func TestAscensionTrialsMoveToTheirServer(t *testing.T) {
	app := newMigratedApp(t)
	record := func(collection string, values map[string]any) string {
		t.Helper()
		found, err := app.FindCollectionByNameOrId(collection)
		if err != nil {
			t.Fatal(err)
		}
		r := core.NewRecord(found)
		if collection == "users" {
			r.SetPassword("password-for-tests-only")
		}
		r.Load(values)
		if err := app.Save(r); err != nil {
			t.Fatal(err)
		}
		return r.Id
	}
	player := record("users", map[string]any{"email": "ascension@test.invalid", "displayName": "Ascension"})
	other := record("users", map[string]any{"email": "other@test.invalid", "displayName": "Other"})
	character := func(user, name, server, keys string) string {
		t.Helper()
		values := map[string]any{"user": user, "characterName": name, "server": server, "region": "GLOBAL_EU"}
		if keys != "" {
			values["keys"] = keys
		}
		return record("characters", values)
	}
	const nightmare = `"nightmare":{"base":8,"bonus":19,"at":"2026-12-24T10:00:00.000Z"}`
	const shugo = `"shugo":{"base":0,"bonus":4,"at":"2026-12-24T15:05:46.000Z"}`
	const spent, before = `{"base":2,"bonus":25,"at":"2026-12-24T18:00:00.000Z"}`, `{"base":3,"bonus":25,"at":"2026-12-24T16:00:00.000Z"}`
	alt := character(player, "Alt", "Lumiel", `{"ascension":`+before+`}`)
	main := character(player, "Main", "Lumiel", `{`+nightmare+`,"ascension":`+spent+`}`)
	unread := character(player, "Unread", "Lumiel", "")
	elsewhere := character(player, "Elsewhere", "Gauss", `{"ascension":`+before+`}`)
	others := character(other, "Others", "Lumiel", `{`+nightmare+`}`)
	record("server_counts", map[string]any{"user": player, "region": "GLOBAL_EU", "server": "Lumiel", "counts": `{` + shugo + `}`})
	record("server_counts", map[string]any{"user": other, "region": "GLOBAL_EU", "server": "Lumiel", "counts": `{` + shugo + `}`})

	text := func(query string, params dbx.Params) string {
		t.Helper()
		var out string
		if err := app.DB().NewQuery(query).Bind(params).Row(&out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	want := func(what string, keys map[string]string, counts [3]string) {
		t.Helper()
		for id, want := range keys {
			if got := text("SELECT COALESCE(json(keys), 'null') FROM characters WHERE id = {:id}", dbx.Params{"id": id}); got != want {
				t.Fatalf("%s: a character has %s, want %s", what, got, want)
			}
		}
		for i, row := range [][2]string{{player, "Lumiel"}, {player, "Gauss"}, {other, "Lumiel"}} {
			if got := text("SELECT json(counts) FROM server_counts WHERE user = {:user} AND region = 'GLOBAL_EU' AND server = {:server}", dbx.Params{"user": row[0], "server": row[1]}); got != counts[i] {
				t.Fatalf("%s: %s has %s, want %s", what, row[1], got, counts[i])
			}
		}
		if rows := text("SELECT COUNT(*) FROM server_counts", nil); rows != "3" {
			t.Fatalf("%s: %s rows, want one an account and server", what, rows)
		}
	}
	if err := ascensionToServer(app); err != nil {
		t.Fatal(err)
	}
	want("moved", map[string]string{alt: "null", main: `{` + nightmare + `}`, unread: "null", elsewhere: "null", others: `{` + nightmare + `}`},
		[3]string{`{` + shugo + `,"ascension":` + spent + `}`, `{"ascension":` + before + `}`, `{` + shugo + `}`})
	// PocketBase reads the new row as a record.
	if row, err := app.FindFirstRecordByFilter("server_counts", "server = 'Gauss'"); err != nil || len(row.Id) != 15 || row.GetDateTime("created").IsZero() {
		t.Fatalf("the row %v: %v", row, err)
	}

	if err := ascensionToCharacters(app); err != nil {
		t.Fatal(err)
	}
	want("undone", map[string]string{alt: `{"ascension":` + spent + `}`, main: `{` + nightmare + `,"ascension":` + spent + `}`, unread: `{"ascension":` + spent + `}`, elsewhere: `{"ascension":` + before + `}`, others: `{` + nightmare + `}`},
		[3]string{`{` + shugo + `}`, `{}`, `{` + shugo + `}`})
}
