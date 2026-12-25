package odyle

import (
	"encoding/json"
	"math"
	"os"
	"reflect"
	"slices"
	"testing"
	"time"
)

// The server runs the cases of tests/run-vectors.json it has the rules for, like the dashboard
// (tests/unit/runvectors.test.mjs) and the Windows app (tests/Odyle.Core.Checks/SharedCaseChecks.cs):
// what a run costs, the Odyle clock as cap alerts and run readiness use it, who can claim a cube,
// who waits for a place, and the planner's forecasts as the alert of a shortfall makes them
// (playeralerts.go): which runs count, what the character holds before each and what is missing.

type vectorCharacter struct {
	readyEntry
	Parts       *storedParts `json:"parts"`
	RegenTick   int64        `json:"regenTick"`
	NaturalMax  int64        `json:"naturalMax"`
	AnsweredCap int64        `json:"answeredCap"`
}

// entry is the character as the readiness rules see it (roomsEntries).
func (c vectorCharacter) entry(user, role string) readyEntry {
	e := c.readyEntry
	e.User, e.Role, e.Sharing = user, role, true
	e.RegenTick, e.NaturalMax, e.AnsweredCap = c.RegenTick, c.NaturalMax, c.AnsweredCap
	if c.Parts != nil {
		e.Base, e.Bonus = c.Parts.Base, c.Parts.Bonus
	}
	return e
}

type vectorSeats struct {
	Party   []string `json:"party"`
	Waiting []string `json:"waiting"`
}

type vectorPlaces struct {
	Dungeon   string      `json:"dungeon"`
	PartySize int64       `json:"partySize"`
	Attendees []string    `json:"attendees"`
	Expect    vectorSeats `json:"expect"`
}

type vectorRow struct {
	User      string  `json:"user"`
	Character *string `json:"character"`
	Picked    bool    `json:"picked"`
	State     string  `json:"state"`
	Observed  struct {
		Value *int64 `json:"value"`
		Cubes int64  `json:"cubes"`
	} `json:"observed"`
	Estimated struct {
		Value  *int64 `json:"value"`
		Cubes  int64  `json:"cubes"`
		Claims bool   `json:"claims"`
	} `json:"estimated"`
}

// vectorCase is what every case has: its name and why a client leaves it out.
type vectorCase struct {
	Name string            `json:"name"`
	Skip map[string]string `json:"skip"`
}

func (c vectorCase) run(t *testing.T, check func(t *testing.T)) {
	t.Run(c.Name, func(t *testing.T) {
		if why := c.Skip["server"]; why != "" {
			t.Skip(why)
		}
		check(t)
	})
}

type runVectors struct {
	Costs []struct {
		vectorCase
		OdylePerCube int64          `json:"odylePerCube"`
		Catalog      []dungeonEntry `json:"catalog"`
		Dungeon      string         `json:"dungeon"`
		Expect       struct {
			Cost        int64 `json:"cost"`
			Unconfirmed bool  `json:"unconfirmed"`
		} `json:"expect"`
	} `json:"costs"`
	Clock []struct {
		vectorCase
		Now       string          `json:"now"`
		Clock     clockRules      `json:"clock"`
		Character vectorCharacter `json:"character"`
		Expect    *struct {
			Cap       int64 `json:"cap"`
			Settled   bool  `json:"settled"`
			Tick      int64 `json:"tick"`
			Estimated struct {
				Base  int64 `json:"base"`
				Total int64 `json:"total"`
				Full  bool  `json:"full"`
				Fills []struct {
					At string `json:"at"`
				} `json:"fills"`
			} `json:"estimated"`
		} `json:"expect"`
	} `json:"clock"`
	Runs []struct {
		vectorCase
		Now          string     `json:"now"`
		Account      string     `json:"account"`
		OdylePerCube int64      `json:"odylePerCube"`
		Clock        clockRules `json:"clock"`
		Snapshot     struct {
			Members []struct {
				User       string            `json:"user"`
				Role       string            `json:"role"`
				Characters []vectorCharacter `json:"characters"`
			} `json:"members"`
			Catalog []dungeonEntry `json:"catalog"`
			Runs    []plannedRun   `json:"runs"`
		} `json:"snapshot"`
		Expect struct {
			vectorSeats
			Cost    int64       `json:"cost"`
			Account string      `json:"account"`
			Rows    []vectorRow `json:"rows"`
			Claim   int         `json:"claim"`
			Of      int         `json:"of"`
		} `json:"expect"`
	} `json:"runs"`
	Promotions []struct {
		vectorCase
		Before vectorPlaces `json:"before"`
		After  vectorPlaces `json:"after"`
	} `json:"promotions"`
	Forecasts []struct {
		vectorCase
		Now             string          `json:"now"`
		Target          string          `json:"target"`
		Clock           clockRules      `json:"clock"`
		MembershipUntil string          `json:"membershipUntil"`
		Reserve         int64           `json:"reserve"`
		Runs            []plannerRun    `json:"runs"`
		Character       vectorCharacter `json:"character"`
		Expect          struct {
			Counted   []string `json:"counted"`
			Estimated struct {
				Total   int64   `json:"total"`
				Usable  int64   `json:"usable"`
				Limit   *string `json:"limit"`
				Unspent struct {
					vectorEnd
					Shortfall *vectorShort `json:"shortfall"`
				} `json:"unspent"`
				Spent vectorEnd `json:"spent"`
			} `json:"estimated"`
		} `json:"expect"`
	} `json:"forecasts"`
}

// vectorEnd is where a forecast stands at its target: the balance, and what a full pool lost.
type vectorEnd struct {
	Balance int64 `json:"balance"`
	Lost    int64 `json:"lost"`
}

// vectorShort is the first run, or the reserve, a forecast does not cover.
type vectorShort struct {
	By      string `json:"by"`
	Missing int64  `json:"missing"`
}

func TestRunsAndTheClockRunTheSharedCases(t *testing.T) {
	raw, err := os.ReadFile("../../tests/run-vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var vectors runVectors
	if err := json.Unmarshal(raw, &vectors); err != nil {
		t.Fatal(err)
	}
	if len(vectors.Costs) == 0 || len(vectors.Clock) == 0 || len(vectors.Runs) == 0 || len(vectors.Promotions) == 0 || len(vectors.Forecasts) == 0 {
		t.Fatalf("%d costs, %d clock, %d runs, %d promotions, %d forecasts", len(vectors.Costs), len(vectors.Clock), len(vectors.Runs), len(vectors.Promotions), len(vectors.Forecasts))
	}
	app := newTestApp(t)
	// A run as the server keeps it: attendees and picks by membership ("m-" and the account).
	planned := func(t *testing.T, dungeon, startsAt string, attendees []string, picks map[string]string) *Run {
		t.Helper()
		r, err := newAs[Run](app, "room_runs")
		if err != nil {
			t.Fatal(err)
		}
		members, byMember := []string{}, map[string]string{}
		for _, user := range attendees {
			members = append(members, "m-"+user)
		}
		for user, character := range picks {
			byMember["m-"+user] = character
		}
		r.SetDungeon(dungeon)
		r.Set("startsAt", startsAt)
		r.SetAttendees(members)
		r.Set("picks", byMember)
		return r
	}
	accounts := func(members []string) []string {
		out := []string{}
		for _, m := range members {
			out = append(out, m[len("m-"):])
		}
		return out
	}
	seats := func(rules settings, r *Run) vectorSeats {
		party, waiting := runParty(rules, r)
		return vectorSeats{accounts(party), accounts(waiting)}
	}

	for _, c := range vectors.Costs {
		c.run(t, func(t *testing.T) {
			rules := settings{OdylePerCube: c.OdylePerCube, Dungeons: c.Catalog}
			if cost, unconfirmed := runCost(rules, c.Dungeon), unconfirmedCost(rules, c.Dungeon); cost != c.Expect.Cost || unconfirmed != c.Expect.Unconfirmed {
				t.Errorf("cost %d unconfirmed %v, want %+v", cost, unconfirmed, c.Expect)
			}
		})
	}

	for _, c := range vectors.Clock {
		c.run(t, func(t *testing.T) {
			now := mustTime(t, c.Now)
			value := valueAt(c.Character.entry("anna", "reporter"), now, now, c.Clock)
			if c.Expect == nil {
				if value != c.Character.Value {
					t.Errorf("value %d without an estimate, want the saved %d", value, c.Character.Value)
				}
			} else if value != c.Expect.Estimated.Total {
				t.Errorf("value %d, want %d", value, c.Expect.Estimated.Total)
			}
			// The cap alert's view, asked for however far the cap is. The job stops before it while
			// the clock is paused (capAlerts).
			if c.Clock.Paused {
				return
			}
			ch, err := newAs[Character](app, "characters")
			if err != nil {
				t.Fatal(err)
			}
			ch.Set("parts", c.Character.Parts)
			ch.Set("lastReadingAt", c.Character.LastReadingAt)
			ch.Set("regenTick", c.Character.RegenTick)
			ch.Set("naturalMax", c.Character.NaturalMax)
			ch.Set("answeredCap", c.Character.AnsweredCap)
			state, got := capState(ch, c.Clock, math.MaxInt64, time.Time{}, now)
			if c.Expect == nil {
				if state != "" {
					t.Errorf("cap state %q without an estimate", state)
				}
				return
			}
			want := capAlert{State: "soon", Base: c.Expect.Estimated.Base, Cap: c.Expect.Cap, Settled: c.Expect.Settled, Tick: c.Expect.Tick}
			if c.Expect.Estimated.Full {
				want.State = "full"
			} else {
				want.At = c.Expect.Estimated.Fills[0].At
			}
			if got.CharacterId, got.CharacterName = "", ""; got != want {
				t.Errorf("clock %+v, want %+v", got, want)
			}
		})
	}

	for _, c := range vectors.Runs {
		c.run(t, func(t *testing.T) {
			now, sent, rules := mustTime(t, c.Now), c.Snapshot.Runs[0], settings{OdylePerCube: c.OdylePerCube, Dungeons: c.Snapshot.Catalog, Clock: c.Clock}
			entries, users := []readyEntry{}, map[string]string{}
			for _, m := range c.Snapshot.Members {
				users["m-"+m.User] = m.User
				for _, ch := range m.Characters {
					entries = append(entries, ch.entry(m.User, m.Role))
				}
				if len(m.Characters) == 0 {
					entries = append(entries, readyEntry{User: m.User, Role: m.Role})
				}
			}
			r, cost := planned(t, sent.Dungeon, sent.StartsAt, sent.Attendees, sent.Picks), runCost(rules, sent.Dungeon)
			if cost != c.Expect.Cost {
				t.Errorf("cost %d, want %d", cost, c.Expect.Cost)
			}
			got := seats(rules, r)
			if !reflect.DeepEqual(got, c.Expect.vectorSeats) || slices.Contains(got.Waiting, c.Account) != (c.Expect.Account == "waiting") {
				t.Errorf("seats %v, want %v with %s %s", got, c.Expect.vectorSeats, c.Account, c.Expect.Account)
			}
			start, ok := parseDate(sent.StartsAt)
			if !ok {
				t.Fatalf("start %q", sent.StartsAt)
			}
			if start.Before(now) {
				start = now
			}
			rows := []vectorRow{}
			for _, user := range got.Party {
				rows = append(rows, rowOf(user, entries, sent.Picks[user], start, now, cost, c.Clock))
			}
			if g, w := asJSON(t, rows), asJSON(t, c.Expect.Rows); g != w {
				t.Errorf("rows\n%s\nwant\n%s", g, w)
			}
			party, _ := runParty(rules, r)
			if claim, of := runClaims(r, party, entries, users, now, cost, c.Clock); claim != c.Expect.Claim || of != c.Expect.Of {
				t.Errorf("%d of %d can claim, want %d of %d", claim, of, c.Expect.Claim, c.Expect.Of)
			}
		})
	}

	for _, c := range vectors.Promotions {
		c.run(t, func(t *testing.T) {
			for _, p := range []vectorPlaces{c.Before, c.After} {
				rules := settings{OdylePerCube: 40, Dungeons: []dungeonEntry{{Name: p.Dungeon, PartySize: p.PartySize}}}
				if got := seats(rules, planned(t, p.Dungeon, "", p.Attendees, nil)); !reflect.DeepEqual(got, p.Expect) {
					t.Errorf("seats of %v: %v, want %v", p.Attendees, got, p.Expect)
				}
			}
		})
	}

	for _, c := range vectors.Forecasts {
		c.run(t, func(t *testing.T) {
			now, target := mustTime(t, c.Now), mustTime(t, c.Target)
			until, _ := parseDate(c.MembershipUntil)
			pool, ok := poolNow(c.Character.entry("anna", "reporter"), c.Clock, until, now)
			if !ok {
				t.Fatal("no forecast")
			}
			runs, counted := certainRuns(openRuns(c.Runs, nil, now))[c.Character.ID], []string{}
			for _, r := range runs {
				counted = append(counted, r.Id)
			}
			if !slices.Equal(counted, c.Expect.Counted) {
				t.Errorf("counted %v, want %v", counted, c.Expect.Counted)
			}
			want := c.Expect.Estimated
			if pool.total() != want.Total {
				t.Errorf("total %d, want %d", pool.total(), want.Total)
			}
			// The forecast after spending some now, natural Odyle first; the target is a last run
			// that needs the reserve. What was lost is what the ticks brought and did not stay.
			after := func(spend int64) (vectorEnd, *vectorShort) {
				p := pool
				natural := min(p.base, spend)
				p.base -= natural
				p.bonus -= spend - natural
				var short *vectorShort
				taken, end := int64(0), vectorEnd{}
				for _, f := range forecastRuns(p, append(slices.Clone(runs), plannerRun{Id: "reserve", StartsAt: c.Target, Cost: c.Reserve}), c.Clock.TickHours) {
					end.Balance = f.pool.total()
					if missing := f.run.Cost - end.Balance; missing > 0 {
						if short == nil {
							short = &vectorShort{f.run.Id, missing}
						}
					} else if f.run.Id != "reserve" {
						taken += f.run.Cost
					}
				}
				ticks := int64(len(clockTicks(now, target, c.Clock.TickHours, 60*8)))
				end.Lost = ticks*p.tick - (end.Balance + taken - p.total())
				return end, short
			}
			if end, short := after(0); end != want.Unspent.vectorEnd || asJSON(t, short) != asJSON(t, want.Unspent.Shortfall) {
				t.Errorf("nothing spent: %+v short %s, want %+v", end, asJSON(t, short), want.Unspent)
			}
			if end, short := after(want.Usable); end != want.Spent || (short != nil) != (want.Unspent.Shortfall != nil) {
				t.Errorf("%d spent: %+v short %s, want %+v", want.Usable, end, asJSON(t, short), want.Spent)
			}
			// One more leaves the limit short.
			if want.Limit != nil {
				if _, short := after(want.Usable + 1); short == nil || short.By != *want.Limit {
					t.Errorf("%d spent: short %s, want %s", want.Usable+1, asJSON(t, short), *want.Limit)
				}
			} else if want.Usable != want.Total {
				t.Errorf("no limit at %d of %d", want.Usable, want.Total)
			}
		})
	}
}

// rowOf is one player of a run as the shared cases tell it, by the rules runClaims counts with.
func rowOf(user string, entries []readyEntry, pick string, start, now time.Time, cost int64, rules clockRules) vectorRow {
	row := vectorRow{User: user, State: "unknown"}
	c := broughtBy(user, entries, now, pick)
	if c == nil {
		return row
	}
	later := valueAt(*c, start, now, rules)
	row.Character, row.Picked, row.State = &c.ID, pick != "" && c.ID == pick, readyState(*c, now)
	row.Observed.Value, row.Observed.Cubes = &c.Value, c.Value/cost
	row.Estimated.Value, row.Estimated.Cubes, row.Estimated.Claims = &later, later/cost, later >= cost
	return row
}
