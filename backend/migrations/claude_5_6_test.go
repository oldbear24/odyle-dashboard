package migrations

import "testing"

// A new server starts with Claude Opus 5.6. A saved Opus or Sonnet moves to its successor and back
// when the migration is undone, never from one to the other; Haiku stays.
func TestTheSavedAiModelMovesToItsSuccessor(t *testing.T) {
	app := newMigratedApp(t)
	saved := func() string {
		t.Helper()
		record, err := app.FindFirstRecordByFilter("odyle_settings", `id != ""`)
		if err != nil {
			t.Fatal(err)
		}
		return record.GetString("aiModel")
	}
	if model := saved(); model != "claude-opus-5-6" {
		t.Fatalf("a new server starts with %q", model)
	}
	for _, c := range []struct{ before, after string }{
		{"claude-opus-5-5", "claude-opus-5-6"},
		{"claude-sonnet-5-5", "claude-sonnet-5-6"},
		{"claude-haiku-5-5", "claude-haiku-5-5"},
		{"", ""},
	} {
		if err := setAll(app, "odyle_settings", m{"aiModel": c.before}); err != nil {
			t.Fatal(err)
		}
		if err := swapAiModels(app, "5-5", "5-6"); err != nil {
			t.Fatal(err)
		}
		if model := saved(); model != c.after {
			t.Fatalf("%q became %q, not %q", c.before, model, c.after)
		}
		if err := swapAiModels(app, "5-6", "5-5"); err != nil {
			t.Fatal(err)
		}
		if model := saved(); model != c.before {
			t.Fatalf("%q came back as %q", c.before, model)
		}
	}
}
