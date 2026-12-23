package odyle

import (
	"slices"
	"sort"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The Odyle planner (/planner, src/planner.js): how much a character can spend now and still
// cover the runs its player goes to and a reserve by a date. The server only lists the account's
// own runs with their cost and the characters they may take, and the cubes its readers saw it
// take lately; the page works the forecast out, and what the player types there (the date, the
// reserve, a scenario) never leaves the browser.

// plannerRunLength is how long after its start a run still needs its cube, unless a reader saw it
// spent (src/planner.js runLength, and what the calendar and the maintenance note count a run as).
const plannerRunLength = time.Hour

// plannerRun is a run the account goes to. Characters are the account's own that may take it: the
// one picked for it (Picked), else those shared in its room. Waiting: beyond the dungeon's party
// size, waiting for a place.
type plannerRun struct {
	Id          string   `json:"id"`
	RoomId      string   `json:"roomId"`
	Room        string   `json:"room"`
	Dungeon     string   `json:"dungeon"`
	StartsAt    string   `json:"startsAt"`
	Cost        int64    `json:"cost"`
	Unconfirmed bool     `json:"unconfirmed"`
	Picked      bool     `json:"picked"`
	Characters  []string `json:"characters"`
	Waiting     bool     `json:"waiting"`
}

// plannerSpend is a spend the reader named, so a run whose cube is taken is not counted again.
type plannerSpend struct {
	Character string `db:"character" json:"character"`
	Amount    int64  `db:"amount" json:"amount"`
	At        string `db:"at" json:"at"`
}

// plannerRuns lists the runs the account goes to up to 60 days ahead, across its rooms, soonest
// first, and those over since the spends plannerSpends lists may have paid for them: the page gives
// each spend to one run, so one of a run that is over never counts for the next.
func plannerRuns(app core.App, rules settings, userId string, at time.Time) ([]plannerRun, error) {
	out := []plannerRun{}
	memberships, err := membershipsWhere(app, "user = {:user}", dbx.Params{"user": userId})
	if err != nil || len(memberships) == 0 {
		return out, err
	}
	if err := loadShares(app, memberships); err != nil {
		return nil, err
	}
	mine := map[string]*Member{}
	for _, m := range memberships {
		mine[m.Room()] = m
	}
	rooms, err := roomsByID(app, pluck(memberships, (*Member).Room))
	if err != nil {
		return nil, err
	}
	found, err := app.FindAllRecords("room_runs", dbx.In("room", anys(pluck(memberships, (*Member).Room))...),
		dbx.NewExp("startsAt > {:since} AND startsAt <= {:until}", dbx.Params{"since": stamp(at.Add(-2*plannerRunLength - runSpendWindow)), "until": stamp(at.AddDate(0, 0, 60))}))
	if err != nil {
		return nil, err
	}
	for _, r := range views[Run](found) {
		m, room := mine[r.Room()], rooms[r.Room()]
		if m == nil || room == nil || !slices.Contains(r.Attendees(), m.Id) {
			continue
		}
		_, queue := runParty(rules, r)
		characters := slices.Clone(m.Shared(app))
		// A pick counts while its character is still shared in the room (roomRuns).
		pick := r.Picks()[m.Id]
		picked := pick != "" && slices.Contains(characters, pick)
		if picked {
			characters = []string{pick}
		}
		if characters == nil {
			characters = []string{}
		}
		out = append(out, plannerRun{Id: r.Id, RoomId: r.Room(), Room: room.Name(), Dungeon: r.Dungeon(), StartsAt: r.StartsAt(),
			Cost: runCost(rules, r.Dungeon()), Unconfirmed: unconfirmedCost(rules, r.Dungeon()), Picked: picked, Characters: characters, Waiting: slices.Contains(queue, m.Id)})
	}
	sort.SliceStable(out, func(a, b int) bool { return out[a].StartsAt < out[b].StartsAt })
	return out, nil
}

// plannerSpends lists what the readers saw the account's characters spend since the earliest
// moment a run still listed may have been paid at (weekly.go runSpendWindow), oldest first.
func plannerSpends(app core.App, userId string, at time.Time) ([]plannerSpend, error) {
	out := []plannerSpend{}
	owned, err := charactersWhere(app, "user = {:user}", dbx.Params{"user": userId})
	if err != nil || len(owned) == 0 {
		return out, err
	}
	ids := make([]string, len(owned))
	for i, c := range owned {
		ids[i] = c.Id
	}
	params := dbx.Params{"from": stamp(at.Add(-plannerRunLength - runSpendWindow))}
	err = app.DB().NewQuery("SELECT character, ABS(delta) AS amount, created AS at FROM character_readings WHERE " + inCharacters(ids, params) + " AND created >= {:from} AND kind = 'spend' AND delta != 0 ORDER BY created").Bind(params).All(&out)
	return out, err
}

// GET /api/odyle/planner: what the planner's page counts with, for the signed-in account only.
func plannerRoute(e *core.RequestEvent) error {
	return run(e, func() error {
		rules, at := readSettings(e.App), time.Now()
		runs, err := plannerRuns(e.App, rules, e.Auth.Id, at)
		if err != nil {
			return err
		}
		spends, err := plannerSpends(e.App, e.Auth.Id, at)
		if err != nil {
			return err
		}
		return e.JSON(200, map[string]any{
			"runs":            runs,
			"spends":          spends,
			"membershipUntil": membershipEnd(e.Auth),
			"clock":           rules.Clock,
			"resets":          map[string]any{"dailyResetHour": rules.DailyResetHour, "weeklyResetDay": rules.WeeklyResetDay},
			"odylePerCube":    rules.OdylePerCube,
			"serverNow":       now(),
		})
	})
}
