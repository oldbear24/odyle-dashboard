package odyle

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The membership's end the game reports settles the account's answer and its characters' cap, only
// from its own paired PC; the same end again changes nothing.
func TestTheGamesMembershipEndSettlesTheAnswer(t *testing.T) {
	app := newTestApp(t)
	if _, err := writeSettings(app, body{"portraitsPaused": true}); err != nil {
		t.Fatal(err)
	}
	player, other := newUser(t, app, "Member"), newUser(t, app, "Other")
	auth, session := pairedReader(t, app, player)
	theirs, _ := pairedReader(t, app, other)
	main := newGameCharacter(t, app, player.Id, "Main")
	own := listen(t, app, player, userTopic+player.Id)
	send := func(headers map[string]string, sessionId, until string, status int) map[string]any {
		t.Helper()
		return ask(t, app, http.MethodPost, "/api/odyle/game-membership", headers, `{"sessionId":"`+sessionId+`","adapter":"global-reference-v2","until":"`+until+`"}`, status)
	}
	account := func() (string, string, string, int64) {
		t.Helper()
		u, err := app.FindRecordById("users", player.Id)
		if err != nil {
			t.Fatal(err)
		}
		c, err := app.FindRecordById("characters", main)
		if err != nil {
			t.Fatal(err)
		}
		return u.GetString("membership"), membershipEnd(u), u.GetString("membershipTold"), c.GetInt64("answeredCap")
	}
	end := time.Now().Add(19 * 24 * time.Hour).UTC().Truncate(time.Millisecond)

	// A new account says no; the game's end in 19 days makes it yes with the larger cap.
	answer := send(auth, session.Id, iso(end), 200)
	if answer["membership"] != "yes" || answer["membershipUntil"] != iso(end) || answer["serverNow"] == nil {
		t.Fatalf("answer %v", answer)
	}
	if membership, until, told, limit := account(); membership != "yes" || until != iso(end) || told != "" || limit != 840 {
		t.Fatalf("%q %q %q %d", membership, until, told, limit)
	}
	deliver(app)
	if _, data, ok := own.next(); !ok || !strings.Contains(asJSON(t, data["membership"]), `"membershipUntil":"`+iso(end)+`"`) {
		t.Fatalf("the owner heard %v", data)
	}
	if got := ask(t, app, http.MethodGet, "/api/odyle/account", tokenOf(t, player), "", 200); got["membershipUntil"] != iso(end) {
		t.Fatalf("account %v", got["membershipUntil"])
	}
	// The same end again changes nothing; a told warning stays told.
	if _, err := app.DB().NewQuery("UPDATE users SET membershipTold = 'soon' WHERE id = {:id}").Bind(dbx.Params{"id": player.Id}).Execute(); err != nil {
		t.Fatal(err)
	}
	send(auth, session.Id, iso(end), 200)
	if _, _, told, _ := account(); told != "soon" {
		t.Fatalf("told %q", told)
	}
	// A renewal is a later end: the warnings start over.
	later := end.Add(30 * 24 * time.Hour)
	send(auth, session.Id, iso(later), 200)
	if membership, until, told, _ := account(); membership != "yes" || until != iso(later) || told != "" {
		t.Fatalf("renewed: %q %q %q", membership, until, told)
	}
	// An end that passed: no membership, and nothing left to warn of.
	past := time.Now().Add(-time.Hour).UTC().Truncate(time.Millisecond)
	if answer := send(auth, session.Id, iso(past), 200); answer["membership"] != "no" {
		t.Fatalf("passed: %v", answer)
	}
	if membership, _, told, limit := account(); membership != "no" || told != "ended" || limit != 560 {
		t.Fatalf("passed: %q %q %d", membership, told, limit)
	}
	// Refused: another account's session, a missing or impossible end, an unknown adapter.
	send(theirs, session.Id, iso(end), 403)
	for _, bad := range []string{"", "soon", "2019-12-31T00:00:00Z", iso(time.Now().Add(3 * 366 * 24 * time.Hour))} {
		send(auth, session.Id, bad, 400)
	}
	ask(t, app, http.MethodPost, "/api/odyle/game-membership", auth, `{"sessionId":"`+session.Id+`","adapter":"global-reference-v0","until":"`+iso(end)+`"}`, 400)
	// The player's own no forgets the game's end.
	send(auth, session.Id, iso(end), 200)
	ask(t, app, http.MethodPost, "/api/odyle/membership", tokenOf(t, player), `{"membership":"no"}`, 200)
	if membership, until, _, _ := account(); membership != "no" || until != "" {
		t.Fatalf("own answer: %q %q", membership, until)
	}
}

// The odyle-membership job warns three days ahead, on the last day and at the end, once each and
// never in quiet hours, and switches an ended membership to no whatever the notifications.
func TestTheMembershipJobWarnsAndEnds(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Member")
	main := newGameCharacter(t, app, player.Id, "Main")
	pushed := []membershipAlert{}
	before := pushMembershipAlert
	pushMembershipAlert = func(_ core.App, _ *core.Record, _ notificationSettings, a membershipAlert) {
		pushed = append(pushed, a)
	}
	t.Cleanup(func() { pushMembershipAlert = before })
	own := listen(t, app, player, userTopic+player.Id)
	set := func(left time.Duration, membership, told string) {
		t.Helper()
		if _, err := app.DB().NewQuery("UPDATE users SET membershipUntil = {:until}, membership = {:membership}, membershipTold = {:told} WHERE id = {:id}").
			Bind(dbx.Params{"until": stamp(time.Now().Add(left)), "membership": membership, "told": told, "id": player.Id}).Execute(); err != nil {
			t.Fatal(err)
		}
	}
	notifications := func(on bool, quiet quietHours) {
		t.Helper()
		user, err := app.FindRecordById("users", player.Id)
		if err != nil {
			t.Fatal(err)
		}
		n := defaultNotifications()
		n.Kinds.Membership, n.Quiet = &on, quiet
		user.Set("notifications", n)
		if err := app.Save(user); err != nil {
			t.Fatal(err)
		}
	}
	run := func(want int, told string) {
		t.Helper()
		out, err := membershipWatch(app)
		user, _ := app.FindRecordById("users", player.Id)
		if err != nil || out.Done != want || out.Failed != 0 || user.GetString("membershipTold") != told {
			t.Fatalf("%v %+v, told %q, want %d %q", err, out, user.GetString("membershipTold"), want, told)
		}
	}
	capOf := func() int64 {
		c, _ := app.FindRecordById("characters", main)
		return c.GetInt64("answeredCap")
	}
	// Far from the end: nothing.
	set(10*24*time.Hour, "yes", "")
	run(0, "")
	// Three days ahead: "soon", once, on the topic and by push.
	set(70*time.Hour, "yes", "")
	run(1, "soon")
	run(0, "soon")
	deliver(app)
	if _, data, ok := own.next(); !ok || !strings.Contains(asJSON(t, data["membershipAlerts"]), `"state":"soon"`) {
		t.Fatalf("heard %v", data)
	}
	// The last day: "today"; a first reading this close skips "soon".
	set(5*time.Hour, "yes", "soon")
	run(1, "today")
	set(5*time.Hour, "yes", "")
	run(1, "today")
	// In quiet hours the warning waits untold.
	now := time.Now().UTC()
	notifications(true, quietHours{From: now.Add(-time.Hour).Format("15:04"), To: now.Add(time.Hour).Format("15:04"), TimeZone: "UTC"})
	set(-time.Minute, "yes", "today")
	run(0, "today")
	// ...but the membership ended all the same: no, with the smaller cap.
	if user, _ := app.FindRecordById("users", player.Id); user.GetString("membership") != "no" || capOf() != 560 {
		t.Fatalf("not switched: %q %d", user.GetString("membership"), capOf())
	}
	notifications(true, quietHours{})
	run(1, "ended")
	if len(pushed) != 4 || pushed[3].State != "ended" {
		t.Fatalf("pushed %v", pushed)
	}
	// Turned off: switched and marked, nothing sent.
	notifications(false, quietHours{})
	set(-time.Minute, "yes", "today")
	run(0, "ended")
	if user, _ := app.FindRecordById("users", player.Id); user.GetString("membership") != "no" {
		t.Fatal("not switched with warnings off")
	}
	// An end long gone is switched without a warning.
	notifications(true, quietHours{})
	set(-10*24*time.Hour, "yes", "")
	run(0, "ended")
}

func TestMembershipPushWords(t *testing.T) {
	at := time.Date(2026, 12, 27, 18, 0, 0, 0, time.UTC)
	soon := membershipAlertPush("cs", membershipAlert{State: "soon", Until: iso(at.Add(50 * time.Hour))}, at)
	if soon.Title != "Členství ti skončí za 3 dny" || soon.Page != "#/account" || !strings.HasPrefix(soon.Tag, "membership-soon-") {
		t.Fatalf("%+v", soon)
	}
	if today := membershipAlertPush("en", membershipAlert{State: "today", Until: iso(at.Add(90 * time.Minute))}, at); today.Title != "Your membership ends in 2 h" {
		t.Fatalf("%+v", today)
	}
	if ended := membershipAlertPush("en", membershipAlert{State: "ended", Until: iso(at)}, at); ended.Title != "Your membership has ended" || ended.Body == "" {
		t.Fatalf("%+v", ended)
	}
}
