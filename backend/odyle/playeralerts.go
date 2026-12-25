package odyle

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The alerts a player chooses under Account & data → Notifications (#277), all off until turned on:
//
//   - affordable: one of its characters has enough Odyle for a dungeon it picked for it;
//   - kinds.short: its character for a run is forecast to be short of the run's cost at the start;
//   - kinds.entries: weekly entries are left entryHours before the weekly reset.
//
// The odyle-player-alerts job (every five minutes, two minutes and more away from the hour's
// regeneration tick, which a live reader needs a moment to send) looks only at the accounts that
// turned one on. What was told is kept in users.alertsTold (key → state), written before the alert
// goes out, so neither a restart nor a repeated reading tells it twice. Alerts go to the owner
// alone, like cap alerts: on the account's topic and by Web Push, never to a room or a Discord
// channel. In quiet hours the job keeps looking (Odyle spent then arms an alert again) but tells
// and marks nothing, so what is still true comes after them. Only the warning of entries, which is of
// no use after the reset, comes before them when they last until it.
//
// Odyle between readings is the Odyle clock's estimate. Without its rules, a reading of the last 30
// days with the game's two numbers, or a settled cap, nothing is said of the character.

// affordPair is a character and the dungeon it is watched for.
type affordPair struct {
	Character string `json:"character"`
	Dungeon   string `json:"dungeon"`
}

// playerAlertsEvery is how often the job looks (jobs.go).
const playerAlertsEvery = 5 * time.Minute

// affordPairs is how many an account may choose; entryHoursMost how long before a reset the
// warning of unused entries may come.
const (
	affordPairs    = 20
	entryHours     = 24
	entryHoursMost = 96
)

// affordAlert: the character has enough for the dungeons, now for the first time since it had less.
type affordAlert struct {
	CharacterId   string          `json:"characterId"`
	CharacterName string          `json:"characterName"`
	Value         int64           `json:"value"`
	Estimate      bool            `json:"estimate"` // false: read from the game now
	Dungeons      []affordDungeon `json:"dungeons"`
}

type affordDungeon struct {
	Name string `json:"name"`
	Cost int64  `json:"cost"`
}

// shortAlert: the player's character for the run is forecast to hold expected of its cost at the
// start, missing short of it. With membershipUntil and cap, the membership ends before the start
// and the forecast counts with that smaller cap from then on.
type shortAlert struct {
	RunId           string `json:"runId"`
	RoomId          string `json:"roomId"`
	Room            string `json:"room"`
	Dungeon         string `json:"dungeon"`
	StartsAt        string `json:"startsAt"`
	CharacterId     string `json:"characterId"`
	CharacterName   string `json:"characterName"`
	Cost            int64  `json:"cost"`
	Expected        int64  `json:"expected"`
	Missing         int64  `json:"missing"`
	MembershipUntil string `json:"membershipUntil,omitempty"`
	Cap             int64  `json:"cap,omitempty"`
}

// entryAlert: the weekly entries left on a server, its own once and those of the characters there.
type entryAlert struct {
	Server  string      `json:"server"`
	Region  string      `json:"region"`
	ResetAt string      `json:"resetAt"`
	Entries []entryLeft `json:"entries"`
}

type entryLeft struct {
	Name          string `json:"name"` // as in countNames
	Left          int64  `json:"left"`
	CharacterId   string `json:"characterId,omitempty"` // for the character's own entries
	CharacterName string `json:"characterName,omitempty"`
}

// odylePool is a character's Odyle at a moment and how it goes on: the natural pool, items' Odyle,
// the cap and, when the membership ends later, the smaller cap from then on.
type odylePool struct {
	at              time.Time
	base, bonus     int64
	limit, tick     int64
	least           int64
	membershipEnds  time.Time // zero: no end ahead that changes the cap
	membershipEnded bool      // advance passed it
	live            bool
}

func (p *odylePool) total() int64 { return p.base + p.bonus }

// poolNow is where a character's Odyle stands: as read while it plays live, else by the Odyle
// clock. ok is false when that cannot be said.
func poolNow(e readyEntry, rules clockRules, membershipUntil, at time.Time) (p odylePool, ok bool) {
	from, read := parseDate(e.LastReadingAt)
	caps := capsFor(e.AnsweredCap, e.NaturalMax, rules.Caps)
	if rules.Paused || len(rules.TickHours) == 0 || len(caps) != 1 || !e.Confirmed || !read || at.Sub(from) > capAlertsFor || e.Base == nil || e.Bonus == nil {
		return odylePool{}, false
	}
	p = odylePool{at: at, base: *e.Base, bonus: *e.Bonus, limit: caps[0], tick: tickFor(e.RegenTick, rules), least: caps[0], live: readyState(e, at) == "live"}
	if !p.live {
		p.base = projectBase(p.base, int64(len(clockTicks(from, at, rules.TickHours, 60*8))), p.tick, p.limit)
	}
	if len(rules.Caps) > 0 && rules.Caps[0] < p.limit && !membershipUntil.IsZero() {
		p.least = rules.Caps[0]
		if membershipUntil.After(at) {
			p.membershipEnds = membershipUntil
		} else {
			p.limit = p.least // the odyle-membership job switches the account in a moment
		}
	}
	return p, true
}

// advance regenerates the pool up to and including a moment. At the same moment the cap changes
// first, then the tick comes (as in src/planner.js walk).
func (p *odylePool) advance(until time.Time, hours []int64) {
	endBy := func(at time.Time) {
		if !p.membershipEnds.IsZero() && !p.membershipEnds.After(at) {
			p.limit, p.membershipEnded = p.least, true
		}
	}
	for _, tick := range clockTicks(p.at, until, hours, 60*8) {
		endBy(tick)
		p.base = projectBase(p.base, 1, p.tick, p.limit)
	}
	endBy(until)
	p.at = until
}

// openRuns are the runs that still need their cube (src/planner.js openRuns): a spend of the cost
// by a character it may take, from shortly before the start to an hour after, paid for it, and each
// spend pays for one run, the earliest first. Runs and spends come oldest first.
func openRuns(runs []plannerRun, spends []plannerSpend, at time.Time) []plannerRun {
	left, out := slices.Clone(spends), []plannerRun{}
	for _, r := range runs {
		start, ok := parseDate(r.StartsAt)
		if !ok {
			continue
		}
		paid := slices.IndexFunc(left, func(s plannerSpend) bool {
			spent := timeOf(s.At)
			return s.Amount == r.Cost && !spent.Before(start.Add(-runSpendWindow)) && !spent.After(start.Add(plannerRunLength)) &&
				(len(r.Characters) == 0 || slices.Contains(r.Characters, s.Character))
		})
		if paid >= 0 {
			left = slices.Delete(left, paid, paid+1)
		} else if start.Add(plannerRunLength).After(at) {
			out = append(out, r)
		}
	}
	return out
}

// certainRuns are the runs that surely take a character of the account, by character, in the order
// given: the account has a place, and picked the character or shares no other in the room (as
// src/planner.js runsOf counts them). Several shared and none picked say nothing of which one comes.
func certainRuns(runs []plannerRun) map[string][]plannerRun {
	taking := map[string][]plannerRun{}
	for _, r := range runs {
		if !r.Waiting && len(r.Characters) == 1 {
			taking[r.Characters[0]] = append(taking[r.Characters[0]], r)
		}
	}
	return taking
}

// runForecast is what a character is expected to hold before a run, after its earlier ones.
type runForecast struct {
	run  plannerRun
	pool odylePool
}

// forecastRuns walks a character's runs in time order, each covered one taking its cost from the
// natural pool first; a run the Odyle does not cover opens no cube (src/planner.js walk).
func forecastRuns(p odylePool, runs []plannerRun, hours []int64) []runForecast {
	out := make([]runForecast, len(runs))
	for i, r := range runs {
		if start := timeOf(r.StartsAt); start.After(p.at) {
			p.advance(start, hours)
		}
		out[i] = runForecast{r, p}
		if p.total() >= r.Cost {
			natural := min(p.base, r.Cost)
			p.base -= natural
			p.bonus -= r.Cost - natural
		}
	}
	return out
}

// playerAlerts is the odyle-player-alerts job.
func playerAlerts(app core.App) (result, error) {
	rules, at, out := loadSettings(app), time.Now(), result{}
	accounts := []struct {
		Id string `db:"id"`
	}{}
	if err := app.DB().NewQuery("SELECT id FROM users WHERE json_extract(notifications, '$.kinds.short') = 1 OR json_extract(notifications, '$.kinds.entries') = 1 OR json_array_length(notifications, '$.affordable') > 0").All(&accounts); err != nil {
		return out, err
	}
	for _, row := range accounts {
		user, err := app.FindRecordById("users", row.Id)
		if err != nil {
			continue
		}
		if err := alertPlayer(app, user, rules, at, &out); err != nil {
			out.fail(err.Error())
		}
	}
	return out, nil
}

// alertPlayer tells one account what is due, once.
func alertPlayer(app core.App, user *core.Record, rules settings, at time.Time, out *result) error {
	n := notificationsOf(user)
	reset := weekStart(at, rules.DailyResetHour, rules.WeeklyResetDay).AddDate(0, 0, 7)
	entriesDue := *n.Kinds.Entries && (reset.Sub(at) <= time.Duration(*n.EntryHours)*time.Hour || n.lastLook(at, reset))
	odyle := (*n.Kinds.Short || len(n.Affordable) > 0) && !rules.Clock.Paused
	if !odyle && !entriesDue {
		return nil
	}
	characters, err := charactersWhere(app, "user = {:user}", dbx.Params{"user": user.Id})
	if err != nil {
		return err
	}
	a := &alerting{app: app, user: user, rules: rules, at: at, n: n, quiet: n.quietAt(at), characters: characters, before: toldOf(user)}
	a.told = keptAlerts(a.before, n)
	if odyle {
		a.pools = map[string]odylePool{}
		for _, c := range characters {
			present(app, c)
			if p, ok := poolNow(entryOf(c, user.Id, ""), rules.Clock, user.GetDateTime("membershipUntil").Time(), at); ok {
				a.pools[c.Id] = p
			}
		}
		a.affordable()
		if err := a.short(); err != nil {
			return err
		}
	}
	if entriesDue {
		if err := a.entries(reset); err != nil {
			return err
		}
	}
	// Marked first, with only this field: a delivery that fails is not repeated every five minutes.
	if !maps.Equal(a.before, a.told) {
		raw, err := json.Marshal(a.told)
		if err != nil {
			return err
		}
		if _, err := app.DB().NewQuery("UPDATE users SET alertsTold = {:told} WHERE id = {:id}").Bind(dbx.Params{"told": string(raw), "id": user.Id}).Execute(); err != nil {
			return err
		}
	}
	for _, send := range a.sends {
		send()
		out.Done++
	}
	return nil
}

// How long before quiet hours the job looks for lastLook: half an hour rather than one look, so that
// a restart in that minute does not cost the week's warning. What was told keeps it to one.
const lastLooks = 30 * time.Minute

// lastLook says whether this is one of the job's last looks before quiet hours that last until the
// reset: the warning of unused entries then comes now, ahead of the hours chosen, or never.
func (n notificationSettings) lastLook(at, reset time.Time) bool {
	// Quiet hours are less than a day (an hour more when the clock repeats one), so an earlier look
	// has another one after them.
	if reset.Sub(at) > 25*time.Hour || n.quietAt(at) {
		return false
	}
	next := at.Add(playerAlertsEvery)
	for next.Before(reset) && !n.quietAt(next) {
		if next = next.Add(playerAlertsEvery); next.Sub(at) > lastLooks {
			return false
		}
	}
	if !next.Before(reset) {
		return false
	}
	for ; next.Before(reset); next = next.Add(playerAlertsEvery) {
		if !n.quietAt(next) {
			return false
		}
	}
	return true
}

// alerting is one account's turn of the job: told is what stands after it, sends what goes out.
type alerting struct {
	app          core.App
	user         *core.Record
	rules        settings
	at           time.Time
	n            notificationSettings
	quiet        bool
	characters   []*Character
	pools        map[string]odylePool // of the characters something can be said of
	before, told map[string]string
	sends        []func()
}

// The keys of users.alertsTold start with the alert they belong to.
const affordKey, runKey, entryKey = "afford|", "run|", "entries|"

func (p affordPair) key() string { return affordKey + p.Character + "|" + dungeonKey(p.Dungeon) }

// toldOf is what an account was told last, by key.
func toldOf(user *core.Record) map[string]string {
	told := map[string]string{}
	if json.Unmarshal([]byte(user.GetString("alertsTold")), &told) != nil || told == nil {
		return map[string]string{}
	}
	return told
}

// keptAlerts drops what was told of alerts the settings no longer ask for, so one turned on again
// starts over.
func keptAlerts(told map[string]string, n notificationSettings) map[string]string {
	chosen := map[string]bool{}
	for _, p := range n.Affordable {
		chosen[p.key()] = true
	}
	kept := maps.Clone(told)
	maps.DeleteFunc(kept, func(key, _ string) bool {
		switch {
		case strings.HasPrefix(key, affordKey):
			return !chosen[key]
		case strings.HasPrefix(key, runKey):
			return !*n.Kinds.Short
		case strings.HasPrefix(key, entryKey):
			return !*n.Kinds.Entries
		}
		return true
	})
	return kept
}

// affordable tells of each character that has enough for a dungeon again. The first look at a pair
// only notes where it stands, so choosing one the character can already afford tells nothing.
func (a *alerting) affordable() {
	for _, c := range a.characters {
		pool, known := a.pools[c.Id]
		if !known {
			continue
		}
		alert := affordAlert{CharacterId: c.Id, CharacterName: c.Name(), Value: pool.total(), Estimate: !pool.live}
		for _, pair := range a.n.Affordable {
			cost, listed := catalogCost(a.rules, pair.Dungeon)
			if pair.Character != c.Id || !listed {
				continue
			}
			key := pair.key()
			switch state, seen := a.told[key]; {
			case pool.total() < cost:
				a.told[key] = "below"
			case !seen:
				a.told[key] = "enough"
			case state == "below" && !a.quiet:
				a.told[key] = "enough"
				alert.Dungeons = append(alert.Dungeons, affordDungeon{pair.Dungeon, cost})
			}
		}
		if len(alert.Dungeons) > 0 {
			a.sends = append(a.sends, func() {
				changes(a.app).user(a.app, a.user.Id, func(news *userNews) { news.affordAlerts = append(news.affordAlerts, alert) })
				pushAffordAlert(a.app, a.user, a.n, alert)
			})
		}
	}
}

// short tells of the runs a character surely taken (certainRuns) is forecast to be short for: once
// for a start, dungeon and character, and again after the shortfall went away and came back. The
// character's earlier runs count against a later one, as in the planner.
func (a *alerting) short() error {
	if !*a.n.Kinds.Short {
		return nil
	}
	runs, err := plannerRuns(a.app, a.rules, a.user.Id, a.at)
	if err != nil {
		return err
	}
	spends, err := plannerSpends(a.app, a.user.Id, a.at)
	if err != nil {
		return err
	}
	// Runs over or cancelled are forgotten.
	maps.DeleteFunc(a.told, func(key, _ string) bool {
		id, isRun := strings.CutPrefix(key, runKey)
		return isRun && !slices.ContainsFunc(runs, func(r plannerRun) bool { return r.Id == id })
	})
	taking := certainRuns(openRuns(runs, spends, a.at))
	for _, c := range a.characters {
		pool, known := a.pools[c.Id]
		if !known {
			continue
		}
		for _, f := range forecastRuns(pool, taking[c.Id], a.rules.Clock.TickHours) {
			r := f.run
			if !timeOf(r.StartsAt).After(a.at) {
				continue
			}
			key, situation := runKey+r.Id, r.StartsAt+"|"+c.Id+"|"+dungeonKey(r.Dungeon)
			if f.pool.total() >= r.Cost {
				delete(a.told, key)
				continue
			}
			if a.told[key] == situation || a.quiet {
				continue
			}
			a.told[key] = situation
			alert := shortAlert{RunId: r.Id, RoomId: r.RoomId, Room: r.Room, Dungeon: r.Dungeon, StartsAt: r.StartsAt, CharacterId: c.Id, CharacterName: c.Name(),
				Cost: r.Cost, Expected: f.pool.total(), Missing: r.Cost - f.pool.total()}
			if f.pool.membershipEnded {
				alert.MembershipUntil, alert.Cap = iso(f.pool.membershipEnds), f.pool.least
			}
			a.sends = append(a.sends, func() {
				changes(a.app).user(a.app, a.user.Id, func(news *userNews) { news.shortAlerts = append(news.shortAlerts, alert) })
				pushShortAlert(a.app, a.user, a.n, alert)
			})
		}
	}
	return nil
}

// entries warns of the weekly entries left before the reset, one alert a server and reset: its own
// counts once and those of each character there, all that is known at the first look that finds any
// left. A character read later adds no alert, or starting eight alts would bring eight. Only the base counts (tickets from items do not expire), and
// only counts the game showed since the last reset.
func (a *alerting) entries(reset time.Time) error {
	rows, err := a.app.FindAllRecords("server_counts", dbx.HashExp{"user": a.user.Id})
	if err != nil {
		return err
	}
	since, state := reset.AddDate(0, 0, -7), iso(reset)
	// What was told before an earlier reset is over.
	maps.DeleteFunc(a.told, func(key, told string) bool { return strings.HasPrefix(key, entryKey) && told != state })
	servers, alerts := []string{}, map[string]*entryAlert{}
	look := func(server, region string, counts map[string]keyCount, c *Character) {
		for _, kind := range countNames {
			count, read := counts[kind.name]
			if !kind.weekly || kind.server != (c == nil) || !read || count.Base <= 0 || count.lastRead().Before(since) {
				continue
			}
			at := region + "|" + server
			if alerts[at] == nil {
				servers, alerts[at] = append(servers, at), &entryAlert{Server: server, Region: region, ResetAt: state}
			}
			left := entryLeft{Name: kind.name, Left: count.Base}
			if c != nil {
				left.CharacterId, left.CharacterName = c.Id, c.Name()
			}
			alerts[at].Entries = append(alerts[at].Entries, left)
		}
	}
	for _, row := range rows {
		look(row.GetString("server"), row.GetString("region"), countsIn(row, "counts"), nil)
	}
	for _, c := range a.characters {
		look(c.Server(), c.Region(), keysOf(c), c)
	}
	if a.quiet {
		return nil
	}
	for _, server := range servers {
		if a.told[entryKey+server] != "" {
			continue
		}
		a.told[entryKey+server] = state
		alert := *alerts[server]
		a.sends = append(a.sends, func() {
			changes(a.app).user(a.app, a.user.Id, func(news *userNews) { news.entryAlerts = append(news.entryAlerts, alert) })
			pushEntryAlert(a.app, a.user, a.n, alert)
		})
	}
	return nil
}

// ownPairs keeps the pairs of the account's own characters, in the catalog's spelling of the
// dungeons. A pair the account had stays when its dungeon went off the list (it tells nothing, and
// the page shows it so that the player can remove it); a new one needs a listed dungeon.
func ownPairs(app core.App, user string, pairs, had []affordPair) ([]affordPair, error) {
	if len(pairs) == 0 {
		return pairs, nil
	}
	owned, err := charactersWhere(app, "user = {:user}", dbx.Params{"user": user})
	if err != nil {
		return nil, err
	}
	out := []affordPair{}
	for _, p := range pairs {
		name, err := catalogName(app, p.Dungeon)
		if err != nil {
			return nil, err
		}
		if !slices.ContainsFunc(owned, func(c *Character) bool { return c.Id == p.Character }) {
			continue
		}
		if name != nil {
			p.Dungeon = name.dungeon
		} else if !slices.ContainsFunc(had, func(h affordPair) bool { return h.key() == p.key() }) {
			return nil, badRequest("Choose a dungeon from the list.")
		}
		out = append(out, p)
	}
	return out, nil
}

// watchAffordable drops a deleted character's pairs from its account's settings.
func watchAffordable(app core.App) {
	app.OnRecordAfterDeleteSuccess("characters").BindFunc(func(e *core.RecordEvent) error {
		if err := forgetPairs(e.App, e.Record.GetString("user"), e.Record.Id); err != nil {
			warn(e.App, "Odyle could not forget a character's dungeon alerts", "error", err.Error())
		}
		return e.Next()
	})
}

func forgetPairs(app core.App, account, character string) error {
	return app.RunInTransaction(func(app core.App) error {
		user, err := app.FindRecordById("users", account)
		if err != nil {
			return nil // deleted with its account
		}
		n := notificationsOf(user)
		had := len(n.Affordable)
		n.Affordable = slices.DeleteFunc(n.Affordable, func(p affordPair) bool { return p.Character == character })
		if len(n.Affordable) == had {
			return nil
		}
		raw, err := json.Marshal(n)
		if err != nil {
			return err
		}
		told, err := json.Marshal(keptAlerts(toldOf(user), n))
		if err != nil {
			return err
		}
		if _, err := app.DB().NewQuery("UPDATE users SET notifications = {:n}, alertsTold = {:told} WHERE id = {:id}").Bind(dbx.Params{"n": string(raw), "told": string(told), "id": account}).Execute(); err != nil {
			return err
		}
		changes(app).user(app, account, func(news *userNews) { news.notifications = &n })
		return nil
	})
}

// alertChoices is what the account page offers for affordable: the account's characters and the
// catalog's dungeons with what a cube of each costs.
func alertChoices(app core.App, user string, rules settings) (map[string]any, error) {
	owned, err := charactersWhere(app, "user = {:user}", dbx.Params{"user": user})
	if err != nil {
		return nil, err
	}
	characters, dungeons := []any{}, []any{}
	for _, c := range owned {
		characters = append(characters, map[string]any{"id": c.Id, "characterName": c.Name(), "server": c.Server(), "main": c.GetBool("main")})
	}
	for _, d := range rules.Dungeons {
		dungeons = append(dungeons, affordDungeon{d.Name, runCost(rules, d.Name)})
	}
	return map[string]any{"characters": characters, "dungeons": dungeons}, nil
}

// The alerts by Web Push when the account wants that (push.go).
var (
	pushAffordAlert = func(core.App, *core.Record, notificationSettings, affordAlert) {}
	pushShortAlert  = func(core.App, *core.Record, notificationSettings, shortAlert) {}
	pushEntryAlert  = func(core.App, *core.Record, notificationSettings, entryAlert) {}
)
