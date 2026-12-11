package odyle

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"slices"
	"sync"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// fortuneBody is card reading rules as a superuser's page sends them.
func fortuneBody(perDay, multiplier float64, weights [5]float64, loot [5]float64) map[string]any {
	w, l := map[string]any{}, map[string]any{}
	for i, position := range readingPositions {
		w[position] = weights[i]
	}
	for i, rarity := range rarities {
		l[rarity] = loot[i]
	}
	return map[string]any{"perCharacter": perDay, "multiplier": multiplier, "weights": w, "loot": l}
}

var defaultWeights, defaultLoot = [5]float64{0.10, 0.20, 0.15, 0.25, 0.30}, [5]float64{50, 30, 15, 4, 1}

// setReadings gives the account n card readings.
func setReadings(t *testing.T, app core.App, userId string, n int) {
	t.Helper()
	if _, err := app.DB().NewQuery("UPDATE users SET spins = {:n} WHERE id = {:id}").Bind(dbx.Params{"n": n, "id": userId}).Execute(); err != nil {
		t.Fatal(err)
	}
}

func readingsOf(t *testing.T, app core.App, userId string) int {
	t.Helper()
	u, err := app.FindRecordById("users", userId)
	if err != nil {
		t.Fatal(err)
	}
	return u.GetInt("spins")
}

// ownAllBut gives the account every colour the Wheel gives but the ones named.
func ownAllBut(t *testing.T, app core.App, userId string, left ...string) {
	t.Helper()
	d := deck{Owned: []string{}, Worn: map[string]string{}}
	for _, c := range deckColors {
		if c.inPool() && !slices.Contains(left, c.Id) {
			d.Owned = append(d.Owned, c.Id)
		}
	}
	if err := saveDeck(app, userId, d); err != nil {
		t.Fatal(err)
	}
}

// The Go table of the deck is the dashboard's src/fortune/deck.json: the same 78 cards in the same
// order, with the same files and fortune scores.
func TestTheDeckAgreesWithTheDashboards(t *testing.T) {
	raw, err := os.ReadFile("../../src/fortune/deck.json")
	if err != nil {
		t.Fatal(err)
	}
	var cards []struct {
		Index int    `json:"index"`
		File  string `json:"file"`
		Score *int64 `json:"fortuneScore"`
	}
	if err := json.Unmarshal(raw, &cards); err != nil {
		t.Fatal(err)
	}
	if len(cards) != len(tarotDeck) || len(tarotDeck) != 78 {
		t.Fatalf("%d cards in deck.json, %d here", len(cards), len(tarotDeck))
	}
	files := map[string]bool{}
	for i, c := range cards {
		if c.Index != i || c.Score == nil || c.File != tarotDeck[i].File || *c.Score != tarotDeck[i].Score {
			t.Errorf("card %d: deck.json %d %q %v, here %+v", i, c.Index, c.File, c.Score, tarotDeck[i])
		}
		if files[tarotDeck[i].File] || tarotDeck[i].Score < -2 || tarotDeck[i].Score > 2 {
			t.Errorf("card %d: %+v twice or out of range", i, tarotDeck[i])
		}
		files[tarotDeck[i].File] = true
	}
}

// A reading draws 5 different cards of the 78.
func TestAReadingDrawsFiveDifferentCards(t *testing.T) {
	seen := map[int]bool{}
	for range 2000 {
		cards := drawCards()
		for i, c := range cards {
			if c < 0 || c >= len(tarotDeck) || slices.Contains(cards[:i], c) {
				t.Fatalf("draw %v", cards)
			}
			seen[c] = true
		}
	}
	if len(seen) != len(tarotDeck) {
		t.Fatalf("2,000 draws laid only %d of the cards", len(seen))
	}
}

// The chance curve: 0 % at the worst score, 5 % at 0 and 40 % at the best, slow through the bad
// readings and steep through the good; the multiplier scales it up to 100 %. The positions weigh
// in as the settings say. (The cap needs a multiplier above the settings' 2.5.)
func TestTheChanceFollowsTheCurveAndTheSettings(t *testing.T) {
	for s, want := range map[float64]float64{-2: 0, -1: 2.5, 0: 5, 1: 18.75, 2: 40} {
		if got := baseChance(s); math.Abs(got-want) > 1e-9 {
			t.Errorf("base(%v) = %v, want %v", s, got, want)
		}
	}
	if chanceOf(2, 2) != 80 || chanceOf(1, 0.5) != 9.375 || chanceOf(2, 2.5) != 100 || chanceOf(2, 3) != 100 {
		t.Fatalf("multiplied: %v %v %v %v", chanceOf(2, 2), chanceOf(1, 0.5), chanceOf(2, 2.5), chanceOf(2, 3))
	}
	// The Empress (2), the Devil (-2), the Fool (1), the High Priestess (0) and the Sun (2).
	cards := [5]int{3, 15, 0, 2, 19}
	if s := readingScore(cards, defaultFortune().Weights); math.Abs(s-0.55) > 1e-9 {
		t.Fatalf("score %v, want 0.55", s)
	}
	app := newTestApp(t)
	if _, err := writeSettings(app, body{"fortune": fortuneBody(1, 2, [5]float64{0, 1, 0, 0, 0}, defaultLoot)}); err != nil {
		t.Fatal(err)
	}
	if s := readingScore(cards, readSettings(app).Fortune.Weights); s != -2 {
		t.Fatalf("only the present counts: %v", s)
	}
}

// 100,000 readings with the real deck and the default rules: the wins come as often as the
// average chance says, and the colours of an empty collection in the loot's proportions.
func TestTheWheelInTheLongRun(t *testing.T) {
	if testing.Short() {
		t.Skip("100,000 readings")
	}
	const n = 100000
	rules := defaultFortune()
	sum, wins := 0.0, 0
	for range n {
		chance := chanceOf(readingScore(drawCards(), rules.Weights), rules.Multiplier)
		sum += chance
		if fateRoll() < chance {
			wins++
		}
	}
	average, rate := sum/n, float64(wins)/n*100
	t.Logf("average chance %.2f %%, win rate %.2f %%", average, rate)
	// The rate's standard deviation is about 0.13 points here.
	if math.Abs(average-rate) > 0.6 {
		t.Fatalf("win rate %.2f %% against an average chance of %.2f %%", rate, average)
	}
	pool, byRarity, loot := prizePool(nil, rules.Loot), map[string]int{}, 0.0
	for _, w := range defaultLoot {
		loot += w
	}
	for range n {
		byRarity[pickPrize(pool).Rarity]++
	}
	for i, rarity := range rarities {
		share, want := float64(byRarity[rarity])/n, defaultLoot[i]/loot
		t.Logf("%s %.2f %% (loot %.2f %%)", rarity, share*100, want*100)
		if math.Abs(share-want) > 0.008 {
			t.Errorf("%s: %.4f of the prizes, want %.4f", rarity, share, want)
		}
	}
}

// A win never repeats a colour: the pool holds only what the player does not own, a rarity they
// own whole gives its weight to the others, a rarity at 0 gives nothing, and the last colour left
// is every win's.
func TestWinsNeverRepeatAColour(t *testing.T) {
	commons := []string{}
	for _, c := range deckColors {
		if c.inPool() && c.Rarity == "common" {
			commons = append(commons, c.Id)
		}
	}
	for _, p := range prizePool(commons, defaultFortune().Loot) {
		if p.color.Rarity == "common" {
			t.Fatalf("%s owned, still in the pool", p.color.Id)
		}
	}
	noEpic := defaultFortune().Loot
	noEpic.Epic = 0
	for _, p := range prizePool(nil, noEpic) {
		if p.color.Rarity == "epic" {
			t.Fatalf("epic turned off, %s in the pool", p.color.Id)
		}
	}
	all := []string{}
	for _, c := range deckColors {
		if c.inPool() && c.Id != "frame-deco" {
			all = append(all, c.Id)
		}
	}
	pool := prizePool(all, defaultFortune().Loot)
	for range 100 {
		if got := pickPrize(pool); got.Id != "frame-deco" {
			t.Fatalf("the last colour left is frame-deco, won %s", got.Id)
		}
	}
	if pool := prizePool(append(all, "frame-deco"), defaultFortune().Loot); len(pool) != 0 {
		t.Fatalf("everything owned, pool %v", pool)
	}
}

// Readings are earned once a day by the account's first character the reader reads, not by each
// of them, and carry over; a reading spends one and is kept, and none is left at 0. The record API never shows the hidden fields.
func TestCardReadingsAreEarnedSpentAndKept(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Reader")
	auth := tokenOf(t, player)
	post := func(action, body string, status int) map[string]any {
		t.Helper()
		return ask(t, app, http.MethodPost, "/api/odyle/"+action, auth, body, status)
	}
	if got := post("fortune", `{}`, 200); got["readings"] != float64(0) || got["perCharacter"] != float64(1) || len(got["catalog"].([]any)) != len(deckColors) ||
		len(got["history"].([]any)) != 0 || got["stats"].(map[string]any)["total"] != float64(0) {
		t.Fatalf("a first visit: %v", got)
	}
	post("fortune-read", `{}`, 400)
	// The first character read in a day earns the account one, however many readings and other
	// characters come that day; the next days one again, on top. Another account earns its own.
	at := time.Now()
	read := func(at time.Time, names ...string) {
		t.Helper()
		for _, name := range names {
			found, err := app.FindFirstRecordByFilter("characters", "user = {:user} && characterName = {:name}", map[string]any{"user": player.Id, "name": name})
			var c *Character
			if err != nil {
				c = viewOf[Character](saved(t, app, "characters", map[string]any{"user": player.Id, "characterName": name, "server": "EU", "region": "GLOBAL_EU", "value": 100, "confirmed": true}))
			} else {
				c = viewOf[Character](found)
			}
			if err := grantDailyReading(app, c.User(), at); err != nil {
				t.Fatal(err)
			}
		}
	}
	read(at, "One", "One", "Two")
	if n := readingsOf(t, app, player.Id); n != 1 {
		t.Fatalf("two characters read today: %d", n)
	}
	other := newUser(t, app, "Other")
	if err := grantDailyReading(app, other.Id, at); err != nil {
		t.Fatal(err)
	}
	if mine, theirs := readingsOf(t, app, player.Id), readingsOf(t, app, other.Id); mine != 1 || theirs != 1 {
		t.Fatalf("another account read today: mine %d, theirs %d", mine, theirs)
	}
	read(at.Add(24*time.Hour), "Two", "One", "Two")
	read(at.Add(48*time.Hour), "Two")
	read(at.Add(72*time.Hour), "One", "Three")
	if n := readingsOf(t, app, player.Id); n != 4 {
		t.Fatalf("one a day for four days: %d", n)
	}
	// Each reading spends one and lays 5 different cards; it wins when the roll is under the chance shown (2 decimals).
	for i := 3; i >= 0; i-- {
		got := post("fortune-read", `{}`, 200)
		r := got["reading"].(map[string]any)
		kept, err := app.FindRecordById("fortune_readings", r["id"].(string))
		if err != nil {
			t.Fatal(err)
		}
		cards := [5]int{}
		if err := json.Unmarshal([]byte(kept.GetString("cards")), &cards); err != nil {
			t.Fatal(err)
		}
		score := readingScore(cards, defaultFortune().Weights)
		chance := rounded(chanceOf(score, 2), 2)
		if got["readings"] != float64(i) || kept.GetFloat("chance") != chance || kept.GetFloat("score") != score || r["chance"] != rounded(chance, 2) ||
			r["win"] != (kept.GetFloat("roll") < chance) || (r["prize"] != "") != r["win"] || r["roll"] != kept.GetFloat("roll") || r["at"] == "" {
			t.Fatalf("reading %d: %v, kept %v (chance %v)", i, got, kept, chance)
		}
	}
	post("fortune-read", `{}`, 400)
	if n := readingsOf(t, app, player.Id); n != 0 {
		t.Fatalf("a refused reading spent: %d", n)
	}
	got := post("fortune", `{}`, 200)
	history, stats := got["history"].([]any), got["stats"].(map[string]any)
	if len(history) != 4 || stats["total"] != float64(4) || stats["highest"].(float64) < stats["lowest"].(float64) ||
		history[0].(map[string]any)["at"].(string) < history[3].(map[string]any)["at"].(string) {
		t.Fatalf("history %v, stats %v", history, stats)
	}
	wins, prizes := 0, 0.0
	for _, h := range history {
		if h.(map[string]any)["prize"] != "" {
			wins++
		}
	}
	for _, p := range stats["prizes"].([]any) {
		prizes += p.(map[string]any)["n"].(float64)
	}
	if stats["wins"] != float64(wins) || prizes != float64(wins) || len(anyStrings(got["deck"].(map[string]any)["owned"])) != len(deckParts)+wins {
		t.Fatalf("%d wins: stats %v, deck %v", wins, stats, got["deck"])
	}
	// No readings a day.
	if _, err := writeSettings(app, body{"fortune": fortuneBody(0, 2, defaultWeights, defaultLoot)}); err != nil {
		t.Fatal(err)
	}
	read(at.Add(96*time.Hour), "One")
	if n := readingsOf(t, app, player.Id); n != 0 {
		t.Fatalf("a character read earned a reading turned off: %d", n)
	}
	if self := ask(t, app, http.MethodGet, "/api/collections/users/records/"+player.Id, auth, "", 200); self["spins"] != nil || self["deck"] != nil || self["readingDay"] != nil {
		t.Fatalf("hidden fields answered: %v", self)
	}
	ask(t, app, http.MethodGet, "/api/collections/fortune_readings/records", auth, "", 403)
}

// The last colour left is every win's; a legendary one is the secret jackpot, whose readings come
// with the answer; then the pool is empty and a reading is refused without spending one.
func TestTheLastColourIsWonOnceAndThenReadingsWait(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Collector")
	auth := tokenOf(t, player)
	if _, err := writeSettings(app, body{"fortune": fortuneBody(1, 2.5, defaultWeights, defaultLoot)}); err != nil {
		t.Fatal(err)
	}
	ownAllBut(t, app, player.Id, "main-black")
	setReadings(t, app, player.Id, 400)
	var won map[string]any
	before := float64(400)
	for won == nil {
		got := ask(t, app, http.MethodPost, "/api/odyle/fortune-read", auth, `{}`, 200)
		if r := got["reading"].(map[string]any); r["win"] == true {
			if r["prize"] != "main-black" {
				t.Fatalf("won %v, the only colour left is main-black", r["prize"])
			}
			won = got
		} else if got["readings"] == float64(0) {
			t.Fatal("400 readings without a win")
		} else {
			before = got["readings"].(float64)
		}
	}
	if owned := anyStrings(won["deck"].(map[string]any)["owned"]); !slices.Contains(owned, "main-black") || won["readings"] != before-1+3 {
		t.Fatalf("the jackpot's 3 readings did not come with the answer: %v readings (%v before), owned %v", won["readings"], before, owned)
	}
	if p, _ := progressNow(t, app, player.Id); p.Counts["legendary"] != 1 || p.Unlocked["jackpot"] == "" {
		t.Fatalf("the jackpot: %v", p)
	}
	left := readingsOf(t, app, player.Id)
	ask(t, app, http.MethodPost, "/api/odyle/fortune-read", auth, `{}`, 400)
	if readingsOf(t, app, player.Id) != left {
		t.Fatal("a reading refused for an empty pool was spent")
	}
}

// An account keeps its last 200 readings; the stats count those.
func TestAnAccountKeepsItsLast200Readings(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Veteran")
	start := time.Now().Add(-1000 * time.Hour)
	for i := range readingsKept + 5 {
		if _, err := app.DB().NewQuery("INSERT INTO fortune_readings (id, user, cards, score, chance, roll, prize, created) VALUES ({:id}, {:user}, '[0,1,2,3,4]', 0, {:chance}, 50, '', {:created})").
			Bind(dbx.Params{"id": fmt.Sprintf("old%012d", i), "user": player.Id, "chance": i, "created": stamp(start.Add(time.Duration(i) * time.Hour))}).Execute(); err != nil {
			t.Fatal(err)
		}
	}
	setReadings(t, app, player.Id, 1)
	got := ask(t, app, http.MethodPost, "/api/odyle/fortune-read", tokenOf(t, player), `{}`, 200)
	var kept int
	if err := app.DB().NewQuery("SELECT COUNT(*) FROM fortune_readings WHERE user = {:user}").Bind(dbx.Params{"user": player.Id}).Row(&kept); err != nil {
		t.Fatal(err)
	}
	if _, err := app.FindRecordById("fortune_readings", "old000000000006"); kept != readingsKept || err != nil {
		t.Fatalf("%d kept, the oldest kept one: %v", kept, err)
	}
	if _, err := app.FindRecordById("fortune_readings", "old000000000005"); err == nil {
		t.Fatal("an older one kept")
	}
	stats, history := got["stats"].(map[string]any), got["history"].([]any)
	if stats["total"] != float64(readingsKept) || stats["highest"] != float64(readingsKept+4) || len(history) != historyShown || history[0].(map[string]any)["id"] != got["reading"].(map[string]any)["id"] {
		t.Fatalf("stats %v, %d in the history", stats, len(history))
	}
	if export := ask(t, app, http.MethodGet, "/api/odyle/export", tokenOf(t, player), "", 200)["fortune"].(map[string]any); len(export["history"].([]any)) != readingsKept || export["readings"] != float64(0) {
		t.Fatalf("export: %d readings, %v left", len(export["history"].([]any)), export["readings"])
	}
}

// Readings started at once never spend more than the account has.
func TestReadingsNeverGoBelowZero(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Clicker")
	setReadings(t, app, player.Id, 3)
	var wg sync.WaitGroup
	var mu sync.Mutex
	spent := 0
	for range 10 {
		wg.Go(func() {
			if app.RunInTransaction(func(tx core.App) error { return spendReading(tx, player.Id) }) == nil {
				mu.Lock()
				spent++
				mu.Unlock()
			}
		})
	}
	wg.Wait()
	if n := readingsOf(t, app, player.Id); spent != 3 || n != 0 {
		t.Fatalf("%d spent, %d left", spent, n)
	}
}

// A player wears only won colours they own, each on its part, and any line and accent (2.7.0): a
// named one or a #rrggbb, without owning anything. Rooms see the deck while it wears more than the
// defaults.
func TestWearingTakesOwnedColoursAndFreeLinesAndRoomsSeeThem(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Wearer")
	room := saved(t, app, "party_rooms", map[string]any{"owner": player.Id, "name": "Parlour", "cost": 40})
	saved(t, app, "room_members", map[string]any{"room": room.Id, "user": player.Id, "role": "owner"})
	auth := tokenOf(t, player)
	wear := func(body string, status int) map[string]any {
		t.Helper()
		return ask(t, app, http.MethodPost, "/api/odyle/fortune-wear", auth, body, status)
	}
	look := func() map[string]any {
		t.Helper()
		members := ask(t, app, http.MethodGet, "/api/odyle/snapshot/"+room.Id, auth, "", 200)["members"].([]any)
		d, _ := members[0].(map[string]any)["deck"].(map[string]any)
		return d
	}
	if d := look(); d != nil {
		t.Fatalf("the defaults sent: %v", d)
	}
	if err := saveDeck(app, player.Id, deck{Owned: []string{"face-night", "frame-deco"}}); err != nil {
		t.Fatal(err)
	}
	for _, refused := range []string{`{"kind":"face","id":"face-pearl"}`, `{"kind":"face","id":"line-gold"}`, `{"kind":"hat","id":"face-night"}`, `{"kind":"face"}`, `{"kind":"face","id":7}`, `{}`,
		`{"kind":"frame","id":"frame-royal"}`, `{"kind":"texture","id":"frame-deco"}`, `{"kind":"line","id":"#12345"}`, `{"kind":"line","id":"red"}`, `{"kind":"line","id":"accent-gold"}`,
		`{"kind":"accent","id":"frame-deco"}`, `{"kind":"accent"}`, `{"custom":{"line":"#a1b2c3","accent":"#0f0f0f"},"customOn":true}`} {
		wear(refused, 400)
	}
	got := wear(`{"kind":"face","id":"face-night"}`, 200)
	if worn := got["deck"].(map[string]any)["worn"].(map[string]any); worn["face"] != "face-night" || worn["line"] != "line-ink" || worn["frame"] != "frame-plain" {
		t.Fatalf("worn %v", worn)
	}
	wear(`{"kind":"frame","id":"frame-deco"}`, 200)
	wear(`{"kind":"line","id":"#A1B2C3"}`, 200)
	got = wear(`{"kind":"accent","id":"accent-ember"}`, 200)
	if worn := got["deck"].(map[string]any)["worn"].(map[string]any); worn["line"] != "#a1b2c3" || worn["accent"] != "accent-ember" {
		t.Fatalf("free colours worn %v", worn)
	}
	if d := look(); d["face"] != "face-night" || d["frame"] != "frame-deco" || d["line"] != "#a1b2c3" || d["accent"] != "accent-ember" || d["texture"] != "texture-none" {
		t.Fatalf("the room sees %v", d)
	}
	// Taken off again: the defaults, which rooms are not sent.
	for _, part := range []string{"face", "frame", "line", "accent"} {
		wear(`{"kind":"`+part+`","id":""}`, 200)
	}
	if d := look(); d != nil {
		t.Fatalf("back to the defaults, the room sees %v", d)
	}
	// A player who won nothing colours the line and accent all the same.
	other := tokenOf(t, newUser(t, app, "Plain"))
	ask(t, app, http.MethodPost, "/api/odyle/fortune-wear", other, `{"kind":"line","id":"#a1b2c3"}`, 200)
	ask(t, app, http.MethodPost, "/api/odyle/fortune-wear", other, `{"kind":"accent","id":"accent-starlight"}`, 200)
}

// Card patterns (2.4.0) are a part like the others: worn when owned, on their own part only, and
// shown to rooms. A deck kept from before them wears none.
func TestPatternsAreWornLikeColours(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Patterned")
	room := saved(t, app, "party_rooms", map[string]any{"owner": player.Id, "name": "Parlour", "cost": 40})
	saved(t, app, "room_members", map[string]any{"room": room.Id, "user": player.Id, "role": "owner"})
	auth := tokenOf(t, player)
	// As 2.0.0 to 2.3.x kept it: four parts.
	old := `{"owned":["face-ivory","line-ink","accent-gold","main-gold","pattern-wheel"],"worn":{"face":"face-ivory","line":"line-ink","accent":"accent-gold","main":"main-gold"},"custom":null,"customOn":false}`
	if _, err := app.DB().NewQuery("UPDATE users SET deck = {:deck} WHERE id = {:id}").Bind(dbx.Params{"deck": old, "id": player.Id}).Execute(); err != nil {
		t.Fatal(err)
	}
	state := ask(t, app, http.MethodPost, "/api/odyle/fortune", auth, `{}`, 200)
	d := state["deck"].(map[string]any)
	if worn := d["worn"].(map[string]any); worn["pattern"] != "pattern-none" || !slices.Contains(anyStrings(d["owned"]), "pattern-none") {
		t.Fatalf("an old deck wears %v and owns %v", worn, d["owned"])
	}
	kinds := map[string]int{}
	for _, c := range state["catalog"].([]any) {
		kinds[c.(map[string]any)["kind"].(string)]++
	}
	if kinds["pattern"] != 34 {
		t.Fatalf("catalogue kinds %v", kinds)
	}
	for _, refused := range []string{`{"kind":"pattern","id":"pattern-astrolabe"}`, `{"kind":"face","id":"pattern-wheel"}`, `{"kind":"pattern","id":"face-ivory"}`} {
		ask(t, app, http.MethodPost, "/api/odyle/fortune-wear", auth, refused, 400)
	}
	ask(t, app, http.MethodPost, "/api/odyle/fortune-wear", auth, `{"kind":"pattern","id":"pattern-wheel"}`, 200)
	members := ask(t, app, http.MethodGet, "/api/odyle/snapshot/"+room.Id, auth, "", 200)["members"].([]any)
	if seen, _ := members[0].(map[string]any)["deck"].(map[string]any); seen["pattern"] != "pattern-wheel" || seen["face"] != "face-ivory" {
		t.Fatalf("the room sees %v", seen)
	}
	ask(t, app, http.MethodPost, "/api/odyle/fortune-wear", auth, `{"kind":"pattern","id":""}`, 200)
	members = ask(t, app, http.MethodGet, "/api/odyle/snapshot/"+room.Id, auth, "", 200)["members"].([]any)
	if seen := members[0].(map[string]any)["deck"]; seen != nil {
		t.Fatalf("back to no pattern, the room sees %v", seen)
	}
}

// The card reading rules check out before they are saved.
func TestCardReadingRulesAreChecked(t *testing.T) {
	app := newTestApp(t)
	for _, wrong := range []any{
		"generous",
		fortuneBody(11, 2, defaultWeights, defaultLoot),
		fortuneBody(1, 0.4, defaultWeights, defaultLoot),
		fortuneBody(1, 2.6, defaultWeights, defaultLoot),
		fortuneBody(1, 2, [5]float64{0.1, 0.2, 0.15, 0.25, 0.31}, defaultLoot),
		fortuneBody(1, 2, [5]float64{-0.1, 0.3, 0.15, 0.35, 0.3}, defaultLoot),
		fortuneBody(1, 2, defaultWeights, [5]float64{0, 0, 0, 0, 0}),
		fortuneBody(1, 2, defaultWeights, [5]float64{50, 30, 15, 4, 1001}),
		fortuneBody(1, 2, defaultWeights, [5]float64{50, 30, 15, 4.5, 1}),
		map[string]any{"perCharacter": float64(1), "multiplier": float64(2)},
	} {
		if _, err := writeSettings(app, body{"fortune": wrong}); err == nil {
			t.Fatalf("rules %v saved", wrong)
		}
	}
	if _, err := writeSettings(app, body{"fortune": fortuneBody(3, 1.5, [5]float64{0.2, 0.2, 0.2, 0.2, 0.2004}, [5]float64{10, 0, 0, 0, 1})}); err != nil {
		t.Fatal(err)
	}
	if got := readSettings(app).Fortune; got.PerDay != 3 || got.Multiplier != 1.5 || got.Weights.Future != 0.2004 || got.Loot.Uncommon != 0 || got.Loot.Legendary != 1 {
		t.Fatalf("rules %+v", got)
	}
}

// A daily period starts at the game's daily reset, UTC.
func TestDailyPeriodsFollowTheDailyReset(t *testing.T) {
	at := func(s string) time.Time { v, _ := time.Parse(time.RFC3339, s); return v }
	for _, c := range []struct{ at, want string }{{"2026-10-18T06:59:00Z", "2026-10-17"}, {"2026-10-18T07:00:00Z", "2026-10-18"}, {"2026-10-18T23:00:00Z", "2026-10-18"}} {
		if got := spinDay(at(c.at), 7); got != c.want {
			t.Errorf("spinDay(%s) = %s, want %s", c.at, got, c.want)
		}
	}
}
