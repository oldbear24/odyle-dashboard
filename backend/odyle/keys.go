package odyle

import (
	"math"
	"slices"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Game keys. The Windows app reads two key counts from the own character's game traffic and
// sends them (POST /api/odyle/keys): the Shugo Festival keys, which the game shows as base +
// bonus (keys from items), and the Dimensional Invasion reward keys, one number. The latest
// counts are characters.keys, which rooms see with the shared character like its Odyle. They
// come only from the game: nobody types or edits them, and no history, cap or forecast is kept.

// keyNames are the counts the backend stores; the app may send others, which are ignored, so a
// newer app can send a count an older backend does not know yet.
var keyNames = []string{"shugo", "invasion"}

// keyMax bounds each number of a count.
const keyMax = 1000

// wrongKeysApp is the Windows app whose key counts are not stored: 1.3.0 read them from counters that are
// not the keys (fixed in 1.3.1). The version is the one its reader session reported.
func wrongKeysApp(version string) bool { return version == "1.3.0" || version == "1.3.0.0" }

// keyCount is one stored count: base and bonus as the game showed them, and at, when the game
// first showed these numbers (a count sent again unchanged keeps its at, like lastReadingAt).
type keyCount struct {
	Base  int64  `json:"base"`
	Bonus int64  `json:"bonus"`
	At    string `json:"at"`
}

// keysOf is the character's stored counts by name, empty without any.
func keysOf(c *Character) map[string]keyCount {
	stored := map[string]keyCount{}
	// A stored null leaves the map nil.
	if c.UnmarshalJSONField("keys", &stored) != nil || stored == nil {
		return map[string]keyCount{}
	}
	return stored
}

// keyNumber reads a base or a bonus: a whole number from 0 to keyMax.
func keyNumber(value any) (int64, error) {
	f, ok := value.(float64)
	if !ok || f != math.Trunc(f) || f < 0 || f > keyMax {
		return 0, badRequest("Key counts must be whole numbers from 0 to 1000.")
	}
	return int64(f), nil
}

// validKeys reads the counts a request sends: an object with at least one known count, each
// {base, bonus} (bonus left out is 0). Unknown names, and known ones sent as null, are left out.
func validKeys(value any) (map[string]keyCount, error) {
	sent, ok := value.(map[string]any)
	out := map[string]keyCount{}
	for _, name := range keyNames {
		raw, has := sent[name]
		if !has || raw == nil {
			continue
		}
		count, ok := raw.(map[string]any)
		if !ok {
			return nil, badRequest("Key counts must be whole numbers from 0 to 1000.")
		}
		base, err := keyNumber(count["base"])
		if err != nil {
			return nil, err
		}
		var bonus int64
		if v, has := count["bonus"]; has && v != nil {
			if bonus, err = keyNumber(v); err != nil {
				return nil, err
			}
		}
		out[name] = keyCount{Base: base, Bonus: bonus}
	}
	if !ok || len(out) == 0 {
		return nil, badRequest("Send at least one key count the game showed: shugo or invasion.")
	}
	return out, nil
}

// gameKeys stores the key counts the game showed a character of the account (POST /api/odyle/keys,
// the Windows app's paired PC). A request replaces only the counts it sends; a count sent
// unchanged keeps the time it was first shown, and nothing is written when no count changed.
// Answers { keys, serverNow } with every stored count.
func gameKeys(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, _ *[]string) (any, error) {
		if readSettings(app).ReaderPaused {
			return nil, unavailable("Packet readers are paused by the server operators.")
		}
		session, err := ownSession(app, user.Id, b.str("sessionId"))
		if err != nil {
			return nil, err
		}
		// Only the paired PC that opened the session, like its readings (report).
		if device, err := pairedRequest(e); err != nil || session.Device() != device {
			return nil, unauthorized(pairAgain)
		}
		c, err := ownCharacter(app, user.Id, b.str("characterId"))
		if err != nil {
			return nil, err
		}
		if adapter, _ := b.text("adapter"); !slices.Contains(acceptedAdapters(app), adapter) {
			return nil, badRequest("This packet adapter is not accepted.")
		}
		read, err := validKeys(b["keys"])
		if err != nil {
			return nil, err
		}
		at, stored, changed := now(), keysOf(c), false
		// Windows 1.3.0 read the keys from the wrong counters (80000001 and 90000004 are per-character
		// counters of something else): its counts are answered as taken, so it does not retry, and never stored.
		if wrongKeysApp(session.AppVersion()) {
			return map[string]any{"keys": stored, "serverNow": at, "ignored": true}, nil
		}
		for name, count := range read {
			if was, ok := stored[name]; ok && was.Base == count.Base && was.Bonus == count.Bonus {
				continue
			}
			count.At = at
			stored[name], changed = count, true
		}
		if changed {
			c.Set("keys", stored)
			// Only the counts: a whole save would write every field of the copy read here (and
			// run its hooks), as location() explains. Rooms and the owner hear of it below.
			if _, err := app.DB().NewQuery("UPDATE characters SET keys = {:keys} WHERE id = {:id}").Bind(dbx.Params{"keys": c.GetString("keys"), "id": c.Id}).Execute(); err != nil {
				return nil, err
			}
			// The character as it is after the commit: a reading saved meanwhile is not taken back.
			afterCommit(app, func(root core.App) {
				if record, err := root.FindRecordById("characters", c.Id); err == nil {
					tellCharacter(root, viewOf[Character](record), true, true)
				}
			})
		}
		return map[string]any{"keys": stored, "serverNow": at}, nil
	})
}
