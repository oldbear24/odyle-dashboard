package migrations

import (
	"encoding/json"
	"regexp"
	"slices"
	"strings"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Line and accent colours are free (2.7.0, backend/odyle/deckcolors.go): every deck wears any named
// one or a #rrggbb of its own, and the Wheel of Fortune gives frames and textures in their place.
// As the owner ruled, nobody loses a reading for it: every line and accent colour an account won
// on the Wheel comes back as one card reading (users.spins), and so does custom (any line and
// accent colour, legendary) when the Wheel gave it. Every deck keeps its look: the line and accent
// it wore stay worn, now free, and its custom colours, when on, become its line and accent. The
// achievements that gave a line, an accent or custom give a frame or a texture now, and an account
// that reached one owns it (an achievement colour it owned without the achievement too).
//
// Only once: the second run finds no line, accent or custom owned and counts nothing. Going down
// changes nothing: the readings stay, and the decks keep only what 2.7.0 reads.
func init() {
	register("1791763298_free_deck_colours.go", freeDeckColoursUp, func(core.App) error { return nil })
}

// achievementSwaps are the frames and textures that replace the colours achievements gave, by the
// achievement (2.7.0 backend/odyle/achievements.go) and by the colour (2.0.0 to 2.6).
var achievementSwaps = []struct{ achievement, old, new string }{
	{"odyle-legend", "custom", "frame-crest"},
	{"no-waste", "accent-aquamarine", "texture-sand"},
	{"rallying-cry", "line-bronze", "frame-herald"},
	{"jackpot", "accent-starlight", "texture-stardust"},
}

var deckHex = regexp.MustCompile(`^#[0-9a-f]{6}$`)

func freeDeckColoursUp(app core.App) error {
	rows := []struct {
		Id           string `db:"id"`
		Deck         string `db:"deck"`
		Achievements string `db:"achievements"`
		WheelCustom  int    `db:"wheelCustom"`
	}{}
	// wheelCustom: the readings the account kept that won custom.
	if err := app.DB().NewQuery("SELECT id, COALESCE(CAST(deck AS TEXT), '') AS deck, COALESCE(CAST(achievements AS TEXT), '') AS achievements, " +
		"(SELECT COUNT(*) FROM fortune_readings WHERE fortune_readings.user = users.id AND prize = 'custom') AS wheelCustom FROM users").All(&rows); err != nil {
		return err
	}
	for _, r := range rows {
		var old struct {
			Owned  []string          `json:"owned"`
			Worn   map[string]string `json:"worn"`
			Custom *struct {
				Line   string `json:"line"`
				Accent string `json:"accent"`
			} `json:"custom"`
			CustomOn bool `json:"customOn"`
		}
		var progress struct {
			Unlocked map[string]string `json:"unlocked"`
		}
		if json.Unmarshal([]byte(r.Deck), &old) != nil || len(old.Owned) == 0 && len(old.Worn) == 0 {
			continue
		}
		_ = json.Unmarshal([]byte(r.Achievements), &progress)
		owned, back, changed := []string{}, 0, false
		add := func(id string) {
			if !slices.Contains(owned, id) {
				owned = append(owned, id)
			}
		}
		for _, id := range old.Owned {
			swapped := false
			for _, s := range achievementSwaps {
				// custom came from the Wheel too: only odyle-legend gives its crest (below).
				if id == s.old && id != "custom" {
					add(s.new)
					swapped = true
				}
			}
			switch {
			case id == "custom":
				changed = true
				// Won on the Wheel, or owned without the achievement: from the Wheel.
				if r.WheelCustom > 0 || progress.Unlocked["odyle-legend"] == "" {
					back++
				}
			case swapped:
				changed = true
			case id == "line-ink" || id == "accent-gold":
				add(id)
			case strings.HasPrefix(id, "line-") || strings.HasPrefix(id, "accent-"):
				changed = true
				back++
			default:
				add(id)
			}
		}
		for _, s := range achievementSwaps {
			if progress.Unlocked[s.achievement] != "" && !slices.Contains(owned, s.new) {
				add(s.new)
				changed = true
			}
		}
		worn := map[string]string{}
		for part, id := range old.Worn {
			worn[part] = id
		}
		if old.Custom != nil || old.CustomOn {
			changed = true
		}
		if old.CustomOn && old.Custom != nil {
			if line := strings.ToLower(old.Custom.Line); deckHex.MatchString(line) {
				worn["line"] = line
			}
			if accent := strings.ToLower(old.Custom.Accent); deckHex.MatchString(accent) {
				worn["accent"] = accent
			}
		}
		if !changed {
			continue
		}
		deck, err := json.Marshal(m{"owned": owned, "worn": worn})
		if err != nil {
			return err
		}
		if _, err := app.DB().NewQuery("UPDATE users SET spins = COALESCE(spins, 0) + {:back}, deck = {:deck} WHERE id = {:id}").
			Bind(dbx.Params{"back": back, "deck": string(deck), "id": r.Id}).Execute(); err != nil {
			return err
		}
	}
	return nil
}
