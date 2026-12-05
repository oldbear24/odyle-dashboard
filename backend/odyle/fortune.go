package odyle

import (
	"crypto/rand"
	"encoding/json"
	"math"
	"math/big"
	"slices"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"
)

// The Wheel of Fortune (2.0.0, the page /fortune): a tarot reading that can win a deck colour
// (deckcolors.go). It replaced the slot machine. A reading lays 5 different cards of the 78,
// upright, into five positions (past, present, challenge, advice, future), each weighing in with
// its card's fortune score (-2 to 2). The weighted score gives a chance (chanceOf), and a fate roll
// of its own decides whether the reading wins: then one deck colour from a pool shared by every
// rarity, which never holds a colour the player owns. Everything is rolled here with crypto/rand.
//
// Readings are earned, never bought, and carry over (users.spins, the slot machine's column): one
// a day for each character the reader reads (fortuneRules.PerCharacter), and more from
// achievements. There are no free daily readings. The last readings of each account are kept
// (fortune_readings, readingsKept), so every reading can be checked again from its record.

// tarotCard is a card of the deck as src/fortune/deck.json lists it: its picture's file name and
// its fortune score.
type tarotCard struct {
	File  string
	Score int64
}

// tarotDeck is src/fortune/deck.json in index order (fortune_test.go checks they agree): the 22
// major arcana, then cups, swords, wands and pentacles, ace to king.
var tarotDeck = [78]tarotCard{
	{"00-the-fool", 1}, {"01-the-magician", 1}, {"02-the-high-priestess", 0},
	{"03-the-empress", 2}, {"04-the-emperor", 1}, {"05-the-hierophant", 0},
	{"06-the-lovers", 1}, {"07-the-chariot", 1}, {"08-the-strength", 1},
	{"09-the-hermit", 0}, {"10-wheel-of-fortune", 1}, {"11-justice", 0},
	{"12-the-hanged-man", 0}, {"13-death", 0}, {"14-temperance", 1},
	{"15-the-devil", -2}, {"16-the-tower", -2}, {"17-the-star", 2},
	{"18-the-moon", -1}, {"19-the-sun", 2}, {"20-judgment", 1},
	{"21-the-world", 2}, {"ace-of-cups", 2}, {"two-of-cups", 1},
	{"three-of-cups", 2}, {"four-of-cups", -1}, {"five-of-cups", -1},
	{"six-of-cups", 1}, {"seven-of-cups", -1}, {"eight-of-cups", 0},
	{"nine-of-cups", 2}, {"ten-of-cups", 2}, {"page-of-cups", 1},
	{"knight-of-cups", 1}, {"queen-of-cups", 1}, {"king-of-cups", 1},
	{"ace-of-swords", 1}, {"two-of-swords", -1}, {"three-of-swords", -2},
	{"four-of-swords", 0}, {"five-of-swords", -1}, {"six-of-swords", 0},
	{"seven-of-swords", -1}, {"eight-of-swords", -1}, {"nine-of-swords", -2},
	{"ten-of-swords", -2}, {"page-of-swords", 0}, {"knight-of-swords", 0},
	{"queen-of-swords", 0}, {"king-of-swords", 1}, {"ace-of-wands", 1},
	{"two-of-wands", 1}, {"three-of-wands", 1}, {"four-of-wands", 2},
	{"five-of-wands", -1}, {"six-of-wands", 2}, {"seven-of-wands", 0},
	{"eight-of-wands", 1}, {"nine-of-wands", 0}, {"ten-of-wands", -1},
	{"page-of-wands", 1}, {"knight-of-wands", 0}, {"queen-of-wands", 1},
	{"king-of-wands", 1}, {"ace-of-pentacles", 1}, {"two-of-pentacles", 0},
	{"three-of-pentacles", 1}, {"four-of-pentacles", -1}, {"five-of-pentacles", -2},
	{"six-of-pentacles", 1}, {"seven-of-pentacles", 0}, {"eight-of-pentacles", 1},
	{"nine-of-pentacles", 2}, {"ten-of-pentacles", 2}, {"page-of-pentacles", 1},
	{"knight-of-pentacles", 0}, {"queen-of-pentacles", 1}, {"king-of-pentacles", 2},
}

// readingPositions are a reading's positions in the order it lays its cards.
var readingPositions = []string{"past", "present", "challenge", "advice", "future"}

// readingsKept is how many of its last readings an account keeps; older ones are deleted as new
// ones come. historyShown is how many the page lists.
const readingsKept, historyShown = 200, 30

// random is a uniform whole number in [0, limit), from crypto/rand (big.Int rejects what would
// bias it, so no modulo bias). crypto/rand does not fail since Go 1.24; should it, nothing is
// rolled at all.
func random(limit int64) int64 {
	n, err := rand.Int(rand.Reader, big.NewInt(limit))
	if err != nil {
		panic(err)
	}
	return n.Int64()
}

// drawCards draws 5 different cards of the 78, a partial Fisher-Yates shuffle: each card is
// equally likely in each position.
func drawCards() [5]int {
	order := [len(tarotDeck)]int{}
	for i := range order {
		order[i] = i
	}
	var out [5]int
	for i := range out {
		j := i + int(random(int64(len(order)-i)))
		order[i], order[j] = order[j], order[i]
		out[i] = order[i]
	}
	return out
}

// readingScore is S = Σ weight·score over the positions, from -2 to 2 for weights that make 1.
func readingScore(cards [5]int, w fortuneWeights) float64 {
	s := 0.0
	for i, weight := range w.inOrder() {
		s += weight * float64(tarotDeck[cards[i]].Score)
	}
	return s
}

// baseChance is the chance curve, in %, of a score: 0 at -2, 2.5 at -1, 5 at 0, 18.75 at 1 and
// 40 at 2. It climbs slowly through the bad readings and steeply through the good ones.
func baseChance(s float64) float64 {
	if s <= 0 {
		return 2.5 * (s + 2)
	}
	return 5 + 10*s + 3.75*s*s
}

// chanceOf is the chance in % of a reading of score s: the curve times the multiplier, at most
// 100. The fate roll compares against this exact value; answers round it.
func chanceOf(s, multiplier float64) float64 {
	return math.Min(100, multiplier*baseChance(s))
}

// fateRoll is the fate roll in hundredths of a %, uniform from 0 to 99.99: a reading wins when it
// is below the chance.
func fateRoll() float64 {
	return float64(random(10000)) / 100
}

// prizeChance is a deck colour the Wheel can give and its weight among the pool's.
type prizeChance struct {
	color  deckColor
	weight int64
}

// poolCounts are how many colours of each rarity the Wheel can give at all.
func poolCounts() map[string]int64 {
	out := map[string]int64{}
	for _, c := range deckColors {
		if c.inPool() {
			out[c.Rarity]++
		}
	}
	return out
}

// prizePool is what a reading can win for a player who owns owned: every colour the Wheel gives
// that they do not own, each weighing loot[rarity] / (the colours of its rarity the Wheel gives
// at all). With nothing owned, the rarities come out in the loot's proportions; once a rarity is
// all owned, the others share its weight, so a win never repeats a colour. Weights are whole: a
// rarity's loot weight times lcm/count, lcm the least common multiple of the counts. A rarity
// with loot weight 0 is left out.
func prizePool(owned []string, loot fortuneLoot) []prizeChance {
	counts, lcm := poolCounts(), int64(1)
	for _, n := range counts {
		lcm = lcm / gcd(lcm, n) * n
	}
	out := []prizeChance{}
	for _, c := range deckColors {
		if !c.inPool() || slices.Contains(owned, c.Id) || loot.of(c.Rarity) == 0 {
			continue
		}
		out = append(out, prizeChance{c, loot.of(c.Rarity) * (lcm / counts[c.Rarity])})
	}
	return out
}

func gcd(a, b int64) int64 {
	for b != 0 {
		a, b = b, a%b
	}
	return a
}

// pickPrize picks one colour of a pool that is not empty, by weight.
func pickPrize(pool []prizeChance) deckColor {
	total := int64(0)
	for _, p := range pool {
		total += p.weight
	}
	n := random(total)
	for _, p := range pool {
		if n < p.weight {
			return p.color
		}
		n -= p.weight
	}
	return pool[len(pool)-1].color
}

// grantDailyReading gives the character's account its readings (fortuneRules.PerCharacter) for
// the first accepted reading of the character in a daily period. Single-field updates: the day is
// claimed first in the character's bookkeeping (character_jobs.spinDay, named in the slot
// machine's days), so a character earns them once a day however many readings come.
func grantDailyReading(app core.App, c *Character, at time.Time) error {
	rules := readSettings(app)
	if rules.Fortune.PerCharacter < 1 {
		return nil
	}
	day := spinDay(at, rules.DailyResetHour)
	claimed, err := upsertJobs(app, c.Id, map[string]any{"spinDay": day}, "{{character_jobs}}.[[spinDay]] != excluded.[[spinDay]]")
	if err != nil || !claimed {
		return err
	}
	_, err = app.DB().NewQuery("UPDATE users SET spins = spins + {:n} WHERE id = {:user}").Bind(dbx.Params{"n": rules.Fortune.PerCharacter, "user": c.User()}).Execute()
	return err
}

// spinDay is the daily period a moment belongs to (the game's daily reset, UTC), as a date. The
// name is the slot machine's; achievements count their days by it too.
func spinDay(at time.Time, resetHour int64) string {
	at = at.UTC()
	start := time.Date(at.Year(), at.Month(), at.Day(), int(resetHour), 0, 0, 0, time.UTC)
	if start.After(at) {
		start = start.Add(-24 * time.Hour)
	}
	return start.Format("2006-01-02")
}

// spendReading takes one of the account's readings, in one statement that never takes one it
// does not have, however many readings start at once.
func spendReading(app core.App, userId string) error {
	result, err := app.DB().NewQuery("UPDATE users SET spins = spins - 1 WHERE id = {:id} AND spins > 0").Bind(dbx.Params{"id": userId}).Execute()
	if err != nil {
		return err
	}
	spent, err := result.RowsAffected()
	if err == nil && spent == 0 {
		err = badRequest("No readings left. Every character the reader reads brings one a day, and achievements bring more.")
	}
	return err
}

// keptReading is a reading as its record keeps it and the answers list it.
type keptReading struct {
	Id     string  `json:"id" db:"id"`
	At     string  `json:"at" db:"created"`
	Cards  []int   `json:"cards" db:"-"`
	Score  float64 `json:"score" db:"score"`
	Chance float64 `json:"chance" db:"chance"`
	Roll   float64 `json:"roll" db:"roll"`
	Prize  string  `json:"prize" db:"prize"`
	Raw    string  `json:"-" db:"cards"`
}

// keptReadings are the account's kept readings, newest first, at most limit, as they are kept
// (the export's); the page's are shown().
func keptReadings(app core.App, userId string, limit int) ([]keptReading, error) {
	rows := []keptReading{}
	err := app.DB().NewQuery("SELECT id, created, CAST(cards AS TEXT) AS cards, score, chance, roll, prize FROM fortune_readings WHERE user = {:user} ORDER BY created DESC, rowid DESC LIMIT {:limit}").
		Bind(dbx.Params{"user": userId, "limit": limit}).All(&rows)
	for i := range rows {
		r := &rows[i]
		r.Cards = []int{}
		_ = json.Unmarshal([]byte(r.Raw), &r.Cards)
		if at, err := types.ParseDateTime(r.At); err == nil {
			r.At = isoOf(at)
		}
	}
	return rows, err
}

// shown is the reading as the page shows it: the chance to 2 decimals (readings kept before the
// chance was rounded too) and the score to 3.
func (r keptReading) shown() keptReading {
	r.Chance, r.Score = rounded(r.Chance, 2), rounded(r.Score, 3)
	return r
}

func rounded(v float64, decimals int) float64 {
	scale := math.Pow(10, float64(decimals))
	return math.Round(v*scale) / scale
}

// fortuneStats sum up the account's kept readings: how many, how many won, the average, highest
// and lowest chance, and how often each colour was won.
type fortuneStats struct {
	Total   int64        `json:"total" db:"total"`
	Wins    int64        `json:"wins" db:"wins"`
	Average float64      `json:"average" db:"average"`
	Highest float64      `json:"highest" db:"highest"`
	Lowest  float64      `json:"lowest" db:"lowest"`
	Prizes  []prizeCount `json:"prizes" db:"-"`
}

type prizeCount struct {
	Id string `json:"id" db:"id"`
	N  int64  `json:"n" db:"n"`
}

func statsOf(app core.App, userId string) (fortuneStats, error) {
	s := fortuneStats{}
	params := dbx.Params{"user": userId}
	if err := app.DB().NewQuery("SELECT COUNT(*) AS total, COALESCE(SUM(prize != ''), 0) AS wins, COALESCE(AVG(chance), 0) AS average, COALESCE(MAX(chance), 0) AS highest, COALESCE(MIN(chance), 0) AS lowest FROM fortune_readings WHERE user = {:user}").Bind(params).One(&s); err != nil {
		return s, err
	}
	s.Average, s.Highest, s.Lowest = rounded(s.Average, 2), rounded(s.Highest, 2), rounded(s.Lowest, 2)
	s.Prizes = []prizeCount{}
	err := app.DB().NewQuery("SELECT prize AS id, COUNT(*) AS n FROM fortune_readings WHERE user = {:user} AND prize != '' GROUP BY prize ORDER BY n DESC, prize").Bind(params).All(&s.Prizes)
	return s, err
}

// fortuneState is what the card reading page shows: the account's readings and deck, the
// catalog, the rules, its stats and its last readings.
func fortuneState(app core.App, userId string) (map[string]any, error) {
	user, err := app.FindRecordById("users", userId)
	if err != nil {
		return nil, err
	}
	rules := readSettings(app).Fortune
	stats, err := statsOf(app, userId)
	if err != nil {
		return nil, err
	}
	history, err := keptReadings(app, userId, historyShown)
	if err != nil {
		return nil, err
	}
	for i := range history {
		history[i] = history[i].shown()
	}
	return map[string]any{"readings": user.GetInt("spins"), "perCharacter": rules.PerCharacter, "deck": deckOf(user), "catalog": deckColors,
		"rules": map[string]any{"weights": rules.Weights, "multiplier": rules.Multiplier, "loot": rules.Loot}, "stats": stats, "history": history}, nil
}

// POST /api/odyle/fortune { found? }: the account's readings, deck and history. found (the page
// opened from the easter egg) reaches the secret lucky-find; what it gives comes with the answer.
func fortune(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, _ *[]string) (any, error) {
		if b.isTrue("found") {
			achieved(app, user.Id, func(p *progress) { p.Counts["slots"] = 1 }, false)
		}
		return fortuneState(app, user.Id)
	})
}

// POST /api/odyle/fortune-read: one reading. It is refused before anything is spent when the
// pool is empty, then spends a reading, draws, rolls, gives a won colour and keeps the record,
// all in one transaction.
func fortuneRead(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, _ body, _ *[]string) (any, error) {
		user, err := app.FindRecordById("users", user.Id)
		if err != nil {
			return nil, err
		}
		if user.GetInt("spins") <= 0 {
			return nil, badRequest("No readings left. Every character the reader reads brings one a day, and achievements bring more.")
		}
		rules, d := readSettings(app).Fortune, deckOf(user)
		pool := prizePool(d.Owned, rules.Loot)
		if len(pool) == 0 {
			return nil, badRequest("There is no deck colour left for you to win. Your readings wait for new ones.")
		}
		if err := spendReading(app, user.Id); err != nil {
			return nil, err
		}
		cards := drawCards()
		score := readingScore(cards, rules.Weights)
		// The chance as the page shows it, to 2 decimals like the roll, so a win never reads as a
		// roll equal to the chance.
		chance := rounded(chanceOf(score, rules.Multiplier), 2)
		roll := fateRoll()
		prize := deckColor{}
		if roll < chance {
			prize = pickPrize(pool)
			d.Owned = append(d.Owned, prize.Id)
			if err := saveDeck(app, user.Id, d); err != nil {
				return nil, err
			}
		}
		record, err := newRecord(app, "fortune_readings")
		if err != nil {
			return nil, err
		}
		record.Set("user", user.Id)
		record.Set("cards", cards[:])
		record.Set("score", score)
		record.Set("chance", chance)
		record.Set("roll", roll)
		record.Set("prize", prize.Id)
		if err := app.Save(record); err != nil {
			return nil, err
		}
		if _, err := app.DB().NewQuery("DELETE FROM fortune_readings WHERE user = {:user} AND id NOT IN (SELECT id FROM fortune_readings WHERE user = {:user} ORDER BY created DESC, rowid DESC LIMIT {:kept})").
			Bind(dbx.Params{"user": user.Id, "kept": readingsKept}).Execute(); err != nil {
			return nil, err
		}
		// A legendary colour is the secret jackpot (achievements.go); what it gives comes with the answer.
		if prize.Rarity == "legendary" {
			achieved(app, user.Id, func(p *progress) { p.Counts["legendary"]++ }, false)
		}
		out, err := fortuneState(app, user.Id)
		if err != nil {
			return nil, err
		}
		out["reading"] = map[string]any{"id": record.Id, "at": isoOf(record.GetDateTime("created")), "cards": cards[:], "score": rounded(score, 3),
			"chance": rounded(chance, 2), "roll": roll, "win": prize.Id != "", "prize": prize.Id}
		return out, nil
	})
}

// POST /api/odyle/fortune-wear { kind, id } or { custom?: { line, accent }, customOn? }: wears an
// owned colour on a part of the deck ("" for its default), or sets and turns on or off the custom
// colours. The account's rooms show the new look.
func fortuneWear(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, affected *[]string) (any, error) {
		user, err := app.FindRecordById("users", user.Id)
		if err != nil {
			return nil, err
		}
		d := deckOf(user)
		switch {
		case b.has("kind"):
			part, _ := b.text("kind")
			id, given := b.text("id")
			err = d.wearColor(part, id, given)
		case b.has("custom") || b.has("customOn"):
			err = d.wearCustom(b)
		default:
			err = badRequest("Choose the face, the pattern, the line, the accent or the main frame.")
		}
		if err != nil {
			return nil, err
		}
		if err := saveDeck(app, user.Id, d); err != nil {
			return nil, err
		}
		rooms, err := roomsFor(app, user.Id)
		if err != nil {
			return nil, err
		}
		*affected = append(*affected, rooms...)
		return fortuneState(app, user.Id)
	})
}
