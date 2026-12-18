package odyle

import (
	"cmp"
	"math"
	"slices"
	"sort"
	"sync"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Combat power that the gear does not give. PLAYNC's info page lists a few characters with far
// more combat power than their item level allows: 397,228 at item level 861, three Gladiators at
// exactly 393,117 (23 Nov 2026), three Spiritmasters at exactly 405,617 with item levels from
// 1,734 to 2,768 wearing +5 Unique gear (18 Dec 2026). PLAYNC's pages give no other combat power,
// so the armory shows theirs on their profiles but leaves them out of the top players (ranks.go),
// the Upgrade tab's comparisons (upgrades.go) and the AI's list of the strongest (armoryaitools.go).
//
// What is odd is told against the class's power curve: the combat power its characters usually
// have at each item level, from every character of the class the armory knows. Sorted by item
// level, they are cut into curveBins bins of curveBinLeast characters at least, and each bin's
// median item level and median combat power make a point; a point is never below the one before,
// and between points the curve runs straight on a log-log scale, past its ends as from its first
// point to its last (combat power grows a little faster than item level: some 64 per item level
// at 1,700 and 80 at 3,800). Medians of many leave
// the odd few no say. A character whose combat power is more than oddPower times the curve's at
// its item level is odd; the legitimate strongest stay well within it. A class the armory knows
// fewer than curveLeast characters with an item level of has no curve, and none of it is odd.
//
// The curve is the same for every list of the class, whoever asks and whichever region, so a
// character is odd everywhere or nowhere, and it is worked out at most every curveKeep, kept in
// server memory, so a list reads its rows once, the strongest first, until it has enough.

const (
	oddPower      = 1.5              // combat power past the curve's this many times is odd
	curveLeast    = 20               // characters with an item level a class needs for a curve
	curveBins     = 40               // points of a curve at most
	curveBinLeast = 25               // characters per point at least
	curveKeep     = 30 * time.Minute // a class's curve is worked out again after
)

// powerLevel is a character's combat power and item level as PLAYNC's pages list them.
type powerLevel struct {
	CombatPower int64 `db:"combatPower"`
	ItemLevel   int64 `db:"itemLevel"`
}

// curvePoint is a point of a power curve: an item level and the combat power usual at it.
type curvePoint struct {
	level, power float64
}

// powerCurve is the combat power a class's characters usually have by item level, its points by
// item level (rising) and combat power (never falling). nil is no curve: nothing is odd.
type powerCurve struct {
	points []curvePoint
}

// newPowerCurve works out the power curve of a class's characters; nil with fewer than
// curveLeast of them with an item level and combat power.
func newPowerCurve(group []powerLevel) *powerCurve {
	known := make([]powerLevel, 0, len(group))
	for _, p := range group {
		if p.ItemLevel > 0 && p.CombatPower > 0 {
			known = append(known, p)
		}
	}
	if len(known) < curveLeast {
		return nil
	}
	slices.SortFunc(known, func(a, b powerLevel) int {
		return cmp.Or(cmp.Compare(a.ItemLevel, b.ItemLevel), cmp.Compare(a.CombatPower, b.CombatPower))
	})
	size := max(curveBinLeast, (len(known)+curveBins-1)/curveBins)
	bins := max(1, len(known)/size)
	points := make([]curvePoint, 0, bins)
	for b := range bins {
		bin := known[b*len(known)/bins : (b+1)*len(known)/bins]
		powers := make([]int64, len(bin))
		for i, p := range bin {
			powers[i] = p.CombatPower
		}
		level, power := float64(bin[len(bin)/2].ItemLevel), float64(median(powers))
		if n := len(points); n > 0 {
			power = max(power, points[n-1].power)
			if level <= points[n-1].level {
				points[n-1].power = power
				continue
			}
		}
		points = append(points, curvePoint{level, power})
	}
	return &powerCurve{points: points}
}

// usual is the combat power the curve gives at an item level: between two points straight on a
// log-log scale, and before the first or past the last on as it runs from the first to the last
// (with one point, as much per item level).
func (c *powerCurve) usual(level float64) float64 {
	first, last := c.points[0], c.points[len(c.points)-1]
	slope := 1.0
	if last.level > first.level {
		slope = math.Log(last.power/first.power) / math.Log(last.level/first.level)
	}
	switch {
	case level <= first.level:
		return first.power * math.Pow(level/first.level, slope)
	case level >= last.level:
		return last.power * math.Pow(level/last.level, slope)
	}
	i := sort.Search(len(c.points), func(i int) bool { return c.points[i].level >= level })
	a, b := c.points[i-1], c.points[i]
	return a.power * math.Pow(b.power/a.power, math.Log(level/a.level)/math.Log(b.level/a.level))
}

// odd is whether a character's combat power is past what its item level gives: more than
// oddPower times the curve's at its item level. Without a curve, an item level or combat power,
// none is.
func (c *powerCurve) odd(p powerLevel) bool {
	if c == nil || p.ItemLevel <= 0 || p.CombatPower <= 0 {
		return false
	}
	return float64(p.CombatPower) > oddPower*c.usual(float64(p.ItemLevel))
}

// readPowerCurve works out the power curve of a class from every character of it the armory
// shows (armory_ranks, hidden ones left out).
func readPowerCurve(app core.App, class string) (*powerCurve, error) {
	group := []powerLevel{}
	if err := app.DB().NewQuery("SELECT combatPower, itemLevel FROM armory_ranks WHERE class = {:class} AND hidden = FALSE AND itemLevel > 0 AND combatPower > 0").
		Bind(dbx.Params{"class": class}).All(&group); err != nil {
		return nil, err
	}
	return newPowerCurve(group), nil
}

// powerCurves keeps each class's power curve for curveKeep, worked out once however many ask for
// it meanwhile. A class without one (too few characters, or none: any name can be asked for) is
// not kept, so the classes kept are those the armory knows.
type powerCurves struct {
	mu   sync.Mutex
	kept map[string]*curveEntry
}

type curveEntry struct {
	once  sync.Once
	curve *powerCurve
	err   error
	at    time.Time
}

func newPowerCurves() *powerCurves {
	return &powerCurves{kept: map[string]*curveEntry{}}
}

// of is the power curve of a class, nil for none.
func (c *powerCurves) of(app core.App, class string) (*powerCurve, error) {
	c.mu.Lock()
	entry := c.kept[class]
	if entry == nil || !entry.at.IsZero() && time.Since(entry.at) >= curveKeep {
		entry = &curveEntry{}
		c.kept[class] = entry
	}
	c.mu.Unlock()
	entry.once.Do(func() {
		curve, err := (*powerCurve)(nil), unavailable("Many lookups at the moment. Try again in a minute.") // what those waiting hear should it panic
		defer func() {
			c.mu.Lock()
			entry.curve, entry.err, entry.at = curve, err, time.Now()
			if (curve == nil || err != nil) && c.kept[class] == entry {
				delete(c.kept, class)
			}
			c.mu.Unlock()
		}()
		curve, err = readPowerCurve(app, class)
	})
	c.mu.Lock()
	defer c.mu.Unlock()
	return entry.curve, entry.err
}
