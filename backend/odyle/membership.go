package odyle

import (
	"slices"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The membership answer (#68), about the game's paid membership, not room memberships: whether
// the player's game account has it, as the player says under Account & data ("yes", "no", or ""
// while not sure). A new account starts at "no", the common case, so its clock and cap alerts
// count with the smaller cap from the first reading. It settles the natural pool's cap the Odyle
// clock uses: the largest of the rules' caps with it, the smallest without, and the inference
// from the readings (capsFor) while open. Each of the account's characters carries that cap as
// answeredCap, so rooms, realtime news and the Windows app get it with the character, never
// the answer itself. Readings stay as read; a character
// whose readings went above its answered cap is shown with a hint by the clients.

var membershipAnswers = []string{"", "yes", "no"}

// answeredCap is the cap an answer settles under the rules' caps, or 0 while it is open.
func answeredCap(membership string, caps []int64) int64 {
	if len(caps) == 0 {
		return 0
	}
	switch membership {
	case "yes":
		return caps[len(caps)-1]
	case "no":
		return caps[0]
	}
	return 0
}

// membershipAnswer saves the account's answer (POST /api/odyle/membership) and the cap it gives each
// of its characters; their rooms hear of it like any character change. An answer other than yes,
// or a yes once the end the game reported (membershipUntil) passed, forgets that end until the
// next login reports it again.
func membershipAnswer(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, affected *[]string) (any, error) {
		answer, ok := b.text("membership")
		if !ok || !slices.Contains(membershipAnswers, answer) {
			return nil, badRequest("Answer yes, no, or leave the membership open.")
		}
		record, err := app.FindRecordById("users", user.Id)
		if err != nil {
			return nil, err
		}
		// A yes after the game's end passed (renewed, not logged in since) forgets it too, or the
		// odyle-membership job would take the answer back.
		if until := record.GetDateTime("membershipUntil").Time(); answer != "yes" || !until.After(time.Now()) {
			record.Set("membershipUntil", "")
			record.Set("membershipTold", "")
		}
		roomIds, err := settleMembership(app, record, answer)
		if err != nil {
			return nil, err
		}
		*affected = append(*affected, roomIds...)
		until := membershipEnd(record)
		changes(app).user(app, user.Id, func(n *userNews) { n.membership = &membershipNews{Membership: answer, Until: until} })
		return map[string]any{"membership": answer, "membershipUntil": until}, nil
	})
}

// settleMembership saves the account's answer and gives each of its characters the cap it settles;
// it answers the rooms that hear of it.
func settleMembership(app core.App, record *core.Record, answer string) ([]string, error) {
	record.Set("membership", answer)
	if err := app.Save(record); err != nil {
		return nil, err
	}
	limit := answeredCap(answer, readSettings(app).Clock.Caps)
	characters, err := app.FindAllRecords("characters", dbx.HashExp{"user": record.Id})
	if err != nil {
		return nil, err
	}
	for _, c := range characters {
		if c.GetInt64("answeredCap") != limit {
			c.Set("answeredCap", limit)
			if err := app.Save(c); err != nil {
				return nil, err
			}
		}
	}
	return roomsFor(app, record.Id)
}

// The membership's end as the game reports it. The Windows app reads it from the game at each
// character login (the game sends the account's membership with its start and end) and sends it
// (POST /api/odyle/game-membership): the account then has the membership until that end, and its
// answer follows the game instead of the player. The odyle-membership job warns the owner three
// days before the end ("soon"), once less than a day is left ("today"), and once it passed
// ("ended"), when it switches the account to no membership, so the Odyle clock counts with the
// smaller cap. A renewal shows as a later end at the next login and starts the warnings over.
// Warnings go to the owner alone, like cap alerts: on the account's topic (its Windows apps and
// open dashboards) and by Web Push, outside quiet hours, while notifications kinds.membership is
// on (the default). Rooms never see the end, only the cap it settles.

const (
	membershipSoon  = 3 * 24 * time.Hour
	membershipToday = 24 * time.Hour
	// An end that passed longer ago than this is switched without a warning: it is old news.
	membershipStale = 3 * 24 * time.Hour
	// The latest end the game may report; a membership is bought for 30 days at a time.
	membershipAhead = 2 * 366 * 24 * time.Hour
)

// membershipStates are the warnings in their order; the empty state is none due yet.
var membershipStates = []string{"", "soon", "today", "ended"}

// membershipAlert is one warning as the account's topic carries it (membershipAlerts).
type membershipAlert struct {
	State string `json:"state"`
	Until string `json:"until"`
}

// membershipNews is the account's answer and the game's end after a change, for its open dashboards.
type membershipNews struct {
	Membership string `json:"membership"`
	Until      string `json:"membershipUntil"`
}

// membershipState is the warning due for an end at the moment.
func membershipState(until, at time.Time) string {
	switch left := until.Sub(at); {
	case left <= 0:
		return "ended"
	case left <= membershipToday:
		return "today"
	case left <= membershipSoon:
		return "soon"
	}
	return ""
}

// membershipEnd is the end the game reported for the account, "" without one.
func membershipEnd(user *core.Record) string {
	if until := user.GetDateTime("membershipUntil").Time(); !until.IsZero() {
		return iso(until)
	}
	return ""
}

// gameMembership stores the membership's end the game showed (POST /api/odyle/game-membership, the
// Windows app's paired PC) and settles the account's answer by it: yes until the end, no once it
// passed. The same end again changes nothing; another one starts the warnings over. Answers
// { membership, membershipUntil, serverNow }.
func gameMembership(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, affected *[]string) (any, error) {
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
		if adapter, _ := b.text("adapter"); !slices.Contains(acceptedAdapters(app), adapter) {
			return nil, badRequest("This packet adapter is not accepted.")
		}
		sent, _ := b.text("until")
		until, ok := parseDate(sent)
		at := time.Now()
		if !ok || until.Year() < 2020 || until.After(at.Add(membershipAhead)) {
			return nil, badRequest("Send the membership's end as the game showed it.")
		}
		until = until.UTC().Truncate(time.Millisecond)
		record, err := app.FindRecordById("users", user.Id)
		if err != nil {
			return nil, err
		}
		answer := "no"
		if until.After(at) {
			answer = "yes"
		}
		reply := map[string]any{"membership": answer, "membershipUntil": iso(until), "serverNow": iso(at)}
		if record.GetDateTime("membershipUntil").Time().Equal(until) && record.GetString("membership") == answer {
			return reply, nil
		}
		if !record.GetDateTime("membershipUntil").Time().Equal(until) {
			record.Set("membershipUntil", until)
			// A new end starts the warnings over; one that already passed is not warned of.
			told := ""
			if answer == "no" {
				told = "ended"
			}
			record.Set("membershipTold", told)
		}
		roomIds, err := settleMembership(app, record, answer)
		if err != nil {
			return nil, err
		}
		*affected = append(*affected, roomIds...)
		changes(app).user(app, user.Id, func(n *userNews) { n.membership = &membershipNews{Membership: answer, Until: iso(until)} })
		return reply, nil
	})
}

// membershipWatch is the odyle-membership job: every account with an end the game reported is
// switched to no membership once it passed, and warned of what is due and not told yet.
func membershipWatch(app core.App) (result, error) {
	rows := []struct {
		Id string `db:"id"`
	}{}
	if err := app.DB().NewQuery("SELECT id FROM users WHERE membershipUntil != ''").All(&rows); err != nil {
		return result{}, err
	}
	at, out := time.Now(), result{}
	for _, row := range rows {
		user, err := app.FindRecordById("users", row.Id)
		if err != nil {
			continue
		}
		until := user.GetDateTime("membershipUntil").Time()
		if until.IsZero() {
			continue
		}
		state, told := membershipState(until, at), user.GetString("membershipTold")
		// The end passed: no membership, whatever the account's notifications.
		if state == "ended" && user.GetString("membership") == "yes" {
			if err := endMembership(app, user, until); err != nil {
				out.fail(err.Error())
				continue
			}
		}
		if slices.Index(membershipStates, state) <= slices.Index(membershipStates, told) {
			continue
		}
		n := notificationsOf(user)
		if n.Kinds.Membership == nil || *n.Kinds.Membership {
			if state != "ended" || at.Sub(until) <= membershipStale {
				// In quiet hours the warning waits, untold, until they are over.
				if n.quietAt(at) {
					continue
				}
				alert := membershipAlert{State: state, Until: iso(until)}
				changes(app).user(app, user.Id, func(news *userNews) { news.membershipAlerts = append(news.membershipAlerts, alert) })
				pushMembershipAlert(app, user, n, alert)
				out.Done++
			}
		}
		if _, err := app.DB().NewQuery("UPDATE users SET membershipTold = {:state} WHERE id = {:id}").Bind(dbx.Params{"state": state, "id": user.Id}).Execute(); err != nil {
			out.fail(err.Error())
		}
	}
	return out, nil
}

// endMembership switches an account whose membership ended to no membership: its answer and its
// characters' cap, with raw updates of those fields alone, then tells its rooms and dashboards.
func endMembership(app core.App, user *core.Record, until time.Time) error {
	if _, err := app.DB().NewQuery("UPDATE users SET membership = 'no' WHERE id = {:id}").Bind(dbx.Params{"id": user.Id}).Execute(); err != nil {
		return err
	}
	limit := answeredCap("no", readSettings(app).Clock.Caps)
	if _, err := app.DB().NewQuery("UPDATE characters SET answeredCap = {:cap} WHERE user = {:user}").Bind(dbx.Params{"cap": limit, "user": user.Id}).Execute(); err != nil {
		return err
	}
	user.Set("membership", "no")
	roomIds, err := roomsFor(app, user.Id)
	if err != nil {
		return err
	}
	notify(app, roomIds)
	notifyUsers(app, user.Id)
	changes(app).user(app, user.Id, func(n *userNews) { n.membership = &membershipNews{Membership: "no", Until: iso(until)} })
	info(app, "Odyle membership ended", "user", user.Id, "until", iso(until))
	return nil
}

// pushMembershipAlert sends the warning by Web Push when the account wants that (push.go).
var pushMembershipAlert = func(core.App, *core.Record, notificationSettings, membershipAlert) {}

// watchMembership starts a new account at "no", and gives a newly saved character the cap its
// account's answer settles.
func watchMembership(app core.App) {
	app.OnRecordCreate("users").BindFunc(func(e *core.RecordEvent) error {
		if e.Record.GetString("membership") == "" {
			e.Record.Set("membership", "no")
		}
		return e.Next()
	})
	app.OnRecordCreate("characters").BindFunc(func(e *core.RecordEvent) error {
		if user, err := e.App.FindRecordById("users", e.Record.GetString("user")); err == nil {
			e.Record.Set("answeredCap", answeredCap(user.GetString("membership"), readSettings(e.App).Clock.Caps))
		}
		return e.Next()
	})
}

// settleCaps gives every character the cap its account's answer settles under new rules, after
// superusers changed the clock's caps.
func settleCaps(app core.App, caps []int64) error {
	if len(caps) == 0 {
		return nil
	}
	_, err := app.DB().NewQuery("UPDATE characters SET answeredCap = CASE (SELECT membership FROM users WHERE users.id = characters.user) WHEN 'yes' THEN {:most} WHEN 'no' THEN {:least} ELSE 0 END").
		Bind(dbx.Params{"most": caps[len(caps)-1], "least": caps[0]}).Execute()
	return err
}
