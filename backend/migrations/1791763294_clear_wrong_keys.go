package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// The key counts stored before 1.11.1 came from Windows 1.3.0, which read them from counters that are not
// the keys (80000001 and 90000004, per-character counters of something else; the Shugo Festival keys are
// resource 1). They are cleared; apps from 1.3.1 on send the right ones again. Nothing to restore going down.
func init() {
	register("1791763294_clear_wrong_keys.go", func(app core.App) error {
		_, err := app.DB().NewQuery(`UPDATE characters SET keys = NULL WHERE keys IS NOT NULL`).Execute()
		return err
	}, func(app core.App) error { return nil })
}
