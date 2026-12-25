package odyle

import (
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Cap alerts: the odyle-cap-alerts job (hourly at :05, after each regeneration tick) projects
// the natural pool of every character of the accounts that turned them on (notifications.go,
// kinds.cap) with the Odyle clock, and tells the owner once when it will be full within their
// number of ticks (capTicks, one by default: "spend before the next tick") and once when it is
// full and losing each tick, if it got there without the first. A pool that dropped again
// starts over. The state is kept per character (capAlert in its bookkeeping, character_jobs),
// so a restart does not repeat an alert. Alerts go to the owner only, on the account's topic (its
// Windows apps and open dashboards, by their channels) and by Web Push; never to a room or a
// Discord channel. In quiet hours none is sent; one still due comes after them. Characters
// not read for 30 days are left alone.
type capAlert struct {
	CharacterId   string `json:"characterId"`
	CharacterName string `json:"characterName"`
	State         string `json:"state"` // soon or full
	Base          int64  `json:"base"`  // the natural pool now, as projected
	Cap           int64  `json:"cap"`
	Settled       bool   `json:"settled"` // false: the cap may be a larger one
	Tick          int64  `json:"tick"`
	At            string `json:"at,omitempty"` // when the pool is full (soon)
	// The membership's end, when it comes before the pool is full: Cap is then the one after it.
	MembershipUntil string `json:"membershipUntil,omitempty"`
}

const capAlertsFor = 30 * 24 * time.Hour

// capState projects a character's natural pool to the moment and says whether it is full
// ("full"), within capTicks ticks of its cap ("soon") or neither (""). When the membership ends
// (membershipUntil, zero for no end known) before the pool is full, it is full at the smaller cap; once
// it ended, that cap counts at once, before the odyle-membership job switches the account.
func capState(c *Character, rules clockRules, capTicks int64, membershipUntil, at time.Time) (string, capAlert) {
	base, _, ok := c.naturalParts()
	from := c.GetDateTime("lastReadingAt").Time()
	if !ok || from.IsZero() || at.Sub(from) > capAlertsFor || len(rules.TickHours) == 0 {
		return "", capAlert{}
	}
	caps := capsFor(c.GetInt64("answeredCap"), c.GetInt64("naturalMax"), rules.Caps)
	if len(caps) == 0 {
		return "", capAlert{}
	}
	limit, tick := caps[0], tickFor(c.GetInt64("regenTick"), rules)
	if !membershipUntil.IsZero() && !membershipUntil.After(at) {
		limit = min(limit, rules.Caps[0])
	}
	now := projectBase(base, int64(len(clockTicks(from, at, rules.TickHours, 60*8))), tick, limit)
	alert := capAlert{CharacterId: c.Id, CharacterName: c.Name(), Base: now, Cap: limit, Settled: len(caps) == 1, Tick: tick}
	if now >= limit {
		alert.State = "full"
		return "full", alert
	}
	left := (limit - now + tick - 1) / tick
	due := clockTicks(at, at.Add(120*24*time.Hour), rules.TickHours, int(left))
	if len(due) == 0 {
		return "", capAlert{}
	}
	full := due[len(due)-1]
	if least := rules.Caps[0]; least < limit && membershipUntil.After(at) && !membershipUntil.After(full) {
		alert.Cap, alert.MembershipUntil = least, iso(membershipUntil)
		// The first moment from the end on at which the pool holds the smaller cap or more.
		left = max(0, (least-now+tick-1)/tick)
		if before := int64(len(clockTicks(at, membershipUntil, rules.TickHours, len(due)))); left <= before {
			left, full = max(1, before), membershipUntil
		} else {
			full = due[left-1]
		}
	}
	if left > capTicks {
		return "", capAlert{}
	}
	alert.State, alert.At = "soon", iso(full)
	return "soon", alert
}

// capAlerts is the odyle-cap-alerts job.
func capAlerts(app core.App) (result, error) { return capAlertsAt(app, time.Now()) }

func capAlertsAt(app core.App, at time.Time) (result, error) {
	rules := loadSettings(app).Clock
	if rules.Paused {
		return result{Skipped: "clock"}, nil
	}
	accounts := []struct {
		Id string `db:"id"`
	}{}
	if err := app.DB().NewQuery("SELECT id FROM users WHERE json_extract(notifications, '$.kinds.cap') = 1").All(&accounts); err != nil {
		return result{}, err
	}
	out := result{}
	for _, row := range accounts {
		user, err := app.FindRecordById("users", row.Id)
		if err != nil {
			continue
		}
		n := notificationsOf(user)
		if !n.Kinds.Cap || n.quietAt(at) {
			continue
		}
		found, err := app.FindAllRecords("characters", dbx.HashExp{"user": user.Id})
		if err != nil {
			out.fail(err.Error())
			continue
		}
		told, err := jobsOfMany(app, ids(found))
		if err != nil {
			out.fail(err.Error())
			continue
		}
		for _, c := range views[Character](found) {
			state, alert := capState(c, rules, *n.CapTicks, user.GetDateTime("membershipUntil").Time(), at)
			before := told[c.Id].CapAlert
			if state == before {
				continue
			}
			// Only the first of soon and full is told; a pool below the threshold starts over.
			if state != "" && before == "" {
				changes(app).user(app, user.Id, func(news *userNews) { news.capAlerts = append(news.capAlerts, alert) })
				pushCapAlert(app, user, n, alert)
				out.Done++
			}
			// Only the bookkeeping: a reading saved meanwhile keeps the character as it is.
			if err := writeJobs(app, c.Id, map[string]any{"capAlert": state}); err != nil {
				out.fail(err.Error())
			}
		}
	}
	return out, nil
}

// pushCapAlert sends the alert by Web Push when the account wants that (push.go).
var pushCapAlert = func(core.App, *core.Record, notificationSettings, capAlert) {}
