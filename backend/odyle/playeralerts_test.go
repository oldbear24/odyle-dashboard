package odyle

import (
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// watchedPlayer is an account whose alerts a test follows: look runs the job's turn for it at a
// moment, on the account as the database has it (as after a restart), and answers what it was told.
type watchedPlayer struct {
	t    *testing.T
	app  core.App
	user *core.Record
	told []string
}

func watchPlayer(t *testing.T, app core.App, name string) *watchedPlayer {
	t.Helper()
	p := &watchedPlayer{t: t, app: app, user: newUser(t, app, name)}
	afford, short, entry := pushAffordAlert, pushShortAlert, pushEntryAlert
	t.Cleanup(func() { pushAffordAlert, pushShortAlert, pushEntryAlert = afford, short, entry })
	pushAffordAlert = func(_ core.App, user *core.Record, _ notificationSettings, a affordAlert) {
		p.hear(user, asJSON(t, a))
	}
	pushShortAlert = func(_ core.App, user *core.Record, _ notificationSettings, a shortAlert) { p.hear(user, asJSON(t, a)) }
	pushEntryAlert = func(_ core.App, user *core.Record, _ notificationSettings, a entryAlert) { p.hear(user, asJSON(t, a)) }
	return p
}

func (p *watchedPlayer) hear(user *core.Record, alert string) {
	if user.Id != p.user.Id {
		p.t.Errorf("told %s: %s", user.GetString("displayName"), alert)
	}
	p.told = append(p.told, alert)
}

func (p *watchedPlayer) settings(change func(*notificationSettings)) {
	p.t.Helper()
	p.set(func(user *core.Record) {
		n := notificationsOf(user)
		change(&n)
		user.Set("notifications", n)
	})
}

func (p *watchedPlayer) set(change func(*core.Record)) {
	p.t.Helper()
	user, err := p.app.FindRecordById("users", p.user.Id)
	if err != nil {
		p.t.Fatal(err)
	}
	change(user)
	if err := p.app.Save(user); err != nil {
		p.t.Fatal(err)
	}
}

func (p *watchedPlayer) look(at string) []string {
	p.t.Helper()
	user, err := p.app.FindRecordById("users", p.user.Id)
	if err != nil {
		p.t.Fatal(err)
	}
	p.told = nil
	out := result{}
	if err := alertPlayer(p.app, user, loadSettings(p.app), mustTime(p.t, at), &out); err != nil || out.Done != len(p.told) || out.Failed != 0 {
		p.t.Fatalf("%v %+v, told %v", err, out, p.told)
	}
	return p.told
}

// silent and heard check a look: heard wants one alert with every part.
func (p *watchedPlayer) silent(at, why string) {
	p.t.Helper()
	if told := p.look(at); len(told) != 0 {
		p.t.Fatalf("%s: told %v", why, told)
	}
}

func (p *watchedPlayer) heard(at, why string, parts ...string) {
	p.t.Helper()
	told := p.look(at)
	if len(told) != 1 {
		p.t.Fatalf("%s: told %d times: %v", why, len(told), told)
	}
	for _, part := range parts {
		if !strings.Contains(told[0], part) {
			p.t.Fatalf("%s: %s lacks %s", why, told[0], part)
		}
	}
}

func (p *watchedPlayer) character(name string, base, bonus int64, at string) string {
	p.t.Helper()
	id := saved(p.t, p.app, "characters", map[string]any{"user": p.user.Id, "characterName": name, "server": "Siel", "region": "GLOBAL_EU", "confirmed": true, "valid": true, "source": "packet"}).Id
	p.read(id, base, bonus, at)
	return id
}

// read is a reading of a character: its two numbers, at a moment.
func (p *watchedPlayer) read(id string, base, bonus int64, at string) {
	p.t.Helper()
	c, err := findAs[Character](p.app, "characters", id)
	if err != nil {
		p.t.Fatal(err)
	}
	c.Set("parts", map[string]any{"base": base, "bonus": bonus})
	c.Set("value", base+bonus)
	c.Set("lastReadingAt", stamp(mustTime(p.t, at)))
	if err := p.app.Save(c); err != nil {
		p.t.Fatal(err)
	}
}

func dungeonsListed(t *testing.T, app core.App) {
	t.Helper()
	if _, err := writeSettings(app, body{"catalog": []any{
		map[string]any{"name": "Fire Temple", "cost": 40.0, "partySize": 4.0},
		map[string]any{"name": "Abyssal Forge: Ludra", "cost": 80.0},
		map[string]any{"name": "Grand Raid", "cost": 600.0},
	}}); err != nil {
		t.Fatal(err)
	}
}

func quietNow(from, to string) quietHours { return quietHours{From: from, To: to, TimeZone: "UTC"} }

// Ticks come at 1, 4, 7, 10, … UTC.
func TestACharacterThatGetsEnoughForADungeonIsToldOnce(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Afforder")
	id := p.character("Lumina", 100, 0, "2026-12-01T08:00:00Z")
	p.silent("2026-12-01T08:02:00Z", "nothing chosen")
	p.settings(func(n *notificationSettings) { n.Affordable = []affordPair{{id, "Fire Temple"}} })
	p.silent("2026-12-01T08:02:00Z", "enough when it was chosen is no crossing")
	p.read(id, 20, 0, "2026-12-01T08:10:00Z")
	p.silent("2026-12-01T08:12:00Z", "spent")
	p.silent("2026-12-01T10:02:00Z", "one tick: 35")
	p.heard("2026-12-01T13:02:00Z", "two ticks, by the clock", `"characterName":"Lumina"`, `"value":50`, `"estimate":true`, `"dungeons":[{"name":"Fire Temple","cost":40}]`)
	p.silent("2026-12-01T13:07:00Z", "told once")
	p.read(id, 50, 0, "2026-12-01T14:00:00Z")
	p.silent("2026-12-01T14:02:00Z", "a reading of the same")
	p.read(id, 50, 60, "2026-12-01T14:05:00Z")
	p.silent("2026-12-01T14:07:00Z", "more is no crossing")
	// Below the cost again it is armed again; live, the value is what the game shows.
	p.read(id, 5, 0, "2026-12-01T14:10:00Z")
	p.silent("2026-12-01T14:12:00Z", "spent again")
	p.read(id, 5, 60, "2026-12-01T14:20:00Z")
	c, _ := app.FindRecordById("characters", id)
	c.Set("lastSeenAt", stamp(mustTime(t, "2026-12-01T14:21:55Z")))
	if err := app.Save(c); err != nil {
		t.Fatal(err)
	}
	p.heard("2026-12-01T14:22:00Z", "an item gave enough", `"value":65`, `"estimate":false`)
	// Several dungeons crossed at once are one alert; turned off and on again a pair starts over.
	p.settings(func(n *notificationSettings) {
		n.Affordable = []affordPair{{id, "Fire Temple"}, {id, "Abyssal Forge: Ludra"}}
	})
	p.read(id, 10, 0, "2026-12-01T14:30:00Z")
	p.silent("2026-12-01T14:32:00Z", "below both")
	p.read(id, 90, 0, "2026-12-01T14:40:00Z")
	p.heard("2026-12-01T14:42:00Z", "both", `"dungeons":[{"name":"Fire Temple","cost":40},{"name":"Abyssal Forge: Ludra","cost":80}]`)
}

func TestACrossingInQuietHoursIsToldAfterThemIfStillTrue(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Sleeper")
	id := p.character("Lumina", 0, 0, "2026-12-01T20:00:00Z")
	p.settings(func(n *notificationSettings) {
		n.Affordable, n.Quiet = []affordPair{{id, "Fire Temple"}}, quietNow("22:00", "07:30")
	})
	p.silent("2026-12-01T20:02:00Z", "below")
	p.read(id, 0, 50, "2026-12-01T23:00:00Z")
	p.silent("2026-12-01T23:02:00Z", "quiet")
	p.heard("2026-12-02T07:32:00Z", "after them", `"dungeons":[{"name":"Fire Temple"`)
	// Spent before the quiet hours end: nothing is true any more. Spent and gained in them: a crossing.
	p.read(id, 0, 0, "2026-12-02T08:00:00Z")
	p.silent("2026-12-02T08:02:00Z", "below")
	p.read(id, 0, 50, "2026-12-02T22:30:00Z")
	p.silent("2026-12-02T22:32:00Z", "quiet again")
	p.read(id, 0, 0, "2026-12-03T06:40:00Z")
	p.silent("2026-12-03T07:32:00Z", "no longer true")
	p.read(id, 0, 50, "2026-12-03T09:00:00Z")
	p.heard("2026-12-03T09:02:00Z", "by day")
	p.read(id, 0, 0, "2026-12-03T22:10:00Z")
	p.silent("2026-12-03T22:12:00Z", "spent in quiet hours arms it")
	p.read(id, 0, 50, "2026-12-03T22:40:00Z")
	p.silent("2026-12-03T22:42:00Z", "quiet")
	p.heard("2026-12-04T07:32:00Z", "after them")
}

// Nothing is said, and nothing told is forgotten, without what a forecast needs.
func TestNothingIsGuessedWithoutTheClockAReadingOrACap(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Unknown")
	id := p.character("Lumina", 20, 0, "2026-12-01T08:00:00Z")
	p.settings(func(n *notificationSettings) {
		on := true
		n.Affordable, n.Kinds.Short = []affordPair{{id, "Fire Temple"}}, &on
	})
	plannedRun := planRun(p, "Fire Temple", "2026-12-01T09:00:00Z", id)
	p.set(func(user *core.Record) {
		user.Set("alertsTold", map[string]string{affordPair{id, "Fire Temple"}.key(): "below"})
	})
	pause := func(paused bool) {
		t.Helper()
		if _, err := writeSettings(app, body{"clock": map[string]any{"tickHours": []any{1.0, 4.0, 7.0, 10.0, 13.0, 16.0, 19.0, 22.0}, "tick": 15.0, "caps": []any{560.0, 840.0}, "paused": paused}}); err != nil {
			t.Fatal(err)
		}
	}
	character := func(values map[string]any) {
		t.Helper()
		c, err := app.FindRecordById("characters", id)
		if err != nil {
			t.Fatal(err)
		}
		c.Load(values)
		if err := app.Save(c); err != nil {
			t.Fatal(err)
		}
	}
	pause(true)
	p.silent("2026-12-01T08:32:00Z", "short, but the clock is hidden")
	p.silent("2026-12-01T16:02:00Z", "enough, but the clock is hidden")
	pause(false)
	character(map[string]any{"answeredCap": 0})
	p.silent("2026-12-01T08:32:00Z", "short, but the cap is open")
	character(map[string]any{"answeredCap": 560, "parts": nil})
	p.silent("2026-12-01T08:32:00Z", "short, but the reading had no two numbers")
	character(map[string]any{"parts": map[string]any{"base": 20, "bonus": 0}, "lastReadingAt": "2026-10-20 08:00:00.000Z"})
	p.silent("2026-12-01T08:32:00Z", "not read for 30 days")
	character(map[string]any{"lastReadingAt": "2026-12-01 08:00:00.000Z"})
	p.heard("2026-12-01T08:32:00Z", "all known", `"runId":"`+plannedRun+`"`)
	p.heard("2026-12-01T13:02:00Z", "still armed", `"dungeons":[{"name":"Fire Temple"`)
}

// planRun saves a run the player goes to in a room of its own, with the character picked ("" none).
func planRun(p *watchedPlayer, dungeon, startsAt, pick string, others ...string) string {
	p.t.Helper()
	member, err := p.app.FindFirstRecordByData("room_members", "user", p.user.Id)
	if err != nil {
		owner := newUser(p.t, p.app, "leader-"+p.user.Id)
		room := saved(p.t, p.app, "party_rooms", map[string]any{"owner": owner.Id, "name": "Raid", "cost": 40})
		saved(p.t, p.app, "room_members", map[string]any{"room": room.Id, "user": owner.Id, "role": "owner"})
		member = saved(p.t, p.app, "room_members", map[string]any{"room": room.Id, "user": p.user.Id, "role": "reporter"})
	}
	owned, err := charactersWhere(p.app, "user = {:user}", dbx.Params{"user": p.user.Id})
	if err != nil {
		p.t.Fatal(err)
	}
	m := viewOf[Member](member)
	if err := loadShares(p.app, []*Member{m}); err != nil {
		p.t.Fatal(err)
	}
	for _, c := range owned {
		if !m.Shares(p.app, c.Id) {
			share(p.t, p.app, member, c.Id)
		}
	}
	run := map[string]any{"room": member.GetString("room"), "dungeon": dungeon, "startsAt": startsAt, "plannedBy": member.Id, "attendees": append(slices.Clone(others), member.Id)}
	if pick != "" {
		run["picks"] = map[string]string{member.Id: pick}
	}
	return saved(p.t, p.app, "room_runs", run).Id
}

func (p *watchedPlayer) run(id string, change func(run *core.Record, me string)) {
	p.t.Helper()
	run, err := p.app.FindRecordById("room_runs", id)
	if err != nil {
		p.t.Fatal(err)
	}
	member, err := p.app.FindFirstRecordByData("room_members", "user", p.user.Id)
	if err != nil {
		p.t.Fatal(err)
	}
	change(run, member.Id)
	if err := p.app.Save(run); err != nil {
		p.t.Fatal(err)
	}
}

func shortOn(n *notificationSettings) { on := true; n.Kinds.Short = &on }

func TestARunThePickedCharacterIsShortForIsToldOncePerSituation(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Planner")
	main, alt := p.character("Lumina", 5, 0, "2026-12-01T08:00:00Z"), p.character("Kaelen", 0, 0, "2026-12-01T08:00:00Z")
	run := planRun(p, "Fire Temple", "2026-12-01T10:00:00Z", main)
	p.silent("2026-12-01T08:02:00Z", "off until turned on")
	p.settings(shortOn)
	// 5 now and the tick at the start itself: 20 of 40.
	p.heard("2026-12-01T08:02:00Z", "short", `"runId":"`+run+`"`, `"room":"Raid"`, `"dungeon":"Fire Temple"`, `"startsAt":"2026-12-01 10:00:00.000Z"`, `"characterName":"Lumina"`, `"cost":40,"expected":20,"missing":20}`)
	p.silent("2026-12-01T08:07:00Z", "told once")
	p.read(main, 10, 0, "2026-12-01T08:10:00Z")
	p.silent("2026-12-01T08:12:00Z", "another reading, still short")
	// Moved: a new start is a new situation. Far enough ahead there is no shortfall, and one that
	// comes back is told again.
	p.run(run, func(r *core.Record, _ string) { r.Set("startsAt", "2026-12-01T10:30:00Z") })
	p.heard("2026-12-01T08:17:00Z", "moved", `"startsAt":"2026-12-01 10:30:00.000Z"`, `"missing":15`)
	p.run(run, func(r *core.Record, _ string) { r.Set("startsAt", "2026-12-01T19:00:00Z") })
	p.silent("2026-12-01T08:22:00Z", "enough by then")
	p.run(run, func(r *core.Record, _ string) { r.Set("startsAt", "2026-12-01T10:30:00Z") })
	p.heard("2026-12-01T08:27:00Z", "short again")
	p.read(main, 10, 90, "2026-12-01T08:30:00Z")
	p.silent("2026-12-01T08:32:00Z", "an item covered it")
	p.read(main, 10, 0, "2026-12-01T08:35:00Z")
	p.heard("2026-12-01T08:37:00Z", "the shortfall came back")
	// Another character picked: told of that one; the same one again is another pick too.
	p.run(run, func(r *core.Record, me string) { r.Set("picks", map[string]string{me: alt}) })
	p.heard("2026-12-01T08:42:00Z", "the alt", `"characterName":"Kaelen"`, `"missing":25`)
	p.read(alt, 200, 0, "2026-12-01T08:45:00Z")
	p.silent("2026-12-01T08:47:00Z", "the alt has enough")
	// Started or over, nothing is said.
	p.read(alt, 0, 0, "2026-12-01T10:20:00Z")
	p.silent("2026-12-01T10:32:00Z", "it started")
}

func TestRunsWaitedForAreLeftAlone(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Waiter")
	id := p.character("Lumina", 0, 0, "2026-12-01T08:00:00Z")
	p.settings(shortOn)
	run := planRun(p, "Fire Temple", "2026-12-01T10:00:00Z", id)
	// Four places, all taken by others: the player waits.
	member, _ := app.FindRecordById("room_members", mustRun(t, app, run).Attendees()[0])
	seats := []string{}
	for _, name := range []string{"First", "Second", "Third", "Fourth"} {
		seats = append(seats, saved(t, app, "room_members", map[string]any{"room": member.GetString("room"), "user": newUser(t, app, name).Id, "role": "reporter"}).Id)
	}
	p.run(run, func(r *core.Record, me string) { r.Set("attendees", append(slices.Clone(seats), me)) })
	p.silent("2026-12-01T08:07:00Z", "waiting for a place")
	p.run(run, func(r *core.Record, me string) { r.Set("attendees", append(slices.Clone(seats[1:]), me)) })
	p.heard("2026-12-01T08:12:00Z", "a place came free", `"missing":25`)
	// Out of the party and back in the same place: the same situation.
	p.run(run, func(r *core.Record, me string) { r.Set("attendees", append(slices.Clone(seats), me)) })
	p.silent("2026-12-01T08:17:00Z", "waiting again")
	p.run(run, func(r *core.Record, me string) { r.Set("attendees", append(slices.Clone(seats[1:]), me)) })
	p.silent("2026-12-01T08:22:00Z", "nothing new")
}

// moved gives the run a new start, which would tell of a shortfall again.
func (p *watchedPlayer) moved(run, startsAt string) {
	p.t.Helper()
	p.run(run, func(r *core.Record, _ string) { r.Set("startsAt", startsAt) })
}

// hidden stops sharing a character in the player's room.
func (p *watchedPlayer) hidden(character string) {
	p.t.Helper()
	if _, err := p.app.DB().NewQuery("DELETE FROM room_shares WHERE character = {:id}").Bind(dbx.Params{"id": character}).Execute(); err != nil {
		p.t.Fatal(err)
	}
}

// A player with one character in the room is asked for no pick, and none is needed: it is that one.
func TestTheOnlySharedCharacterNeedsNoPick(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Single")
	id := p.character("Lumina", 0, 0, "2026-12-01T08:00:00Z")
	p.settings(shortOn)
	run := planRun(p, "Fire Temple", "2026-12-01T10:00:00Z", "")
	p.heard("2026-12-01T08:02:00Z", "one shared", `"characterName":"Lumina"`, `"missing":25`)
	// Picking it changes nothing.
	p.run(run, func(r *core.Record, me string) { r.Set("picks", map[string]string{me: id}) })
	p.silent("2026-12-01T08:07:00Z", "the same character")
}

func TestSeveralSharedCharactersWithoutAPickSayNothing(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Several")
	p.character("Lumina", 0, 0, "2026-12-01T08:00:00Z")
	p.settings(shortOn)
	run := planRun(p, "Fire Temple", "2026-12-01T10:00:00Z", "")
	p.heard("2026-12-01T08:02:00Z", "one shared")
	alt := p.character("Kaelen", 0, 0, "2026-12-01T08:00:00Z")
	member, err := app.FindFirstRecordByData("room_members", "user", p.user.Id)
	if err != nil {
		t.Fatal(err)
	}
	share(t, app, member, alt)
	p.moved(run, "2026-12-01T10:15:00Z")
	p.silent("2026-12-01T08:07:00Z", "two shared, none picked")
	p.run(run, func(r *core.Record, me string) { r.Set("picks", map[string]string{me: alt}) })
	p.heard("2026-12-01T08:12:00Z", "picked", `"characterName":"Kaelen"`)
}

func TestACharacterHiddenFromTheRoomIsNotCounted(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Hidden")
	id := p.character("Lumina", 0, 0, "2026-12-01T08:00:00Z")
	p.settings(shortOn)
	run := planRun(p, "Fire Temple", "2026-12-01T10:00:00Z", "")
	p.hidden(id)
	p.silent("2026-12-01T08:02:00Z", "none shared")
	// Not even as a pick from before it was hidden.
	p.run(run, func(r *core.Record, me string) { r.Set("picks", map[string]string{me: id}) })
	p.silent("2026-12-01T08:07:00Z", "picked once, hidden now")
}

func mustRun(t *testing.T, app core.App, id string) *Run {
	t.Helper()
	r, err := findAs[Run](app, "room_runs", id)
	if err != nil {
		t.Fatal(err)
	}
	return r
}

func TestAShortfallInQuietHoursIsToldAfterThem(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Night")
	id := p.character("Lumina", 0, 0, "2026-12-01T22:00:00Z")
	planRun(p, "Abyssal Forge: Ludra", "2026-12-02T10:00:00Z", id)
	p.settings(func(n *notificationSettings) { shortOn(n); n.Quiet = quietNow("21:00", "07:00") })
	p.silent("2026-12-01T22:02:00Z", "quiet")
	p.heard("2026-12-02T07:02:00Z", "after them", `"expected":60,"missing":20`)
	p.silent("2026-12-02T07:07:00Z", "once")
}

// Runs before it take their cubes, as in the planner, unless their cube is already taken.
func TestEarlierRunsCountAgainstALaterOne(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Busy")
	id := p.character("Lumina", 40, 5, "2026-12-01T08:00:00Z")
	p.settings(shortOn)
	planRun(p, "Fire Temple", "2026-12-01T08:30:00Z", id)
	later := planRun(p, "Fire Temple", "2026-12-01T09:30:00Z", id)
	p.heard("2026-12-01T08:02:00Z", "the later one", `"runId":"`+later+`"`, `"expected":5,"missing":35`)
	// The first cube is spent: only the later run needs one now.
	if _, err := app.DB().NewQuery("INSERT INTO character_readings (id, character, value, delta, kind, created) VALUES ('spendspend00001', {:id}, 60, -40, 'spend', '2026-12-01 08:31:00.000Z')").Bind(dbx.Params{"id": id}).Execute(); err != nil {
		t.Fatal(err)
	}
	p.read(id, 0, 60, "2026-12-01T08:31:00Z")
	p.silent("2026-12-01T08:32:00Z", "covered")
	p.read(id, 0, 30, "2026-12-01T08:40:00Z")
	p.heard("2026-12-01T08:42:00Z", "short of one cube", `"expected":30,"missing":10`)
}

// A cube takes natural Odyle first, which regenerates again under the cap; items' would be gone.
func TestARunTakesNaturalOdyleFirst(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Natural")
	id := p.character("Lumina", 560, 40, "2026-12-01T08:00:00Z")
	p.settings(shortOn)
	planRun(p, "Fire Temple", "2026-12-01T08:30:00Z", id)
	later := planRun(p, "Grand Raid", "2026-12-01T16:30:00Z", id)
	p.silent("2026-12-01T08:02:00Z", "520 and three ticks are full again, with 40 from items")
	p.moved(later, "2026-12-01T15:30:00Z")
	p.heard("2026-12-01T08:07:00Z", "two ticks only", `"expected":590,"missing":10`)
}

// The cap falls with the membership: 600 fit under 840, not under 560.
func TestTheForecastCountsWithTheCapAfterTheMembership(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Member")
	id := p.character("Lumina", 500, 0, "2026-12-01T08:00:00Z")
	character, _ := app.FindRecordById("characters", id)
	character.Set("answeredCap", 840)
	if err := app.Save(character); err != nil {
		t.Fatal(err)
	}
	p.set(func(user *core.Record) {
		user.Set("membership", "yes")
		user.Set("membershipUntil", "2026-12-20T08:00:00Z")
	})
	p.settings(shortOn)
	planRun(p, "Grand Raid", "2026-12-04T08:00:00Z", id)
	p.silent("2026-12-01T08:02:00Z", "24 ticks under 840")
	// Ends after three ticks: 545, then 560 is the most.
	p.set(func(user *core.Record) { user.Set("membershipUntil", "2026-12-01T17:00:00Z") })
	p.heard("2026-12-01T08:07:00Z", "the smaller cap", `"expected":560,"missing":40`, `"membershipUntil":"2026-12-01T17:00:00.000Z","cap":560`)
	p.silent("2026-12-01T08:12:00Z", "once")
}

func TestUnusedWeeklyEntriesAreWarnedOfOnceBeforeTheReset(t *testing.T) {
	app := newTestApp(t)
	p := watchPlayer(t, app, "Weekly")
	on := true
	// Wednesday 2 Dec 2026 07:00 UTC was a reset, 9 Dec is the next.
	week, before := "2026-12-03T18:00:00.000Z", "2026-12-01T18:00:00.000Z"
	keys := func(id string, counts map[string]keyCount) {
		t.Helper()
		c, err := app.FindRecordById("characters", id)
		if err != nil {
			t.Fatal(err)
		}
		c.Set("keys", counts)
		if err := app.Save(c); err != nil {
			t.Fatal(err)
		}
	}
	main, alt := p.character("Lumina", 0, 0, "2026-12-03T18:00:00Z"), p.character("Kaelen", 0, 0, "2026-12-03T18:00:00Z")
	keys(main, map[string]keyCount{"ludra": {Base: 1, At: week}, "nightmare": {Base: 14, At: week}})
	// Read before the last reset, a count says nothing; only tickets left is none left.
	keys(alt, map[string]keyCount{"ludra": {Base: 1, At: before}})
	row := saved(t, app, "server_counts", map[string]any{"user": p.user.Id, "region": "GLOBAL_EU", "server": "Siel", "counts": map[string]keyCount{
		"daily": {Base: 6, Bonus: 20, At: week}, "ascension": {Base: 0, Bonus: 25, At: week}, "shugo": {Base: 3, At: week}, "invasion": {Base: 4, At: week}}})
	p.silent("2026-12-08T12:02:00Z", "off until turned on")
	p.settings(func(n *notificationSettings) { n.Kinds.Entries = &on; n.Quiet = quietNow("06:00", "12:00") })
	p.silent("2026-12-08T07:32:00Z", "quiet")
	p.heard("2026-12-08T12:02:00Z", "a day ahead", `{"server":"Siel","region":"GLOBAL_EU","resetAt":"2026-12-09T07:00:00.000Z","entries":[{"name":"daily","left":6},{"name":"ludra","left":1,"characterId":"`+main+`","characterName":"Lumina"}]}`)
	p.silent("2026-12-08T12:07:00Z", "once")
	// One alert a server for a reset: neither fewer left nor an alt that logs in brings another.
	row.Set("counts", map[string]keyCount{"daily": {Base: 4, At: "2026-12-08T13:00:00.000Z"}})
	if err := app.Save(row); err != nil {
		t.Fatal(err)
	}
	p.silent("2026-12-08T13:02:00Z", "some used")
	keys(alt, map[string]keyCount{"ludra": {Base: 1, At: before, ReadAt: "2026-12-08T14:00:00.000Z"}})
	p.silent("2026-12-08T14:02:00Z", "an alt logged in")
	// Another server, of which nothing was known, is told of when its first count is read.
	elsewhere := saved(t, app, "characters", map[string]any{"user": p.user.Id, "characterName": "Nyx", "server": "Gauss", "region": "GLOBAL_EU", "confirmed": true}).Id
	p.silent("2026-12-08T14:07:00Z", "no count of it")
	keys(elsewhere, map[string]keyCount{"ludra": {Base: 1, At: "2026-12-08T14:10:00.000Z"}})
	p.heard("2026-12-08T14:12:00Z", "the other server", `{"server":"Gauss"`, `"entries":[{"name":"ludra","left":1,"characterId":"`+elsewhere+`"`)
	// After the reset the same counts were read before it; read again, next week's warning is due.
	p.silent("2026-12-15T12:02:00Z", "nothing read this week")
	row.Set("counts", map[string]keyCount{"daily": {Base: 14, At: "2026-12-10T13:00:00.000Z"}})
	if err := app.Save(row); err != nil {
		t.Fatal(err)
	}
	p.heard("2026-12-15T12:07:00Z", "the next week", `"resetAt":"2026-12-16T07:00:00.000Z","entries":[{"name":"daily","left":14}]`)
	// Entries do not need the Odyle clock.
	if _, err := writeSettings(app, body{"clock": map[string]any{"tickHours": []any{1.0}, "tick": 15.0, "caps": []any{560.0}, "paused": true}}); err != nil {
		t.Fatal(err)
	}
	p.set(func(user *core.Record) { user.Set("alertsTold", nil) })
	p.heard("2026-12-15T12:12:00Z", "with the clock hidden")
}

// unusedDaily is a player warned of unused entries, with some left on Siel all week.
func unusedDaily(t *testing.T, app core.App, name string, hours int64, quiet quietHours) *watchedPlayer {
	t.Helper()
	p := watchPlayer(t, app, name)
	saved(t, app, "server_counts", map[string]any{"user": p.user.Id, "region": "GLOBAL_EU", "server": "Siel", "counts": map[string]keyCount{"daily": {Base: 6, At: "2026-12-03T18:00:00.000Z"}}})
	on := true
	p.settings(func(n *notificationSettings) { n.Kinds.Entries, n.EntryHours, n.Quiet = &on, &hours, quiet })
	return p
}

// The warning comes the chosen hours before the reset, not earlier.
func TestTheEntriesWarningComesTheChosenHoursAhead(t *testing.T) {
	app := newTestApp(t)
	day := unusedDaily(t, app, "Day", 24, quietHours{})
	day.silent("2026-12-08T06:57:00Z", "more than 24 hours ahead")
	day.heard("2026-12-08T07:02:00Z", "24 hours ahead")
	three := unusedDaily(t, app, "Three", 3, quietHours{})
	three.silent("2026-12-08T07:02:00Z", "a day ahead of three hours")
	three.silent("2026-12-09T03:57:00Z", "more than three hours ahead")
	three.heard("2026-12-09T04:02:00Z", "three hours ahead")
}

// Every look of the week before the default reset, Wednesday 9 Dec 2026 07:00 UTC (08:00 in Prague,
// 02:00 in New York): told once, before the quiet hours when they last until the reset.
func TestQuietHoursUntilTheResetDoNotSwallowTheEntriesWarning(t *testing.T) {
	app := newTestApp(t)
	for i, c := range []struct {
		zone, from, to string
		hours          int64
		want           string
	}{
		{"Europe/Prague", "22:00", "08:00", 3, "2026-12-08T20:32:00Z"},
		{"America/New_York", "22:00", "08:00", 3, "2026-12-09T02:32:00Z"},
		// The window opens by day: as before.
		{"Europe/Prague", "22:00", "08:00", 24, "2026-12-08T07:02:00Z"},
		{"America/New_York", "22:00", "08:00", 24, "2026-12-08T13:02:00Z"},
		// Quiet hours over a part of the window: at its start, or after them.
		{"Europe/Prague", "06:00", "09:00", 3, "2026-12-09T04:02:00Z"},
		{"Europe/Prague", "22:00", "07:00", 3, "2026-12-09T06:02:00Z"},
		{"America/New_York", "20:00", "01:30", 3, "2026-12-09T06:32:00Z"},
	} {
		p, told := unusedDaily(t, app, "Quiet"+string(rune('A'+i)), c.hours, quietHours{From: c.from, To: c.to, TimeZone: c.zone}), []string{}
		for at := mustTime(t, "2026-12-07T00:02:00Z"); at.Before(mustTime(t, "2026-12-10T00:00:00Z")); at = at.Add(playerAlertsEvery) {
			if len(p.look(at.Format(time.RFC3339))) > 0 {
				told = append(told, at.Format(time.RFC3339))
			}
		}
		if !slices.Equal(told, []string{c.want}) {
			t.Errorf("%s quiet %s to %s, %d h ahead: told at %v, want %s", c.zone, c.from, c.to, c.hours, told, c.want)
		}
	}
}

// A server that was down for most of the half hour before those quiet hours still tells, and once.
func TestARestartBeforeQuietHoursDoesNotCostTheEntriesWarning(t *testing.T) {
	app := newTestApp(t)
	p := unusedDaily(t, app, "Restart", 3, quietHours{From: "22:00", To: "08:00", TimeZone: "Europe/Prague"})
	p.silent("2026-12-08T20:27:00Z", "too early")
	p.heard("2026-12-08T20:47:00Z", "the first look after the restart")
	p.silent("2026-12-08T20:52:00Z", "once")
	p.silent("2026-12-08T20:57:00Z", "once")
	p.silent("2026-12-09T04:02:00Z", "quiet")
}

// Starting the alts during the window brings no alert each.
func TestAltsLoggingInBringNoWarningEach(t *testing.T) {
	app := newTestApp(t)
	p, told := unusedDaily(t, app, "Alts", 24, quietHours{}), 0
	for i := range 8 {
		at := mustTime(t, "2026-12-08T18:00:00Z").Add(time.Duration(i) * 10 * time.Minute)
		id := p.character("Alt"+string(rune('a'+i)), 0, 0, iso(at))
		c, err := app.FindRecordById("characters", id)
		if err != nil {
			t.Fatal(err)
		}
		c.Set("keys", map[string]keyCount{"ludra": {Base: 1, At: iso(at)}})
		if err := app.Save(c); err != nil {
			t.Fatal(err)
		}
		told += len(p.look(iso(at.Add(2 * time.Minute))))
	}
	if told != 1 {
		t.Fatalf("told %d times", told)
	}
}

// A count nobody used keeps its numbers over the reset: that the game showed them again is kept once a
// week, without news, so it can be warned of.
func TestAnUnchangedWeeklyCountIsKnownToBeReadThisWeek(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Unspent")
	auth, session := pairedReader(t, app, player)
	id := saved(t, app, "characters", map[string]any{"user": player.Id, "characterName": "Main", "server": "Siel", "region": "GLOBAL_EU", "value": 75, "confirmed": true}).Id
	send := func() {
		t.Helper()
		ask(t, app, http.MethodPost, "/api/odyle/keys", auth, `{"sessionId":"`+session.Id+`","characterId":"`+id+`","adapter":"global-reference-v2","keys":{"daily":{"base":14},"ludra":{"base":1},"nightmare":{"base":14}}}`, 200)
	}
	counts := func() (own, server map[string]keyCount) {
		t.Helper()
		c, err := findAs[Character](app, "characters", id)
		if err != nil {
			t.Fatal(err)
		}
		row, err := serverCounts(app, c)
		if err != nil || row == nil {
			t.Fatal(err)
		}
		return keysOf(c), countsIn(row, "counts")
	}
	send()
	send()
	own, server := counts()
	if own["ludra"].ReadAt != "" || server["daily"].ReadAt != "" {
		t.Fatalf("read again in the same week: %v %v", own, server)
	}
	old := iso(time.Now().AddDate(0, 0, -8))
	for name, sql := range map[string]string{"own": "UPDATE characters SET keys = {:keys}", "server": "UPDATE server_counts SET counts = {:keys}"} {
		raw := `{"ludra":{"base":1,"bonus":0,"at":"` + old + `"},"nightmare":{"base":14,"bonus":0,"at":"` + old + `"}}`
		if name == "server" {
			raw = `{"daily":{"base":14,"bonus":0,"at":"` + old + `"}}`
		}
		if _, err := app.DB().NewQuery(sql).Bind(dbx.Params{"keys": raw}).Execute(); err != nil {
			t.Fatal(err)
		}
	}
	deliver(app)
	heard := listen(t, app, player, userTopic+player.Id)
	send()
	deliver(app)
	heard.quiet()
	own, server = counts()
	for name, count := range map[string]keyCount{"ludra": own["ludra"], "daily": server["daily"]} {
		if count.At != old || time.Since(count.lastRead()) > time.Minute {
			t.Fatalf("%s: %+v", name, count)
		}
	}
	if own["nightmare"].ReadAt != "" {
		t.Fatalf("nightmare has no weekly reset: %+v", own["nightmare"])
	}
}

// The job itself: only accounts that turned something on, on their own topic, never twice.
func TestThePlayerAlertsJobTellsTheOwnerAlone(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Owner")
	other := newUser(t, app, "Other")
	id := p.character("Lumina", 0, 0, iso(time.Now()))
	saved(t, app, "characters", map[string]any{"user": other.Id, "characterName": "Theirs", "server": "Siel", "region": "GLOBAL_EU", "confirmed": true, "parts": map[string]any{"base": 100, "bonus": 0}, "lastReadingAt": stamp(time.Now())})
	p.settings(func(n *notificationSettings) { n.Affordable = []affordPair{{id, "Fire Temple"}} })
	job := func(want int) {
		t.Helper()
		if out, err := playerAlerts(app); err != nil || out.Done != want || out.Failed != 0 {
			t.Fatalf("%v %+v, want %d", err, out, want)
		}
	}
	job(0)
	p.read(id, 0, 45, iso(time.Now()))
	deliver(app)
	mine, theirs := listen(t, app, p.user, userTopic+p.user.Id), listen(t, app, other, userTopic+other.Id)
	job(1)
	deliver(app)
	_, news, ok := mine.next()
	if !ok || !strings.HasPrefix(asJSON(t, news["affordAlerts"]), `[{"characterId":"`+id+`"`) {
		t.Fatalf("heard %v", news)
	}
	theirs.quiet()
	job(0)
	deliver(app)
	mine.quiet()
}

// Settings of a client that knows none of the new fields keep them; characters of others and dungeons
// off the list are left out; the export has them with what was told.
func TestAnOlderClientsSaveKeepsTheChosenAlerts(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Upgrader")
	id := p.character("Lumina", 0, 0, "2026-12-01T08:00:00Z")
	theirs := saved(t, app, "characters", map[string]any{"user": newUser(t, app, "Stranger").Id, "characterName": "Theirs", "server": "Siel", "region": "GLOBAL_EU"}).Id
	token, err := p.user.NewAuthToken()
	if err != nil {
		t.Fatal(err)
	}
	auth := map[string]string{"Authorization": token}
	save := func(extra string, status int) string {
		t.Helper()
		return asJSON(t, ask(t, app, http.MethodPost, "/api/odyle/notifications", auth, `{"channels":{"tray":true,"browser":true,"push":true},"leadMinutes":[15],"capTicks":1,"quiet":{"from":"","to":"","timeZone":""}`+extra+`}`, status))
	}
	has := func(answer string, parts ...string) {
		t.Helper()
		for _, part := range parts {
			if !strings.Contains(answer, part) {
				t.Fatalf("%s lacks %s", answer, part)
			}
		}
	}
	chosen := `"affordable":[{"character":"` + id + `","dungeon":"Fire Temple"}]`
	has(save(`,"kinds":{"runs":true,"cap":false}`, 200), `"affordable":[]`, `"short":false`, `"entries":false`, `"entryHours":24`)
	has(save(`,"kinds":{"runs":true,"cap":false,"short":true,"entries":true},"entryHours":48,"affordable":[{"character":"`+id+`","dungeon":"fire  TEMPLE"},{"character":"`+id+`","dungeon":"Fire Temple"},{"character":"`+theirs+`","dungeon":"Fire Temple"}]`, 200),
		chosen, `"short":true`, `"entries":true`, `"entryHours":48`)
	p.silent("2026-12-01T08:02:00Z", "noted as below")
	has(save(`,"kinds":{"runs":false,"cap":true}`, 200), chosen, `"runs":false`, `"short":true`, `"entries":true`, `"entryHours":48`)
	told := affordPair{id, "Fire Temple"}.key()
	has(asJSON(t, ask(t, app, http.MethodGet, "/api/odyle/export", auth, "", 200)), chosen, `"alertsTold":{"`+told+`":"below"}`)
	has(asJSON(t, ask(t, app, http.MethodGet, "/api/odyle/account", auth, "", 200)), `"alertChoices":{"characters":[{"characterName":"Lumina","id":"`+id+`"`, `{"cost":80,"name":"Abyssal Forge: Ludra"}`)
	// Turned off, what was told is forgotten.
	has(save(`,"kinds":{"runs":true,"cap":false,"short":false,"entries":false},"affordable":[]`, 200), `"affordable":[]`, `"short":false`)
	if user, _ := app.FindRecordById("users", p.user.Id); len(toldOf(user)) != 0 {
		t.Fatalf("kept %v", toldOf(user))
	}
	has(save(`,"kinds":{"runs":true},"entryHours":0`, 400), "Warnings of unused entries come 1 to 96 hours before the reset.")
	has(save(`,"kinds":{"runs":true},"affordable":[{"character":"`+id+`","dungeon":"Nowhere"}]`, 400), "Choose a dungeon from the list.")
	many := func(of string, n int) string {
		pairs := []string{}
		for i := range n {
			pairs = append(pairs, `{"character":"`+of+`","dungeon":"Cave `+string(rune('a'+i))+`"}`)
		}
		return strings.Join(pairs, ",")
	}
	caves := []any{}
	for i := range 21 {
		caves = append(caves, map[string]any{"name": "Cave " + string(rune('a'+i)), "cost": 40.0})
	}
	if _, err := writeSettings(app, body{"catalog": caves}); err != nil {
		t.Fatal(err)
	}
	has(save(`,"kinds":{"runs":true},"affordable":[`+many(id, 21)+`]`, 400), "Choose up to 20 characters and dungeons.")
	// A deleted character's pairs a page still lists use up no place.
	has(save(`,"kinds":{"runs":true},"affordable":[`+many(theirs, 5)+","+many(id, 20)+`]`, 200), `"dungeon":"Cave t"`)
}

// A deleted character takes its pairs along, at once and with what was told of them; a pair whose
// dungeon went off the list stays until the player removes it, and tells nothing meanwhile.
func TestPairsGoWithTheirCharacterAndStayWithoutTheirDungeon(t *testing.T) {
	app := newTestApp(t)
	dungeonsListed(t, app)
	p := watchPlayer(t, app, "Keeper")
	gone, stays := p.character("Gone", 0, 0, "2026-12-01T08:00:00Z"), p.character("Stays", 0, 0, "2026-12-01T08:00:00Z")
	ludra := affordPair{stays, "Abyssal Forge: Ludra"}
	p.settings(func(n *notificationSettings) {
		n.Affordable = []affordPair{{gone, "Fire Temple"}, ludra, {stays, "Fire Temple"}}
	})
	p.silent("2026-12-01T08:02:00Z", "noted")
	settings := func() (*core.Record, []affordPair) {
		t.Helper()
		user, err := app.FindRecordById("users", p.user.Id)
		if err != nil {
			t.Fatal(err)
		}
		return user, notificationsOf(user).Affordable
	}
	deliver(app)
	heard := listen(t, app, p.user, userTopic+p.user.Id)
	c, err := app.FindRecordById("characters", gone)
	if err != nil {
		t.Fatal(err)
	}
	if err := app.Delete(c); err != nil {
		t.Fatal(err)
	}
	user, pairs := settings()
	if !slices.Equal(pairs, []affordPair{ludra, {stays, "Fire Temple"}}) || len(toldOf(user)) != 2 {
		t.Fatalf("kept %v, told %v", pairs, toldOf(user))
	}
	deliver(app)
	if _, news, ok := heard.next(); !ok || news["notifications"] == nil {
		t.Fatalf("open pages heard %v", news)
	}
	if _, err := writeSettings(app, body{"catalog": []any{map[string]any{"name": "Fire Temple", "cost": 40.0}}}); err != nil {
		t.Fatal(err)
	}
	token, err := p.user.NewAuthToken()
	if err != nil {
		t.Fatal(err)
	}
	// Saved as the page sends it, with one more change.
	ask(t, app, http.MethodPost, "/api/odyle/notifications", map[string]string{"Authorization": token}, `{"channels":{"tray":true},"leadMinutes":[30],"kinds":{"runs":true},"quiet":{"from":"","to":"","timeZone":""},"affordable":`+asJSON(t, pairs)+`}`, 200)
	if _, after := settings(); !slices.Equal(after, pairs) {
		t.Fatalf("after a save %v, want %v", after, pairs)
	}
	p.read(stays, 0, 100, "2026-12-01T09:00:00Z")
	p.heard("2026-12-01T09:02:00Z", "only the listed one", `"dungeons":[{"name":"Fire Temple","cost":40}]`)
	// An account deleted with its characters leaves nothing to forget.
	user, _ = settings()
	if err := app.Delete(user); err != nil {
		t.Fatal(err)
	}
}

// A cap alert counts with the smaller cap when the membership ends before the pool is full.
func TestCapAlertsKnowTheMembershipsEnd(t *testing.T) {
	app := newTestApp(t)
	c, err := findAs[Character](app, "characters", historyCharacter(t, app, "Member"))
	if err != nil {
		t.Fatal(err)
	}
	rules, at := defaultClock(), mustTime(t, "2026-12-01T08:00:00Z")
	c.Set("answeredCap", 840)
	for _, check := range []struct {
		why            string
		base, capTicks int64
		until          string
		want           string
	}{
		{"far from both caps", 300, 8, "2026-12-01T20:00:00Z", ""},
		{"no end known", 600, 8, "", ""},
		{"an end after it is full changes nothing", 825, 1, "2026-12-01T20:00:00Z", `"state":"soon","base":825,"cap":840,"settled":true,"tick":15,"at":"2026-12-01T10:00:00.000Z"}`},
		{"over the smaller cap: full at the end", 600, 4, "2026-12-01T20:00:00Z", `"state":"soon","base":600,"cap":560,"settled":true,"tick":15,"at":"2026-12-01T20:00:00.000Z","membershipUntil":"2026-12-01T20:00:00.000Z"}`},
		{"not within the ticks asked yet", 600, 3, "2026-12-01T20:00:00Z", ""},
		{"full only after the end", 500, 4, "2026-12-01T11:00:00Z", `"state":"soon","base":500,"cap":560,"settled":true,"tick":15,"at":"2026-12-01T19:00:00.000Z","membershipUntil":"2026-12-01T11:00:00.000Z"}`},
	} {
		c.Set("parts", map[string]any{"base": check.base, "bonus": 0})
		c.Set("lastReadingAt", stamp(at))
		until := time.Time{}
		if check.until != "" {
			until = mustTime(t, check.until)
		}
		state, alert := capState(c, rules, check.capTicks, until, at)
		if check.want == "" && state != "" || check.want != "" && !strings.HasSuffix(asJSON(t, alert), check.want) {
			t.Errorf("%s: %q %s", check.why, state, asJSON(t, alert))
		}
	}
}

// Told soon for the smaller cap, the owner is not told again when the membership ends, neither before
// the account is switched nor after.
func TestACapAlertComesOnceOverTheMembershipsEnd(t *testing.T) {
	app := newTestApp(t)
	p := watchPlayer(t, app, "Ending")
	id := p.character("Lumina", 700, 0, "2026-12-01T17:00:00Z")
	until := mustTime(t, "2026-12-01T19:03:00Z")
	p.set(func(user *core.Record) {
		n := defaultNotifications()
		n.Kinds.Cap = true
		user.Set("notifications", n)
		user.Set("membership", "yes")
		user.Set("membershipUntil", until)
	})
	if _, err := app.DB().NewQuery("UPDATE characters SET answeredCap = 840 WHERE id = {:id}").Bind(dbx.Params{"id": id}).Execute(); err != nil {
		t.Fatal(err)
	}
	job := func(at string, want int, state string) {
		t.Helper()
		out, err := capAlertsAt(app, mustTime(t, at))
		told, jobsErr := jobsOf(app, id)
		if err != nil || jobsErr != nil || out.Done != want || told.CapAlert != state {
			t.Fatalf("%s: %v %v %+v, state %q, want %d %q", at, err, jobsErr, out, told.CapAlert, want, state)
		}
	}
	job("2026-12-01T15:05:00Z", 0, "")
	job("2026-12-01T18:05:00Z", 1, "soon")
	job("2026-12-01T19:05:00Z", 0, "full") // ended, and the account not switched yet
	user, err := app.FindRecordById("users", p.user.Id)
	if err != nil {
		t.Fatal(err)
	}
	if err := endMembership(app, user, until); err != nil {
		t.Fatal(err)
	}
	job("2026-12-01T20:05:00Z", 0, "full")
}

func TestTheChosenAlertsAreWordedInBothLanguages(t *testing.T) {
	at := mustTime(t, "2026-12-01T08:00:00Z")
	afford := affordAlert{CharacterId: "c1", CharacterName: "Lumina", Value: 95, Dungeons: []affordDungeon{{"Fire Temple", 40}, {"Ludra", 80}}}
	guess := afford
	guess.Estimate = true
	short := shortAlert{RunId: "r1", RoomId: "m1", Room: "Raid", Dungeon: "Fire Temple", StartsAt: "2026-12-01 20:00:00.000Z", CharacterName: "Lumina", Cost: 40, Expected: 15, Missing: 25}
	ends := short
	ends.StartsAt, ends.MembershipUntil, ends.Cap = "2026-12-04 08:00:00.000Z", "2026-12-02T08:00:00.000Z", 560
	left := entryAlert{Server: "Siel", Region: "GLOBAL_EU", ResetAt: "2026-12-02T07:00:00.000Z", Entries: []entryLeft{{Name: "daily", Left: 6}, {Name: "ascension", Left: 3}, {Name: "ludra", Left: 1, CharacterId: "c1", CharacterName: "Lumina"}}}
	many := left
	many.Entries = append(slices.Clone(left.Entries), left.Entries[2], left.Entries[2], left.Entries[2], left.Entries[2], left.Entries[2])
	for _, check := range []struct {
		message pushMessage
		want    [4]string
	}{
		{affordAlertPush("en", afford), [4]string{"Lumina has enough Odyle", "95 Odyle now, enough for: Fire Temple (40), Ludra (80).", "afford-c1", "#/"}},
		{affordAlertPush("en", guess), [4]string{"Lumina has enough Odyle", "An estimate: about 95 Odyle now, enough for: Fire Temple (40), Ludra (80).", "afford-c1", "#/"}},
		{affordAlertPush("cs", guess), [4]string{"Lumina má dost Odyle", "Odhad: teď asi 95 Odyle, to stačí na: Fire Temple (40), Ludra (80).", "afford-c1", "#/"}},
		{shortAlertPush("en", short, at), [4]string{"Lumina may be short for Fire Temple", "An estimate for the start in 12 h: about 25 Odyle missing (15 of 40) · Raid.", "short-r1", "#/room/m1"}},
		{shortAlertPush("cs", ends, at), [4]string{"Lumina možná nebude mít dost na Fire Temple", "Odhad na začátek za 3 d: chybí asi 25 Odyle (15 z 40) · Raid. Členství ti skončí dřív, proto odhad od té chvíle počítá se stropem 560.", "short-r1", "#/room/m1"}},
		{entryAlertPush("en", left, at), [4]string{"Siel: unused entries, reset in 23 h", "Left as the game last showed them: Daily Dungeon 6, Ascension Trial 3, Ludra 1 (Lumina). They are lost at the weekly reset; tickets from items stay.", "entries-GLOBAL_EU-Siel-2026-12-02T07:00:00.000Z", "#/"}},
		{entryAlertPush("cs", many, at), [4]string{"Siel: nevyužité vstupy, reset za 23 h", "Podle hry naposledy zbývá: Daily Dungeon 6, Ascension Trial 3, Ludra 1 (Lumina), Ludra 1 (Lumina), Ludra 1 (Lumina), Ludra 1 (Lumina), +2. Týdenním resetem propadnou, tickety z předmětů ti zůstanou.", "entries-GLOBAL_EU-Siel-2026-12-02T07:00:00.000Z", "#/"}},
	} {
		if got := [4]string{check.message.Title, check.message.Body, check.message.Tag, check.message.Page}; got != check.want {
			t.Errorf("got  %q\nwant %q", got, check.want)
		}
	}
	soon := capAlert{CharacterName: "Lumina", State: "soon", Cap: 560, Settled: true, Tick: 15, At: "2026-12-01T20:00:00.000Z", MembershipUntil: "2026-12-01T20:00:00.000Z"}
	if got := capAlertPush("en", soon, at).Body; got != "Its natural pool is full in about 12 h: by then your membership ends and the cap is 560. Each tick of 15 after that is lost." {
		t.Errorf("cap: %q", got)
	}
}
