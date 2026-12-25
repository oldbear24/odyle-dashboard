package odyle

import (
	"maps"
	"math"
	"slices"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Entry counts. The Windows app reads from the own character's game traffic the counts the game shows on
// its character selection, and sends them (POST /api/odyle/keys): each a base and a bonus (tickets and
// keys from items). They come only from the game: nobody types or edits them, and no history, cap or
// forecast is kept.
//
// Some belong to the server: the game shows the same number on every character of the account there.
// Those are kept once, in server_counts (account, region and server), so an alt never shows the count
// from before the main spent a key. The others are the character's own, in characters.keys. A character
// is shown with both, as one `keys` (showCounts), so rooms and older dashboards read one field.

// countNames are the counts the backend stores, and whether each belongs to the server; the app may send
// others, which are ignored, so a newer app can send a count an older backend does not know yet.
var countNames = []struct {
	name   string
	server bool
	// weekly: the base is given anew at the weekly reset (weekStart), so what is left of it then is
	// lost. Only for counts whose reset is known; the warning before it is in playeralerts.go.
	weekly bool
}{
	{"nightmare", false, false}, // Nightmare: 14, two more a day
	{"ludra", false, true},      // Abyssal Forge: Ludra, rewards a week
	{"shugo", true, false},      // Shugo Festival keys
	{"invasion", true, false},   // Dimensional Invasion keys
	{"daily", true, true},       // Daily Dungeon: 14 a week
	{"ascension", true, true},   // Ascension Trial: 3 a week
}

// keyMax bounds each number of a count.
const keyMax = 1000

// wrongKeysApp is the Windows app whose key counts are not stored: 1.3.0 read them from counters that are
// not the keys (fixed in 1.3.1). The version is the one its reader session reported.
func wrongKeysApp(version string) bool { return version == "1.3.0" || version == "1.3.0.0" }

// keyCount is one stored count: base and bonus as the game showed them, and at, when the game
// first showed these numbers (a count sent again unchanged keeps its at, like lastReadingAt).
// ReadAt is when it first showed them again after the weekly reset that came since, so entries
// nobody used are told from entries nobody looked at.
type keyCount struct {
	Base   int64  `json:"base"`
	Bonus  int64  `json:"bonus"`
	At     string `json:"at"`
	ReadAt string `json:"readAt,omitempty"`
}

// lastRead is the latest moment the game is known to have shown the count, to the week.
func (k keyCount) lastRead() time.Time {
	at, _ := parseDate(k.At)
	if again, ok := parseDate(k.ReadAt); ok && again.After(at) {
		return again
	}
	return at
}

// same is whether both show the same numbers, whenever the game first showed them.
func (k keyCount) same(other keyCount) bool { return k.Base == other.Base && k.Bonus == other.Bonus }

// countsIn is the counts a record's field holds by name, empty without any.
func countsIn(r interface{ UnmarshalJSONField(string, any) error }, field string) map[string]keyCount {
	stored := map[string]keyCount{}
	// A stored null leaves the map nil.
	if r.UnmarshalJSONField(field, &stored) != nil || stored == nil {
		return map[string]keyCount{}
	}
	return stored
}

// keysOf is the counts stored with the character: its own, not its server's.
func keysOf(c *Character) map[string]keyCount { return countsIn(c, "keys") }

// serverCounts is the row of the account's counts on the character's server, nil without one.
func serverCounts(app core.App, c *Character) (*core.Record, error) {
	if c.Server() == "" || c.Region() == "" {
		return nil, nil
	}
	found, err := app.FindAllRecords("server_counts", dbx.HashExp{"user": c.User(), "region": c.Region(), "server": c.Server()})
	if err != nil || len(found) == 0 {
		return nil, err
	}
	return found[0], nil
}

// showCounts puts the counts of the character's server beside its own in `keys`, for a character about to
// be shown. Only for a copy or a record that is not saved again.
func showCounts(app core.App, c *Character) {
	row, err := serverCounts(app, c)
	if err != nil {
		warn(app, "Odyle could not read a server's entry counts", "character", c.Id, "error", err.Error())
	}
	if row == nil {
		return
	}
	keys := keysOf(c)
	maps.Copy(keys, countsIn(row, "counts"))
	c.Set("keys", keys)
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
	for _, kind := range countNames {
		raw, has := sent[kind.name]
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
		out[kind.name] = keyCount{Base: base, Bonus: bonus}
	}
	if !ok || len(out) == 0 {
		return nil, badRequest("Send at least one count the game showed.")
	}
	return out, nil
}

// gameKeys stores the key counts the game showed a character of the account (POST /api/odyle/keys,
// the Windows app's paired PC): the server's own once for all the account's characters there, the
// others with the character. A request replaces only the counts it sends; a count sent unchanged
// keeps the time it was first shown, and nothing is written when no count changed, but for the
// first time after a weekly reset (readAt), which is no news. Answers
// { keys, serverNow } with every count of the character and its server.
func gameKeys(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, _ *[]string) (any, error) {
		rules := readSettings(app)
		if rules.ReaderPaused {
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
		at, own := now(), keysOf(c)
		row, err := serverCounts(app, c)
		if err != nil {
			return nil, err
		}
		shared := map[string]keyCount{}
		if row != nil {
			shared = countsIn(row, "counts")
		}
		answer := func() map[string]any {
			keys := maps.Clone(own)
			maps.Copy(keys, shared)
			return map[string]any{"keys": keys, "serverNow": at}
		}
		// Windows 1.3.0 read the keys from the wrong counters (80000001 and 90000004 are other
		// counters): its counts are answered as taken, so it does not retry, and never stored.
		if wrongKeysApp(session.AppVersion()) {
			out := answer()
			out["ignored"] = true
			return out, nil
		}
		ownChanged, sharedChanged := false, false
		ownRead, sharedRead := false, false // the same numbers, for the first time this week
		week := weekStart(time.Now(), rules.DailyResetHour, rules.WeeklyResetDay)
		for _, kind := range countNames {
			count, sent := read[kind.name]
			if !sent {
				continue
			}
			// A character without a server (none is saved so) would keep its counts itself.
			stored, changed, again := own, &ownChanged, &ownRead
			if kind.server && c.Server() != "" && c.Region() != "" {
				stored, changed, again = shared, &sharedChanged, &sharedRead
			}
			if was, ok := stored[kind.name]; ok && was.same(count) {
				if kind.weekly && was.lastRead().Before(week) {
					was.ReadAt = at
					stored[kind.name], *again = was, true
				}
				continue
			}
			count.At = at
			stored[kind.name], *changed = count, true
		}
		if ownChanged || ownRead {
			c.Set("keys", own)
			// Only the counts: a whole save would write every field of the copy read here (and
			// run its hooks), as location() explains. Rooms and the owner hear of it below.
			if _, err := app.DB().NewQuery("UPDATE characters SET keys = {:keys} WHERE id = {:id}").Bind(dbx.Params{"keys": c.GetString("keys"), "id": c.Id}).Execute(); err != nil {
				return nil, err
			}
		}
		if sharedChanged || sharedRead {
			if row == nil {
				if row, err = newRecord(app, "server_counts"); err != nil {
					return nil, err
				}
				row.Set("user", user.Id)
				row.Set("region", c.Region())
				row.Set("server", c.Server())
			}
			row.Set("counts", shared)
			if err := app.Save(row); err != nil {
				return nil, err
			}
		}
		if ownChanged || sharedChanged {
			// The characters as they are after the commit: a reading saved meanwhile is not taken back.
			// A count of the server is news of every character there.
			afterCommit(app, func(root core.App) {
				where := dbx.HashExp{"id": c.Id}
				if sharedChanged {
					where = dbx.HashExp{"user": c.User(), "region": c.Region(), "server": c.Server()}
				}
				records, err := root.FindAllRecords("characters", where)
				if err != nil {
					warn(root, "Odyle could not tell of new entry counts", "character", c.Id, "error", err.Error())
				}
				for _, record := range records {
					tellCharacter(root, viewOf[Character](record), true, true)
				}
			})
		}
		return answer(), nil
	})
}

// watchServerCounts forgets the counts of a server the account has no character on any more.
func watchServerCounts(app core.App) {
	app.OnRecordAfterDeleteSuccess("characters").BindFunc(func(e *core.RecordEvent) error {
		if _, err := e.App.DB().NewQuery(`DELETE FROM server_counts WHERE user = {:user} AND NOT EXISTS
			(SELECT 1 FROM characters c WHERE c.user = server_counts.user AND c.region = server_counts.region AND c.server = server_counts.server)`).
			Bind(dbx.Params{"user": e.Record.GetString("user")}).Execute(); err != nil {
			warn(e.App, "Odyle could not forget a server's entry counts", "error", err.Error())
		}
		return e.Next()
	})
}
