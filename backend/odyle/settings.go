package odyle

import (
	"encoding/json"
	"fmt"
	"math"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"
)

// Server-wide game rules and server controls, kept in the single odyle_settings record.
// Superusers edit them on the dashboard's Odyle pages (backend/admin) or under
// Collections → odyle_settings. Launch defaults: 40 Odyle per cube, resets at 07:00 UTC
// and weekly on Wednesday (the Global service), inactive accounts are kept for good, the
// Odyle history and places are kept 30 days and the dungeon catalog is empty, so wishlists
// and runs take any name. No announcement,
// nothing paused (packet readers included), and the packet adapters of protocols.go
// are the accepted ones.

var weekDays = []string{"sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"}
var levels = []string{"info", "warning"}

type adapterLists struct {
	Extra    []string `json:"extra"`
	Disabled []string `json:"disabled"`
}

// A dungeon of the catalog: what opening one of its cubes costs (0: the server-wide Odyle
// per cube), how many players its party has (4, 5, 10 or 20; 0 when not set), a category
// to group it by, whether its cost is still unconfirmed for Global and its modes with the
// combat power the game asks for to enter each (from Season 2 on; none listed when the game
// asks for none). Superusers keep these game rules; they are never character data.
type dungeonEntry struct {
	Name        string        `json:"name"`
	Cost        int64         `json:"cost"`
	PartySize   int64         `json:"partySize"`
	Category    string        `json:"category"`
	Unconfirmed bool          `json:"unconfirmed"`
	Modes       []dungeonMode `json:"modes,omitempty"`
}

// A mode of a dungeon (Normal, Hard, Stage 1; empty when it has only one) and the combat power
// a character needs to enter it.
type dungeonMode struct {
	Name        string `json:"name"`
	CombatPower int64  `json:"combatPower"`
}

const (
	dungeonModes   = 6          // modes a dungeon lists, at most
	maxCombatPower = 10_000_000 // the most a mode asks for
)

var partySizes = []int64{0, 4, 5, 10, 20}

// A class's role in a party (#45): planned runs show the make-up of their party by class and
// the roles it misses (a tank, a healer). Superusers keep the table under Game settings, naming
// classes as PLAYNC does (game_classes); it is a game rule, never character data.
type classRole struct {
	Class string `json:"class"`
	Role  string `json:"role"`
}

var partyRoles = []string{"tank", "healer", "support", "damage"}

// defaultClassRoles are AION 2's classes as parties usually count them, the table until a
// superuser saves another.
func defaultClassRoles() []classRole {
	return []classRole{{"Templar", "tank"}, {"Gladiator", "damage"}, {"Assassin", "damage"}, {"Ranger", "damage"},
		{"Sorcerer", "damage"}, {"Spiritmaster", "damage"}, {"Brawler", "damage"}, {"Cleric", "healer"}, {"Chanter", "support"}}
}

// checkClassRoles reads the class roles: up to 40 classes, each named once in 1 to 40
// characters (any case), with one of the roles.
func checkClassRoles(value any) ([]classRole, error) {
	raw, ok := value.([]any)
	if !ok || len(raw) > 40 {
		return nil, badRequest("Class roles must be a list of up to 40 classes.")
	}
	out, seen := []classRole{}, map[string]bool{}
	for _, item := range raw {
		entry, _ := item.(map[string]any)
		name, _ := entry["class"].(string)
		role, _ := entry["role"].(string)
		name = collapse(trim(name))
		if name == "" || length(name) > 40 {
			return nil, badRequest("Name each class in 1 to 40 characters.")
		}
		if !slices.Contains(partyRoles, role) {
			return nil, badRequest("Give each class a role: tank, healer, support or damage.")
		}
		if seen[strings.ToLower(name)] {
			return nil, badRequest("List each class once.")
		}
		seen[strings.ToLower(name)] = true
		out = append(out, classRole{Class: name, Role: role})
	}
	return out, nil
}

// The Odyle clock's game rules: the natural pool regenerates at fixed UTC hours by tick Odyle
// (unless a character's own regeneration readings showed another size) up to the smallest
// cap its readings fit under (560, or 840 with the membership). Items' Odyle (parts.bonus)
// does not regenerate; bonusCap is the most it holds, for the Windows app's ring around the
// natural pool's. Clients project from them and never store the result; paused hides every
// estimate. Superusers keep them; a game patch that moves the schedule is fixed here without
// a release.
type clockRules struct {
	TickHours []int64 `json:"tickHours"`
	Tick      int64   `json:"tick"`
	Caps      []int64 `json:"caps"`
	BonusCap  int64   `json:"bonusCap"`
	Paused    bool    `json:"paused"`
}

// defaultBonusCap is the most Odyle items add in the game.
const defaultBonusCap = 2000

func defaultClock() clockRules {
	return clockRules{TickHours: []int64{1, 4, 7, 10, 13, 16, 19, 22}, Tick: 15, Caps: []int64{560, 840}, BonusCap: defaultBonusCap}
}

// clockSettings checks the clock's rules: 1 to 24 different UTC hours, a tick of 1 to 1000
// Odyle, 1 to 4 caps of 1 to 1,000,000, each larger than the one before, and an items' cap of
// 1 to 1,000,000 (rules saved before it, or sent without it, take the default).
func clockSettings(value any) (clockRules, error) {
	raw, err := json.Marshal(value)
	if err != nil {
		return clockRules{}, badRequest("The Odyle clock must be an object.")
	}
	var c clockRules
	if json.Unmarshal(raw, &c) != nil {
		return clockRules{}, badRequest("The Odyle clock must be an object with tickHours, tick, caps, bonusCap and paused.")
	}
	if len(c.TickHours) == 0 || len(c.TickHours) > 24 {
		return clockRules{}, badRequest("The regeneration happens at 1 to 24 UTC hours.")
	}
	seen := map[int64]bool{}
	for _, h := range c.TickHours {
		if h < 0 || h > 23 || seen[h] {
			return clockRules{}, badRequest("Regeneration hours are different whole UTC hours from 0 to 23.")
		}
		seen[h] = true
	}
	slices.Sort(c.TickHours)
	if c.Tick < 1 || c.Tick > 1000 {
		return clockRules{}, badRequest("A regeneration tick is 1 to 1000 Odyle.")
	}
	if len(c.Caps) == 0 || len(c.Caps) > 4 {
		return clockRules{}, badRequest("The natural pool has 1 to 4 caps.")
	}
	for i, cap := range c.Caps {
		if cap < 1 || cap > 1000000 || i > 0 && cap <= c.Caps[i-1] {
			return clockRules{}, badRequest("Caps are 1 to 1,000,000 Odyle, each larger than the one before.")
		}
	}
	if c.BonusCap == 0 {
		c.BonusCap = defaultBonusCap
	}
	if c.BonusCap < 1 || c.BonusCap > 1000000 {
		return clockRules{}, badRequest("Items' Odyle holds 1 to 1,000,000.")
	}
	return c, nil
}

type settings struct {
	OdylePerCube        int64          `json:"odylePerCube"`
	DailyResetHour      int64          `json:"dailyResetHour"`
	WeeklyResetDay      string         `json:"weeklyResetDay"`
	InactiveAccountDays int64          `json:"inactiveAccountDays"`
	Dungeons            []dungeonEntry `json:"catalog"`
	Announcement        string         `json:"announcement"`
	AnnouncementLevel   string         `json:"announcementLevel"`
	AnnouncementFrom    string         `json:"announcementFrom"`
	AnnouncementUntil   string         `json:"announcementUntil"`
	PortraitsPaused     bool           `json:"portraitsPaused"`
	RemindersPaused     bool           `json:"remindersPaused"`
	PairingPaused       bool           `json:"pairingPaused"`
	ReaderPaused        bool           `json:"readerPaused"`
	ArmoryPaused        bool           `json:"armoryPaused"`
	// How many of the armory's lookups run at once (armoryqueue.go): readers' and, beside them, the
	// scout's (scout.go; 0 lets it read no gear).
	ArmoryLanes int64 `json:"armoryLanes"`
	ScoutLanes  int64 `json:"scoutLanes"`
	// A refresh of every character the armory knows (rankrefresh.go): rows read before refreshAt
	// count as old, and refreshWhy says what started it. Only the server writes them, outside the
	// settings' form.
	refreshAt     time.Time
	refreshWhy    string
	Adapters      adapterLists   `json:"adapters"`
	Clock         clockRules     `json:"clock"`
	TaskTemplates []taskTemplate `json:"taskTemplates"`
	// Windows versions held back (odyle-windows#19): apps from 0.18.0 never install one, and an
	// app running one moves to the latest release, older or not. Rolling a bad release back is
	// blocking it here and marking it a pre-release on GitHub (docs/runbook.md).
	WindowsBlocked []string `json:"windowsBlocked"`
	// The game's regular weekly maintenance (#47): runs planned inside it are marked. Day ""
	// means none is set.
	Maintenance maintenanceWindow `json:"maintenance"`
	// Each class's role in a party (#45), for the make-up of planned runs.
	ClassRoles []classRole `json:"classRoles"`
	// How the Wheel of Fortune (fortune.go) hands out readings and deck colours.
	Fortune fortuneRules `json:"fortune"`
	// The game's map ids as superusers name them, each linked to a TH.GL map (location.go).
	Maps []gameMap `json:"maps"`
	// How many days each change of a character's Odyle (character_readings), each place
	// (character_locations) and each PvP event (character_pvp) are kept: the expiry job deletes
	// older ones.
	HistoryDays  int64 `json:"historyDays"`
	LocationDays int64 `json:"locationDays"`
	PvpDays      int64 `json:"pvpDays"`
	// The armory's AI (armoryai.go): the Claude model it asks, how many questions an account may
	// ask in 24 hours, whether it is paused and whether it may search the web. The Anthropic API key
	// is never sent to a browser or written to the audit log: only its end (AiKeyHint, "sk-ant-…x7Qa"
	// or "" for none) is.
	AiModel     string `json:"aiModel"`
	AiQuestions int64  `json:"aiQuestions"`
	AiPaused    bool   `json:"aiPaused"`
	AiWeb       bool   `json:"aiWeb"`
	AiKeyHint   string `json:"aiKeyHint"`
	aiKey       string
}

// fortuneRules are the Wheel of Fortune's (fortune.go): the readings the account's first
// character the reader reads earns a day (they carry over; the key keeps its name from when every
// character earned them, as stored settings and open pages read it), the multiplier on the chance curve, the weights of a
// reading's five positions (together 1) and the loot weights of the rarities (0 turns one off).
type fortuneRules struct {
	PerDay     int64          `json:"perCharacter"`
	Multiplier float64        `json:"multiplier"`
	Weights    fortuneWeights `json:"weights"`
	Loot       fortuneLoot    `json:"loot"`
}

type fortuneWeights struct {
	Past      float64 `json:"past"`
	Present   float64 `json:"present"`
	Challenge float64 `json:"challenge"`
	Advice    float64 `json:"advice"`
	Future    float64 `json:"future"`
}

// inOrder are the weights in the order a reading lays its cards: past, present, challenge,
// advice, future.
func (w fortuneWeights) inOrder() [5]float64 {
	return [5]float64{w.Past, w.Present, w.Challenge, w.Advice, w.Future}
}

type fortuneLoot struct {
	Common    int64 `json:"common"`
	Uncommon  int64 `json:"uncommon"`
	Rare      int64 `json:"rare"`
	Epic      int64 `json:"epic"`
	Legendary int64 `json:"legendary"`
}

// of is the loot weight of a rarity; 0 for one the Wheel does not give.
func (l fortuneLoot) of(rarity string) int64 {
	switch rarity {
	case "common":
		return l.Common
	case "uncommon":
		return l.Uncommon
	case "rare":
		return l.Rare
	case "epic":
		return l.Epic
	case "legendary":
		return l.Legendary
	}
	return 0
}

func defaultFortune() fortuneRules {
	return fortuneRules{PerDay: 1, Multiplier: 2,
		Weights: fortuneWeights{Past: 0.10, Present: 0.20, Challenge: 0.15, Advice: 0.25, Future: 0.30},
		Loot:    fortuneLoot{Common: 50, Uncommon: 30, Rare: 15, Epic: 4, Legendary: 1}}
}

// checkFortune reads the card reading rules: 0 to 10 readings a day, a multiplier
// from 0.5 to 2.5, position weights from 0 to 1 that make 1 (to 0.001, as typed decimals add
// up), and loot weights from 0 to 1000 with at least one above 0.
func checkFortune(value any) (fortuneRules, error) {
	v, ok := value.(map[string]any)
	if !ok {
		return fortuneRules{}, badRequest("The card reading rules must be readings a day, a multiplier, position weights and loot weights.")
	}
	perDay, err := integer(v["perCharacter"], "Readings a day", 0, 10)
	if err != nil {
		return fortuneRules{}, err
	}
	multiplier, ok := v["multiplier"].(float64)
	if !ok || multiplier < 0.5 || multiplier > 2.5 {
		return fortuneRules{}, badRequest("The chance multiplier must be a number from 0.5 to 2.5.")
	}
	given, _ := v["weights"].(map[string]any)
	weights, sum := [5]float64{}, 0.0
	for i, position := range readingPositions {
		w, ok := given[position].(float64)
		if !ok || w < 0 || w > 1 {
			return fortuneRules{}, badRequest("Each position weight must be a number from 0 to 1, and together they must make 1.")
		}
		weights[i], sum = w, sum+w
	}
	if math.Abs(sum-1) > 0.001 {
		return fortuneRules{}, badRequest("Each position weight must be a number from 0 to 1, and together they must make 1.")
	}
	loot, _ := v["loot"].(map[string]any)
	weightOf, someOn := map[string]int64{}, false
	for _, rarity := range rarities {
		w, ok := loot[rarity].(float64)
		if !ok || w != math.Trunc(w) || w < 0 || w > 1000 {
			return fortuneRules{}, badRequest("Each loot weight must be a whole number from 0 to 1000, and at least one must be above 0.")
		}
		weightOf[rarity], someOn = int64(w), someOn || w > 0
	}
	if !someOn {
		return fortuneRules{}, badRequest("Each loot weight must be a whole number from 0 to 1000, and at least one must be above 0.")
	}
	return fortuneRules{PerDay: perDay, Multiplier: multiplier,
		Weights: fortuneWeights{Past: weights[0], Present: weights[1], Challenge: weights[2], Advice: weights[3], Future: weights[4]},
		Loot:    fortuneLoot{Common: weightOf["common"], Uncommon: weightOf["uncommon"], Rare: weightOf["rare"], Epic: weightOf["epic"], Legendary: weightOf["legendary"]}}, nil
}

type maintenanceWindow struct {
	Day   string `json:"day"`   // sunday to saturday, or "" for none
	Hour  int64  `json:"hour"`  // its start, UTC
	Hours int64  `json:"hours"` // how long it lasts, 1 to 12
}

// checkMaintenance reads the weekly maintenance window: { day, hour, hours }, or a day of "" for none.
func checkMaintenance(value any) (maintenanceWindow, error) {
	v, ok := value.(map[string]any)
	if !ok {
		return maintenanceWindow{}, badRequest("The weekly maintenance must be a day, a start hour and a length.")
	}
	day, _ := v["day"].(string)
	if day == "" {
		return maintenanceWindow{}, nil
	}
	hour, okHour := v["hour"].(float64)
	hours, okHours := v["hours"].(float64)
	if !slices.Contains(weekDays, day) || !okHour || !okHours || hour != float64(int64(hour)) || hours != float64(int64(hours)) || hour < 0 || hour > 23 || hours < 1 || hours > 12 {
		return maintenanceWindow{}, badRequest("The weekly maintenance is a day, a start hour from 0 to 23 (UTC) and 1 to 12 hours.")
	}
	return maintenanceWindow{Day: day, Hour: int64(hour), Hours: int64(hours)}, nil
}

func defaultSettings() settings {
	return settings{OdylePerCube: 40, DailyResetHour: 7, WeeklyResetDay: "wednesday", HistoryDays: defaultKeptDays, LocationDays: defaultKeptDays, PvpDays: defaultPvpDays, ArmoryLanes: defaultArmoryLanes, ScoutLanes: defaultScoutLanes, AiModel: defaultAiModel, AiQuestions: defaultAiQuestions, AiWeb: true, Dungeons: []dungeonEntry{}, TaskTemplates: []taskTemplate{}, WindowsBlocked: []string{}, AnnouncementLevel: "info", Adapters: adapterLists{Extra: []string{}, Disabled: []string{}}, Clock: defaultClock(), ClassRoles: defaultClassRoles(), Fortune: defaultFortune(), Maps: []gameMap{}}
}

func findSettings(app core.App) *core.Record {
	record, err := app.FindFirstRecordByFilter("odyle_settings", `id != ""`)
	if err != nil {
		return nil
	}
	return record
}

func stringList(value any) []string {
	out := []string{}
	if list, ok := value.([]any); ok {
		for _, v := range list {
			if s, ok := v.(string); ok {
				out = append(out, s)
			}
		}
	}
	return out
}

// settingsCache keeps the settings in memory: most requests and every job read them,
// and they change only when a superuser saves them. The odyle_settings hooks
// (watchSettings) drop the copy after every change, so the next read loads the record
// again, whether writeSettings saved it, a superuser edited it under Collections →
// odyle_settings or a test fixture did. A read that loaded the record before a change
// never keeps its older copy (generation).
type settingsCache struct {
	mu         sync.Mutex
	generation uint64
	value      *settings
}

func (c *settingsCache) drop() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.generation++
	c.value = nil
}

// readSettings answers the current settings. Callers must not change the lists in the
// answer: they are shared with every other caller.
func readSettings(app core.App) settings {
	c := &stateOf(app).settings
	c.mu.Lock()
	if c.value != nil {
		current := *c.value
		c.mu.Unlock()
		return current
	}
	generation := c.generation
	c.mu.Unlock()
	loaded := loadSettings(app)
	c.mu.Lock()
	if c.generation == generation {
		c.value = &loaded
	}
	c.mu.Unlock()
	return loaded
}

// watchSettings drops the cached settings whenever the record or its collection
// changes, a failed change included.
func watchSettings(app core.App) {
	drop := func(e *core.RecordEvent) error { stateOf(e.App).settings.drop(); return e.Next() }
	dropFailed := func(e *core.RecordErrorEvent) error { stateOf(e.App).settings.drop(); return e.Next() }
	app.OnRecordAfterCreateSuccess("odyle_settings").BindFunc(drop)
	app.OnRecordAfterUpdateSuccess("odyle_settings").BindFunc(drop)
	app.OnRecordAfterDeleteSuccess("odyle_settings").BindFunc(drop)
	app.OnRecordAfterCreateError("odyle_settings").BindFunc(dropFailed)
	app.OnRecordAfterUpdateError("odyle_settings").BindFunc(dropFailed)
	app.OnRecordAfterDeleteError("odyle_settings").BindFunc(dropFailed)
	// A change to the announcement shown now reaches every open dashboard and running app at
	// once; one scheduled for later reaches them when it starts (announcementSchedule).
	announce := func(e *core.RecordEvent) error {
		before, after, at := e.Record.Original(), e.Record, time.Now()
		if shown := announcementAt(announcementOf(after), at); !sameJSON(announcementAt(announcementOf(before), at), shown) {
			tellEveryone(e.App, map[string]any{"announcement": shown})
		}
		// Running apps learn a held-back version at once, so one running it moves off it.
		if blocked := stringList(parseJSON(after.GetString("windowsBlocked"), "[]")); fmt.Sprint(stringList(parseJSON(before.GetString("windowsBlocked"), "[]"))) != fmt.Sprint(blocked) {
			tellEveryone(e.App, map[string]any{"windowsBlocked": blocked})
		}
		return e.Next()
	}
	app.OnRecordAfterCreateSuccess("odyle_settings").BindFunc(announce)
	app.OnRecordAfterUpdateSuccess("odyle_settings").BindFunc(announce)
	dropCollection := func(e *core.CollectionEvent) error { stateOf(e.App).settings.drop(); return e.Next() }
	app.OnCollectionAfterUpdateSuccess("odyle_settings").BindFunc(dropCollection)
	app.OnCollectionAfterDeleteSuccess("odyle_settings").BindFunc(dropCollection)
}

// loadSettings reads the odyle_settings record, or the defaults without one.
func loadSettings(app core.App) settings {
	s := findSettings(app)
	if s == nil {
		return defaultSettings()
	}
	out := settings{OdylePerCube: s.GetInt64("odylePerCube"), DailyResetHour: s.GetInt64("dailyResetHour"), WeeklyResetDay: s.GetString("weeklyResetDay"), InactiveAccountDays: s.GetInt64("inactiveAccountDays"),
		Dungeons: storedCatalog(parseJSON(s.GetString("dungeons"), "[]")), TaskTemplates: storedTemplates(parseJSON(s.GetString("taskTemplates"), "[]")), Announcement: s.GetString("announcement"), AnnouncementLevel: s.GetString("announcementLevel"),
		AnnouncementFrom: isoOf(s.GetDateTime("announcementFrom")), AnnouncementUntil: isoOf(s.GetDateTime("announcementUntil")),
		PortraitsPaused: s.GetBool("portraitsPaused"), RemindersPaused: s.GetBool("remindersPaused"), PairingPaused: s.GetBool("pairingPaused"), ReaderPaused: s.GetBool("readerPaused"), ArmoryPaused: s.GetBool("armoryPaused"),
		ArmoryLanes: s.GetInt64("armoryLanes"), ScoutLanes: s.GetInt64("scoutLanes"),
		refreshAt: s.GetDateTime("ranksRefreshAt").Time(), refreshWhy: s.GetString("ranksRefreshWhy"),
		HistoryDays: s.GetInt64("historyDays"), LocationDays: s.GetInt64("locationDays"), PvpDays: s.GetInt64("pvpDays"),
		AiModel: s.GetString("aiModel"), AiQuestions: s.GetInt64("aiQuestions"), AiPaused: s.GetBool("aiPaused"), AiWeb: s.GetBool("aiWeb"), aiKey: s.GetString("aiKey")}
	// An AI model or limit never saved (or no longer offered) is the default; a key that no longer
	// checks out (edited under Collections) is none.
	if aiModelOf(out.AiModel) == nil {
		out.AiModel = defaultAiModel
	}
	if out.AiQuestions < 1 || out.AiQuestions > maxAiQuestions {
		out.AiQuestions = defaultAiQuestions
	}
	if !aiKeyPattern.MatchString(out.aiKey) {
		out.aiKey = ""
	}
	out.AiKeyHint = aiKeyHint(out.aiKey)
	if out.OdylePerCube == 0 {
		out.OdylePerCube = 40
	}
	// Lanes never saved (or cleared under Collections) are the default; the scout's may be 0.
	if out.ArmoryLanes < 1 || out.ArmoryLanes > maxArmoryLanes {
		out.ArmoryLanes = defaultArmoryLanes
	}
	if out.ScoutLanes < 0 || out.ScoutLanes > maxScoutLanes {
		out.ScoutLanes = defaultScoutLanes
	}
	// Periods never saved (or cleared under Collections) are the default.
	for _, days := range []*int64{&out.HistoryDays, &out.LocationDays} {
		if *days < 1 || *days > maxKeptDays {
			*days = defaultKeptDays
		}
	}
	if out.PvpDays < 1 || out.PvpDays > maxKeptDays {
		out.PvpDays = defaultPvpDays
	}
	// Saved clock rules that no longer check out (or none yet) are the defaults.
	if clock, err := clockSettings(parseJSON(s.GetString("clock"), "null")); err == nil {
		out.Clock = clock
	} else {
		out.Clock = defaultClock()
	}
	if out.WeeklyResetDay == "" {
		out.WeeklyResetDay = "wednesday"
	}
	if !slices.Contains(levels, out.AnnouncementLevel) {
		out.AnnouncementLevel = "info"
	}
	// A stored window that no longer checks out is none.
	out.Maintenance, _ = checkMaintenance(parseJSON(s.GetString("maintenance"), "{}"))
	lists, _ := parseJSON(s.GetString("adapters"), "{}").(map[string]any)
	out.Adapters = adapterLists{Extra: stringList(lists["extra"]), Disabled: stringList(lists["disabled"])}
	out.WindowsBlocked = stringList(parseJSON(s.GetString("windowsBlocked"), "[]"))
	// Class roles never saved (or no longer checking out) are the default table; a saved empty
	// list is none.
	out.ClassRoles = defaultClassRoles()
	if saved := parseJSON(s.GetString("classRoles"), "null"); saved != nil {
		if roles, err := checkClassRoles(saved); err == nil {
			out.ClassRoles = roles
		}
	}
	// Card reading rules never saved (or no longer checking out) are the defaults.
	out.Fortune = defaultFortune()
	if fortune, err := checkFortune(parseJSON(s.GetString("fortune"), "null")); err == nil {
		out.Fortune = fortune
	}
	// Saved maps that no longer check out are none.
	out.Maps = []gameMap{}
	if maps, err := checkMaps(parseJSON(s.GetString("maps"), "[]")); err == nil {
		out.Maps = maps
	}
	return out
}

// windowsVersions checks the held-back Windows versions: up to 20 versions like 0.18.0.
var windowsVersion = regexp.MustCompile(`^\d{1,4}\.\d{1,4}\.\d{1,4}$`)

func windowsVersions(value any) ([]string, error) {
	raw, ok := value.([]any)
	if !ok || len(raw) > 20 {
		return nil, badRequest("Held-back Windows versions must be a list of up to 20 versions.")
	}
	out := []string{}
	for _, item := range raw {
		text, _ := item.(string)
		text = strings.TrimPrefix(trim(text), "v")
		if !windowsVersion.MatchString(text) {
			return nil, badRequest("Hold back Windows versions like 0.18.0, one per line.")
		}
		if !slices.Contains(out, text) {
			out = append(out, text)
		}
	}
	return out, nil
}

// catalogEntry reads one dungeon of the catalog: a name alone, as the catalog was saved
// before it had entries (it costs Odyle per cube), or { name, cost?, partySize?,
// category?, unconfirmed?, modes? }.
func catalogEntry(item any) (dungeonEntry, error) {
	if name, ok := item.(string); ok {
		d, err := dungeon(name)
		return dungeonEntry{Name: d.dungeon}, err
	}
	v, ok := item.(map[string]any)
	if !ok {
		return dungeonEntry{}, badRequest("Dungeons must be a list of names.")
	}
	d, err := dungeon(v["name"])
	if err != nil {
		return dungeonEntry{}, err
	}
	entry := dungeonEntry{Name: d.dungeon}
	if v["cost"] != nil {
		if entry.Cost, err = integer(v["cost"], "Odyle cost", 0, 1000); err != nil {
			return dungeonEntry{}, err
		}
	}
	if v["partySize"] != nil {
		size, err := integer(v["partySize"], "Party size", 0, 20)
		if err != nil || !slices.Contains(partySizes, size) {
			return dungeonEntry{}, badRequest("Party size must be 4, 5, 10 or 20, or 0 when not set.")
		}
		entry.PartySize = size
	}
	if v["category"] != nil {
		category, ok := v["category"].(string)
		entry.Category = collapse(trim(category))
		if !ok || length(entry.Category) > 30 {
			return dungeonEntry{}, badRequest("A dungeon category is text of up to 30 characters.")
		}
	}
	if v["unconfirmed"] != nil {
		if entry.Unconfirmed, ok = v["unconfirmed"].(bool); !ok {
			return dungeonEntry{}, badRequest("Unconfirmed must be true or false.")
		}
	}
	if v["modes"] != nil {
		if entry.Modes, err = catalogModes(v["modes"]); err != nil {
			return dungeonEntry{}, err
		}
	}
	return entry, nil
}

// catalogModes checks a dungeon's modes: { name, combatPower } each, the name empty or used once,
// in the order given.
func catalogModes(value any) ([]dungeonMode, error) {
	items, ok := value.([]any)
	if !ok || len(items) > dungeonModes {
		return nil, badRequest("A dungeon lists up to 6 modes.")
	}
	seen, out := map[string]bool{}, []dungeonMode{}
	for _, item := range items {
		v, _ := item.(map[string]any)
		name, ok := v["name"].(string)
		name = collapse(trim(name))
		if !ok || length(name) > 20 || seen[strings.ToLower(name)] {
			return nil, badRequest("Each mode of a dungeon needs a name of its own of up to 20 characters.")
		}
		power, err := integer(v["combatPower"], "Required combat power", 1, maxCombatPower)
		if err != nil {
			return nil, err
		}
		seen[strings.ToLower(name)] = true
		out = append(out, dungeonMode{Name: name, CombatPower: power})
	}
	return out, nil
}

// catalog checks a dungeon catalog to save, up to 200 dungeons. A dungeon listed twice,
// regardless of case and spacing, keeps its first entry and spelling. A name alone has no
// details: it costs Odyle per cube.
func catalog(value any) ([]dungeonEntry, error) {
	items, ok := value.([]any)
	if !ok {
		return nil, badRequest("Dungeons must be a list of names.")
	}
	seen, out := map[string]bool{}, []dungeonEntry{}
	for _, item := range items {
		entry, err := catalogEntry(item)
		if err != nil {
			return nil, err
		}
		if key := strings.ToLower(entry.Name); !seen[key] {
			seen[key] = true
			out = append(out, entry)
		}
	}
	if len(out) > 200 {
		return nil, badRequest("The dungeon list can hold up to 200 names.")
	}
	return out, nil
}

// storedCatalog reads the saved catalog, plain names included (a record from before
// 1791763230_catalog_entries.go, or edited under Collections); a dungeon it cannot read
// is left out.
func storedCatalog(value any) []dungeonEntry {
	out := []dungeonEntry{}
	items, _ := value.([]any)
	for _, item := range items {
		if entry, err := catalogEntry(item); err == nil {
			out = append(out, entry)
		}
	}
	return out
}

// Built-in adapters (protocols.go) stay accepted unless disabled here, so an adapter a
// deploy adds is accepted at once; extra names accept a decoder before the next deploy.
var adapterName = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$`)

func accepted(lists adapterLists) []string {
	return append(enabledAdapters(verifiedAdapters, lists.Disabled), lists.Extra...)
}

// enabledAdapters are the built-in adapters of one kind (protocols.go) that Server controls did
// not switch off.
func enabledAdapters(builtIn, disabled []string) []string {
	out := []string{}
	for _, name := range builtIn {
		if !slices.Contains(disabled, name) {
			out = append(out, name)
		}
	}
	return out
}

func adapterSettings(value any) (adapterLists, error) {
	v, ok := value.(map[string]any)
	extra, extraOk := v["extra"].([]any)
	disabled, disabledOk := v["disabled"].([]any)
	if !ok || !extraOk || !disabledOk {
		return adapterLists{}, badRequest("Packet adapters must list extra and disabled names.")
	}
	names := func(raw []any) ([]string, error) {
		out := []string{}
		for _, item := range raw {
			name, _ := item.(string)
			name = trim(name)
			if !adapterName.MatchString(name) {
				return nil, badRequest("Adapter names use letters, digits, dots, dashes and underscores, up to 80 characters.")
			}
			if !slices.Contains(out, name) {
				out = append(out, name)
			}
		}
		return out, nil
	}
	extraNames, err := names(extra)
	if err != nil {
		return adapterLists{}, err
	}
	disabledNames, err := names(disabled)
	if err != nil {
		return adapterLists{}, err
	}
	lists := adapterLists{Extra: []string{}, Disabled: []string{}}
	for _, name := range extraNames {
		if !slices.Contains(verifiedAdapters, name) && !slices.Contains(verifiedLocationAdapters, name) && !slices.Contains(verifiedGroupAdapters, name) && !slices.Contains(verifiedPvpAdapters, name) && !slices.Contains(verifiedTeammateAdapters, name) {
			lists.Extra = append(lists.Extra, name)
		}
	}
	// The location, group, PvP and teammate adapters (location.go, groups.go, pvp.go,
	// teammates.go) are switched off here too, never accepted as reading ones.
	for _, name := range disabledNames {
		if slices.Contains(verifiedAdapters, name) || slices.Contains(verifiedLocationAdapters, name) || slices.Contains(verifiedGroupAdapters, name) || slices.Contains(verifiedPvpAdapters, name) || slices.Contains(verifiedTeammateAdapters, name) {
			lists.Disabled = append(lists.Disabled, name)
		}
	}
	if len(lists.Extra) > 20 {
		return adapterLists{}, badRequest("Up to 20 extra packet adapters.")
	}
	if len(accepted(lists)) == 0 {
		return adapterLists{}, badRequest("Keep at least one packet adapter accepted, or no reading can be saved.")
	}
	return lists, nil
}

// inactiveDays checks a period after which unused accounts are deleted: 0 keeps them,
// otherwise 30 days to ten years.
func inactiveDays(value any) (int64, error) {
	days, err := integer(value, "Inactive account days", 0, 3650)
	if err != nil {
		return 0, err
	}
	if days > 0 && days < 30 {
		return 0, badRequest("Delete inactive accounts after 30 days or more, or 0 to keep them.")
	}
	return days, nil
}

// How long the Odyle history and the places are kept: 30 days until a superuser sets 1 day to
// ten years under Game settings.
const defaultKeptDays, maxKeptDays = 30, 3650

// PvP events are kept longer unless a superuser says otherwise: their counts are of a period.
const defaultPvpDays = 90

// keptDays checks a period the history or the places are kept.
func keptDays(value any, name string) (int64, error) {
	return integer(value, name, 1, maxKeptDays)
}

// How many of the armory's lookups run at once: readers' (1 to 10) and the scout's (0 to 5).
const defaultArmoryLanes, maxArmoryLanes, defaultScoutLanes, maxScoutLanes = 3, 10, 1, 5

// writeSettings saves the given settings (all optional) and creates the record if a
// superuser deleted it.
func writeSettings(app core.App, b body) (settings, error) {
	record := findSettings(app)
	if record == nil {
		collection, err := app.FindCollectionByNameOrId("odyle_settings")
		if err != nil {
			return settings{}, err
		}
		record = core.NewRecord(collection)
	}
	next := readSettings(app)
	wasPaused := next.ArmoryPaused
	var err error
	if b.has("odylePerCube") {
		if next.OdylePerCube, err = integer(b["odylePerCube"], "Odyle per cube", 1, 1000); err != nil {
			return settings{}, err
		}
	}
	if b.has("dailyResetHour") {
		if next.DailyResetHour, err = integer(b["dailyResetHour"], "Daily reset hour", 0, 23); err != nil {
			return settings{}, err
		}
	}
	if b.has("maintenance") {
		if next.Maintenance, err = checkMaintenance(b["maintenance"]); err != nil {
			return settings{}, err
		}
	}
	if b.has("weeklyResetDay") {
		day, _ := b.text("weeklyResetDay")
		if !slices.Contains(weekDays, day) {
			return settings{}, badRequest("Choose the weekly reset day (sunday to saturday).")
		}
		next.WeeklyResetDay = day
	}
	if b.has("inactiveAccountDays") {
		if next.InactiveAccountDays, err = inactiveDays(b["inactiveAccountDays"]); err != nil {
			return settings{}, err
		}
	}
	if b.has("historyDays") {
		if next.HistoryDays, err = keptDays(b["historyDays"], "Odyle history days"); err != nil {
			return settings{}, err
		}
	}
	if b.has("locationDays") {
		if next.LocationDays, err = keptDays(b["locationDays"], "Place history days"); err != nil {
			return settings{}, err
		}
	}
	if b.has("pvpDays") {
		if next.PvpDays, err = keptDays(b["pvpDays"], "PvP event days"); err != nil {
			return settings{}, err
		}
	}
	// `catalog` saves the entries as given. `dungeons`, the names admin pages from before
	// catalog entries sent, is refused since 1.0.0 rather than ignored.
	if b.has("dungeons") {
		return settings{}, badRequest("Send the dungeon catalog as catalog.")
	}
	if b.has("catalog") {
		if next.Dungeons, err = catalog(b["catalog"]); err != nil {
			return settings{}, err
		}
	}
	// One line of plain text; clients render it as text, never as HTML.
	if b.has("announcement") {
		text, ok := b.text("announcement")
		if !ok {
			return settings{}, badRequest("The announcement must be text.")
		}
		next.Announcement = collapse(trim(text))
		if length(next.Announcement) > 300 {
			return settings{}, badRequest("The announcement can be up to 300 characters.")
		}
	}
	if b.has("announcementLevel") {
		level, _ := b.text("announcementLevel")
		if !slices.Contains(levels, level) {
			return settings{}, badRequest("Choose info or warning for the announcement.")
		}
		next.AnnouncementLevel = level
	}
	for _, d := range []struct {
		key    string
		target *string
	}{{"announcementFrom", &next.AnnouncementFrom}, {"announcementUntil", &next.AnnouncementUntil}} {
		if b.has(d.key) {
			if *d.target, err = scheduleTime(b[d.key]); err != nil {
				return settings{}, err
			}
		}
	}
	if next.AnnouncementFrom != "" && next.AnnouncementUntil != "" && next.AnnouncementUntil <= next.AnnouncementFrom {
		return settings{}, badRequest("The announcement must end after it starts.")
	}
	for _, s := range []struct {
		key    string
		target *bool
	}{{"portraitsPaused", &next.PortraitsPaused}, {"remindersPaused", &next.RemindersPaused}, {"pairingPaused", &next.PairingPaused}, {"readerPaused", &next.ReaderPaused}, {"armoryPaused", &next.ArmoryPaused}, {"aiPaused", &next.AiPaused}, {"aiWeb", &next.AiWeb}} {
		if b.has(s.key) {
			on, ok := b.boolean(s.key)
			if !ok {
				return settings{}, badRequest("Switches must be true or false.")
			}
			*s.target = on
		}
	}
	if b.has("armoryLanes") {
		if next.ArmoryLanes, err = integer(b["armoryLanes"], "Armory lookups at once", 1, maxArmoryLanes); err != nil {
			return settings{}, err
		}
	}
	if b.has("scoutLanes") {
		if next.ScoutLanes, err = integer(b["scoutLanes"], "Scout lookups at once", 0, maxScoutLanes); err != nil {
			return settings{}, err
		}
	}
	if b.has("aiModel") {
		model, _ := b.text("aiModel")
		if aiModelOf(model) == nil {
			return settings{}, badRequest("Choose one of the AI models offered.")
		}
		next.AiModel = model
	}
	if b.has("aiQuestions") {
		if next.AiQuestions, err = integer(b["aiQuestions"], "AI questions per account in 24 hours", 1, maxAiQuestions); err != nil {
			return settings{}, err
		}
	}
	// The key is replaced by one sent, and removed by "" (or null).
	if b.has("aiKey") {
		key, _ := b.text("aiKey")
		key = trim(key)
		if key != "" && !aiKeyPattern.MatchString(key) {
			return settings{}, badRequest("Paste an Anthropic API key: it starts with sk-ant-.")
		}
		next.aiKey = key
		next.AiKeyHint = aiKeyHint(key)
	}
	if b.has("adapters") {
		if next.Adapters, err = adapterSettings(b["adapters"]); err != nil {
			return settings{}, err
		}
	}
	if b.has("clock") {
		if next.Clock, err = clockSettings(b["clock"]); err != nil {
			return settings{}, err
		}
	}
	if b.has("taskTemplates") {
		if next.TaskTemplates, err = checkTemplates(b["taskTemplates"]); err != nil {
			return settings{}, err
		}
	}
	if b.has("windowsBlocked") {
		if next.WindowsBlocked, err = windowsVersions(b["windowsBlocked"]); err != nil {
			return settings{}, err
		}
	}
	if b.has("classRoles") {
		if next.ClassRoles, err = checkClassRoles(b["classRoles"]); err != nil {
			return settings{}, err
		}
	}
	if b.has("fortune") {
		if next.Fortune, err = checkFortune(b["fortune"]); err != nil {
			return settings{}, err
		}
	}
	if b.has("maps") {
		if next.Maps, err = checkMaps(b["maps"]); err != nil {
			return settings{}, err
		}
	}
	record.Set("odylePerCube", next.OdylePerCube)
	record.Set("dailyResetHour", next.DailyResetHour)
	record.Set("weeklyResetDay", next.WeeklyResetDay)
	record.Set("maintenance", next.Maintenance)
	record.Set("inactiveAccountDays", next.InactiveAccountDays)
	record.Set("historyDays", next.HistoryDays)
	record.Set("locationDays", next.LocationDays)
	record.Set("pvpDays", next.PvpDays)
	record.Set("dungeons", next.Dungeons)
	record.Set("announcement", next.Announcement)
	record.Set("announcementLevel", next.AnnouncementLevel)
	record.Set("announcementFrom", next.AnnouncementFrom)
	record.Set("announcementUntil", next.AnnouncementUntil)
	record.Set("portraitsPaused", next.PortraitsPaused)
	record.Set("remindersPaused", next.RemindersPaused)
	record.Set("pairingPaused", next.PairingPaused)
	record.Set("readerPaused", next.ReaderPaused)
	record.Set("armoryPaused", next.ArmoryPaused)
	record.Set("armoryLanes", next.ArmoryLanes)
	record.Set("scoutLanes", next.ScoutLanes)
	record.Set("adapters", map[string]any{"extra": next.Adapters.Extra, "disabled": next.Adapters.Disabled})
	record.Set("clock", next.Clock)
	record.Set("taskTemplates", next.TaskTemplates)
	record.Set("windowsBlocked", next.WindowsBlocked)
	record.Set("classRoles", next.ClassRoles)
	record.Set("fortune", next.Fortune)
	record.Set("maps", next.Maps)
	record.Set("aiModel", next.AiModel)
	record.Set("aiQuestions", next.AiQuestions)
	record.Set("aiPaused", next.AiPaused)
	record.Set("aiWeb", next.AiWeb)
	record.Set("aiKey", next.aiKey)
	if err := app.Save(record); err != nil {
		return settings{}, err
	}
	// More or fewer armory lookups at once start or wait at once (armoryqueue.go).
	if b.has("armoryLanes") || b.has("scoutLanes") {
		stateOf(app).armory.resize(next)
	}
	// Pausing the armory and resuming it ends a wait PLAYNC asked for (armoryqueue.go), so a
	// superuser need not wait it out or restart the server.
	if wasPaused && !next.ArmoryPaused {
		stateOf(app).armory.unblock()
	}
	// Answered caps follow changed caps (membership.go).
	if b.has("clock") {
		if err := settleCaps(app, next.Clock.Caps); err != nil {
			return settings{}, err
		}
	}
	// Read from the record: inside a transaction (the settings route's, which records the change
	// in the audit log) the cached settings are dropped only once it commits.
	return loadSettings(app), nil
}

// catalogName is the catalog spelling of a dungeon, the typed one while the catalog is
// empty, or nil when a catalog exists and does not list it.
func catalogName(app core.App, typed any) (*dungeonName, error) {
	d, err := dungeon(typed)
	if err != nil {
		return nil, err
	}
	entries := readSettings(app).Dungeons
	if len(entries) == 0 {
		return &d, nil
	}
	for _, entry := range entries {
		if strings.ToLower(entry.Name) == d.key {
			return &dungeonName{dungeon: entry.Name, key: d.key}, nil
		}
	}
	return nil, nil
}

// acceptedAdapters are the packet adapters whose readings are stored now.
func acceptedAdapters(app core.App) []string { return accepted(readSettings(app).Adapters) }

// announcement is the message clients show above their pages now, or nil.
func announcement(s settings) any { return announcementAt(s, time.Now()) }

// announcementAt is the message clients show above their pages at a moment, or nil: none is
// set, or its schedule has not started or has ended by then. The schedule is AnnouncementFrom
// until AnnouncementUntil (UTC, isoLayout, whole minutes), "" for no limit.
func announcementAt(s settings, at time.Time) any {
	if s.Announcement == "" {
		return nil
	}
	if from, err := time.Parse(isoLayout, s.AnnouncementFrom); err == nil && at.Before(from) {
		return nil
	}
	if until, err := time.Parse(isoLayout, s.AnnouncementUntil); err == nil && !at.Before(until) {
		return nil
	}
	return map[string]any{"text": s.Announcement, "level": s.AnnouncementLevel}
}

// announcementOf is the announcement a settings record holds, with its schedule.
func announcementOf(r *core.Record) settings {
	s := settings{Announcement: r.GetString("announcement"), AnnouncementLevel: r.GetString("announcementLevel"),
		AnnouncementFrom: isoOf(r.GetDateTime("announcementFrom")), AnnouncementUntil: isoOf(r.GetDateTime("announcementUntil"))}
	if !slices.Contains(levels, s.AnnouncementLevel) {
		s.AnnouncementLevel = "info"
	}
	return s
}

// isoOf writes a stored date as the API does, "" for none.
func isoOf(d types.DateTime) string {
	if d.IsZero() {
		return ""
	}
	return iso(d.Time())
}

// scheduleTime reads when a scheduled announcement starts or ends: a date and time as
// browsers send them (parseDate; send UTC, 'Z', or an offset), from 2000 to 2099, kept to
// the minute in UTC; "" or null is no limit.
func scheduleTime(value any) (string, error) {
	if value == nil {
		return "", nil
	}
	text, ok := value.(string)
	if !ok {
		return "", badRequest("The announcement's start and end must be text, a date and time.")
	}
	if text = trim(text); text == "" {
		return "", nil
	}
	at, ok := parseDate(text)
	if !ok || at.UTC().Year() < 2000 || at.UTC().Year() > 2099 {
		return "", badRequest("Give the announcement's start and end as a date and time, for example 2026-11-05T10:00Z.")
	}
	return iso(at.UTC().Truncate(time.Minute)), nil
}

// announcementSchedule is the odyle-announcement job: when a scheduled announcement's start
// or end passed since its last run (the last minute, on its first run since the server
// started), every open dashboard and running app hears the announcement shown now, so it
// appears or goes within a minute without a request. A change saved is told at once
// (watchSettings).
func announcementSchedule(app core.App) (result, error) {
	s, at := stateOf(app), time.Now()
	s.mu.Lock()
	since := s.announcementCheckedAt
	s.announcementCheckedAt = at
	s.mu.Unlock()
	// A clock that went back starts over from a minute ago. Two runs within one tick of a coarse
	// clock (Windows) see the same time: the second has nothing new to tell.
	if since.IsZero() || since.After(at) {
		since = at.Add(-time.Minute)
	}
	current := readSettings(app)
	passed := func(value string) bool {
		moment, err := time.Parse(isoLayout, value)
		return err == nil && moment.After(since) && !moment.After(at)
	}
	if current.Announcement == "" || !passed(current.AnnouncementFrom) && !passed(current.AnnouncementUntil) {
		return result{}, nil
	}
	tellEveryone(app, map[string]any{"announcement": announcementAt(current, at)})
	return result{Done: 1}, nil
}
