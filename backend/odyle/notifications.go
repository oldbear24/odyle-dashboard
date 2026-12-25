package odyle

import (
	"encoding/json"
	"regexp"
	"slices"
	"strconv"
	"time"
	_ "time/tzdata" // quiet hours name IANA time zones, which a minimal container may lack

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// An account's notification settings, kept on the dashboard (Account & data) and followed by
// every client: which notifications (planned runs at up to three lead times, Odyle cap alerts,
// the game membership's end, and the alerts a player chooses, playeralerts.go: enough Odyle for a
// dungeon, short for a planned run, weekly entries left before the reset),
// where (the Windows app's tray, browser tabs with the permission, Web Push), how many ticks
// before the natural pool's cap a cap alert comes (0: when it is full) and quiet hours, a daily
// span in the account's time zone in which none is shown. Accounts that never saved any get the
// defaults: runs 15 minutes ahead everywhere, no cap alerts (one tick ahead once on), no quiet hours.
type notificationChannels struct {
	Tray    bool `json:"tray"`
	Browser bool `json:"browser"`
	Push    bool `json:"push"`
	// Discord: a mention in the room's Discord reminder of a run the account is going to (#34);
	// off until turned on, and left out by older clients.
	Discord bool `json:"discord"`
}

type notificationKinds struct {
	Runs bool `json:"runs"`
	Cap  bool `json:"cap"`
	// Tasks: the tasks still open two hours before a reset, in the Windows app's tray (#48); on
	// until turned off, so settings saved before it (and older clients) leave it on.
	Tasks *bool `json:"tasks"`
	// Ready: everyone going to a run is live with enough for a cube (#48, partyready.go); on until
	// turned off, like tasks.
	Ready *bool `json:"ready"`
	// Membership: warnings before and when the game's membership ends (membership.go); on until
	// turned off, like tasks.
	Membership *bool `json:"membership"`
	// Short: the player's character for a run is forecast to be short of its cost. Entries: weekly
	// entries are left EntryHours before the reset. Both off until turned on (#277).
	Short   *bool `json:"short"`
	Entries *bool `json:"entries"`
}

// From and To are "HH:MM" (both empty: no quiet hours); a span over midnight wraps.
type quietHours struct {
	From     string `json:"from"`
	To       string `json:"to"`
	TimeZone string `json:"timeZone"`
}

type notificationSettings struct {
	Channels    notificationChannels `json:"channels"`
	LeadMinutes []int64              `json:"leadMinutes"`
	Kinds       notificationKinds    `json:"kinds"`
	CapTicks    *int64               `json:"capTicks"` // left out by older clients: 1
	Quiet       quietHours           `json:"quiet"`
	// Affordable: the characters and dungeons to tell of once the character has enough (#277).
	Affordable []affordPair `json:"affordable"`
	EntryHours *int64       `json:"entryHours"`
	Saved      bool         `json:"saved"` // false: the defaults, never saved
}

func defaultNotifications() notificationSettings {
	one, hours := int64(1), int64(entryHours)
	on, off := true, false
	return notificationSettings{Channels: notificationChannels{Tray: true, Browser: true, Push: true}, LeadMinutes: []int64{15}, Kinds: notificationKinds{Runs: true, Tasks: &on, Ready: &on, Membership: &on, Short: &off, Entries: &off}, CapTicks: &one, Affordable: []affordPair{}, EntryHours: &hours}
}

// keeping fills in what a client from before dashboard 3.15.0 does not know and leaves out with
// what the account had, so its save does not turn those alerts off.
func (n notificationSettings) keeping(had notificationSettings) notificationSettings {
	if n.Kinds.Short == nil {
		n.Kinds.Short = had.Kinds.Short
	}
	if n.Kinds.Entries == nil {
		n.Kinds.Entries = had.Kinds.Entries
	}
	if n.Affordable == nil {
		n.Affordable = had.Affordable
	}
	if n.EntryHours == nil {
		n.EntryHours = had.EntryHours
	}
	return n
}

var clockTime = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)

// checkNotifications validates settings sent by a client; leads are kept largest first.
func checkNotifications(n notificationSettings) (notificationSettings, error) {
	n.Saved = false
	if len(n.LeadMinutes) == 0 || len(n.LeadMinutes) > 3 {
		return n, badRequest("Choose one to three reminder times.")
	}
	for i, lead := range n.LeadMinutes {
		if lead < 1 || lead > 1440 {
			return n, badRequest("Reminders come 1 minute to 24 hours before a run.")
		}
		if slices.Contains(n.LeadMinutes[:i], lead) {
			return n, badRequest("Choose different reminder times.")
		}
	}
	n.LeadMinutes = slices.Clone(n.LeadMinutes)
	slices.Sort(n.LeadMinutes)
	slices.Reverse(n.LeadMinutes)
	ticks := int64(1)
	if n.CapTicks != nil {
		ticks = *n.CapTicks
	}
	if ticks < 0 || ticks > 8 {
		return n, badRequest("Cap alerts come 0 to 8 ticks before the cap.")
	}
	n.CapTicks = &ticks
	tasks := n.Kinds.Tasks == nil || *n.Kinds.Tasks
	n.Kinds.Tasks = &tasks
	ready := n.Kinds.Ready == nil || *n.Kinds.Ready
	n.Kinds.Ready = &ready
	membership := n.Kinds.Membership == nil || *n.Kinds.Membership
	n.Kinds.Membership = &membership
	short := n.Kinds.Short != nil && *n.Kinds.Short
	n.Kinds.Short = &short
	entries := n.Kinds.Entries != nil && *n.Kinds.Entries
	n.Kinds.Entries = &entries
	hours := int64(entryHours)
	if n.EntryHours != nil {
		hours = *n.EntryHours
	}
	if hours < 1 || hours > entryHoursMost {
		return n, badRequest("Warnings of unused entries come 1 to 96 hours before the reset.")
	}
	n.EntryHours = &hours
	pairs := []affordPair{}
	for _, p := range n.Affordable {
		if !slices.ContainsFunc(pairs, func(had affordPair) bool { return had.key() == p.key() }) {
			pairs = append(pairs, p)
		}
	}
	if len(pairs) > affordPairs {
		return n, badRequest("Choose up to 20 characters and dungeons.")
	}
	n.Affordable = pairs
	q := n.Quiet
	switch {
	case q.From == "" && q.To == "":
		n.Quiet = quietHours{}
	case q.From == "" || q.To == "":
		return n, badRequest("Set both ends of the quiet hours, or neither.")
	case !clockTime.MatchString(q.From) || !clockTime.MatchString(q.To):
		return n, badRequest("Quiet hours are times like 22:00.")
	case q.From == q.To:
		return n, badRequest("Quiet hours need different start and end times.")
	default:
		if _, err := time.LoadLocation(q.TimeZone); err != nil || q.TimeZone == "" || len(q.TimeZone) > 64 {
			return n, badRequest("Choose a time zone for the quiet hours.")
		}
	}
	return n, nil
}

// notificationsOf reads an account's settings, or the defaults when it has none (or they
// no longer check out).
func notificationsOf(user *core.Record) notificationSettings {
	var n notificationSettings
	raw := user.GetString("notifications")
	if raw == "" || raw == "null" || json.Unmarshal([]byte(raw), &n) != nil {
		return defaultNotifications()
	}
	checked, err := checkNotifications(n)
	if err != nil {
		return defaultNotifications()
	}
	checked.Saved = true
	return checked
}

// quietAt says whether a moment falls in the account's quiet hours.
func (n notificationSettings) quietAt(at time.Time) bool {
	if n.Quiet.From == "" {
		return false
	}
	zone, err := time.LoadLocation(n.Quiet.TimeZone)
	if err != nil {
		return false
	}
	local := at.In(zone)
	minute, from, to := local.Hour()*60+local.Minute(), minutesOf(n.Quiet.From), minutesOf(n.Quiet.To)
	if from < to {
		return minute >= from && minute < to
	}
	return minute >= from || minute < to
}

func minutesOf(hhmm string) int {
	h, _ := strconv.Atoi(hhmm[:2])
	m, _ := strconv.Atoi(hhmm[3:])
	return h*60 + m
}

// POST /api/odyle/notifications saves the account's settings as a whole and tells its open
// dashboards and Windows apps at once.
func notifications(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, affected *[]string) (any, error) {
		raw, err := json.Marshal(b)
		if err != nil {
			return nil, err
		}
		var sent notificationSettings
		if json.Unmarshal(raw, &sent) != nil {
			return nil, badRequest("Notification settings must be an object of channels, leadMinutes, kinds, capTicks and quiet.")
		}
		record, err := app.FindRecordById("users", user.Id)
		if err != nil {
			return nil, err
		}
		had := notificationsOf(record)
		sent = sent.keeping(had)
		// Before the count: a page still listing a deleted character's pairs is not over the limit.
		if sent.Affordable, err = ownPairs(app, user.Id, sent.Affordable, had.Affordable); err != nil {
			return nil, err
		}
		checked, err := checkNotifications(sent)
		if err != nil {
			return nil, err
		}
		record.Set("notifications", checked)
		// An alert turned off is forgotten, so turned on again it starts over.
		record.Set("alertsTold", keptAlerts(toldOf(record), checked))
		if err := app.Save(record); err != nil {
			return nil, err
		}
		checked.Saved = true
		changes(app).user(app, user.Id, func(n *userNews) { n.notifications = &checked })
		return map[string]any{"notifications": checked}, nil
	})
}
