package odyle

import (
	"encoding/json"
	"regexp"
	"slices"
	"strings"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Deck colours (2.0.0): what a player's tarot deck looks like to the members of their rooms, won
// on the Wheel of Fortune (fortune.go) or given by achievements. They replaced the slot machine's
// cosmetics. The backend keeps ids, kinds and rarities only: what each one looks like is the
// dashboard's (src/fortune). Cosmetic only: nothing touches Odyle, characters or parties, and
// nothing is bought.
//
// A deck has five parts, each wearing one colour: the card face, the pattern drawn over it (2.4.0,
// in the line colour), the line drawing, the accent and the frame of the main character (main). Each part has a default every account owns and wears
// while it wears nothing else. Owning custom (legendary) lets the player pick any line and accent
// colour, which then replace the worn line and accent.

type deckColor struct {
	Id     string `json:"id"`
	Kind   string `json:"kind"`   // face, pattern, line, accent, main or custom
	Rarity string `json:"rarity"` // default, common, uncommon, rare, epic or legendary
	// Only an achievement gives it: never in the Wheel's pool.
	Achievement bool `json:"achievement,omitempty"`
}

// deckParts are the parts a deck wears a colour on, in the order answers list them.
var deckParts = []string{"face", "pattern", "line", "accent", "main"}

// rarities are the Wheel's rarities, commonest first.
var rarities = []string{"common", "uncommon", "rare", "epic", "legendary"}

var deckColors = []deckColor{
	{Id: "face-ivory", Kind: "face", Rarity: "default"},
	{Id: "face-parchment", Kind: "face", Rarity: "common"},
	{Id: "face-pearl", Kind: "face", Rarity: "common"},
	{Id: "face-linen", Kind: "face", Rarity: "common"},
	{Id: "face-ash", Kind: "face", Rarity: "common"},
	{Id: "face-sage", Kind: "face", Rarity: "uncommon"},
	{Id: "face-rose", Kind: "face", Rarity: "uncommon"},
	{Id: "face-lavender", Kind: "face", Rarity: "uncommon"},
	{Id: "face-sky", Kind: "face", Rarity: "uncommon"},
	{Id: "face-emerald", Kind: "face", Rarity: "rare"},
	{Id: "face-velvet", Kind: "face", Rarity: "rare"},
	{Id: "face-burgundy", Kind: "face", Rarity: "rare"},
	{Id: "face-night", Kind: "face", Rarity: "epic"},
	{Id: "face-obsidian", Kind: "face", Rarity: "epic"},
	{Id: "face-starfield", Kind: "face", Rarity: "legendary"},
	{Id: "pattern-none", Kind: "pattern", Rarity: "default"},
	{Id: "pattern-pinstripe", Kind: "pattern", Rarity: "common"},
	{Id: "pattern-dots", Kind: "pattern", Rarity: "common"},
	{Id: "pattern-diagonal", Kind: "pattern", Rarity: "common"},
	{Id: "pattern-grid", Kind: "pattern", Rarity: "common"},
	{Id: "pattern-trellis", Kind: "pattern", Rarity: "uncommon"},
	{Id: "pattern-harlequin", Kind: "pattern", Rarity: "uncommon"},
	{Id: "pattern-zigzag", Kind: "pattern", Rarity: "uncommon"},
	{Id: "pattern-waves", Kind: "pattern", Rarity: "uncommon"},
	{Id: "pattern-tartan", Kind: "pattern", Rarity: "rare"},
	{Id: "pattern-scales", Kind: "pattern", Rarity: "rare"},
	{Id: "pattern-chainmail", Kind: "pattern", Rarity: "rare"},
	{Id: "pattern-ripples", Kind: "pattern", Rarity: "rare"},
	{Id: "pattern-sunburst", Kind: "pattern", Rarity: "epic"},
	{Id: "pattern-sparkles", Kind: "pattern", Rarity: "epic"},
	{Id: "pattern-fans", Kind: "pattern", Rarity: "epic"},
	{Id: "pattern-astrolabe", Kind: "pattern", Rarity: "legendary"},
	{Id: "pattern-wheel", Kind: "pattern", Rarity: "legendary"},
	{Id: "line-ink", Kind: "line", Rarity: "default"},
	{Id: "line-gold", Kind: "line", Rarity: "common"},
	{Id: "line-silver", Kind: "line", Rarity: "common"},
	{Id: "line-sepia", Kind: "line", Rarity: "common"},
	{Id: "line-slate", Kind: "line", Rarity: "common"},
	{Id: "line-copper", Kind: "line", Rarity: "uncommon"},
	{Id: "line-plum", Kind: "line", Rarity: "uncommon"},
	{Id: "line-teal", Kind: "line", Rarity: "uncommon"},
	{Id: "line-emerald", Kind: "line", Rarity: "rare"},
	{Id: "line-blue", Kind: "line", Rarity: "rare"},
	{Id: "line-rosegold", Kind: "line", Rarity: "rare"},
	{Id: "line-indigo", Kind: "line", Rarity: "rare"},
	{Id: "line-wine", Kind: "line", Rarity: "epic"},
	{Id: "line-amethyst", Kind: "line", Rarity: "epic"},
	{Id: "accent-gold", Kind: "accent", Rarity: "default"},
	{Id: "accent-copper", Kind: "accent", Rarity: "common"},
	{Id: "accent-silver", Kind: "accent", Rarity: "common"},
	{Id: "accent-slate", Kind: "accent", Rarity: "common"},
	{Id: "accent-olive", Kind: "accent", Rarity: "common"},
	{Id: "accent-emerald", Kind: "accent", Rarity: "uncommon"},
	{Id: "accent-plum", Kind: "accent", Rarity: "uncommon"},
	{Id: "accent-teal", Kind: "accent", Rarity: "uncommon"},
	{Id: "accent-blue", Kind: "accent", Rarity: "rare"},
	{Id: "accent-rose", Kind: "accent", Rarity: "rare"},
	{Id: "accent-amber", Kind: "accent", Rarity: "rare"},
	{Id: "accent-wine", Kind: "accent", Rarity: "epic"},
	{Id: "accent-ember", Kind: "accent", Rarity: "epic"},
	{Id: "main-gold", Kind: "main", Rarity: "default"},
	{Id: "main-pewter", Kind: "main", Rarity: "common"},
	{Id: "main-silver", Kind: "main", Rarity: "uncommon"},
	{Id: "main-sapphire", Kind: "main", Rarity: "uncommon"},
	{Id: "main-rosegold", Kind: "main", Rarity: "uncommon"},
	{Id: "main-copper", Kind: "main", Rarity: "rare"},
	{Id: "main-plum", Kind: "main", Rarity: "rare"},
	{Id: "main-teal", Kind: "main", Rarity: "rare"},
	{Id: "main-green", Kind: "main", Rarity: "epic"},
	{Id: "main-wine", Kind: "main", Rarity: "epic"},
	{Id: "main-pearl", Kind: "main", Rarity: "epic"},
	{Id: "main-black", Kind: "main", Rarity: "legendary"},
	{Id: "main-double", Kind: "main", Rarity: "legendary"},
	{Id: "main-aurora", Kind: "main", Rarity: "legendary"},
	{Id: "main-goldleaf", Kind: "main", Rarity: "legendary"},
	{Id: "custom", Kind: "custom", Rarity: "legendary"},
	// Achievement items (achievements.go gives each one).
	{Id: "face-amber", Kind: "face", Rarity: "rare", Achievement: true},
	{Id: "main-runic", Kind: "main", Rarity: "epic", Achievement: true},
	{Id: "accent-aquamarine", Kind: "accent", Rarity: "rare", Achievement: true},
	{Id: "face-wax", Kind: "face", Rarity: "rare", Achievement: true},
	{Id: "main-laurel", Kind: "main", Rarity: "epic", Achievement: true},
	{Id: "line-bronze", Kind: "line", Rarity: "rare", Achievement: true},
	{Id: "main-crimson", Kind: "main", Rarity: "epic", Achievement: true},
	{Id: "face-map", Kind: "face", Rarity: "rare", Achievement: true},
	{Id: "face-midnight", Kind: "face", Rarity: "epic", Achievement: true},
	{Id: "accent-starlight", Kind: "accent", Rarity: "legendary", Achievement: true},
}

func deckColorById(id string) (deckColor, bool) {
	for _, c := range deckColors {
		if c.Id == id {
			return c, true
		}
	}
	return deckColor{}, false
}

// defaultColor is the colour a part wears while it wears nothing else.
func defaultColor(part string) string {
	for _, c := range deckColors {
		if c.Kind == part && c.Rarity == "default" {
			return c.Id
		}
	}
	return ""
}

func defaultColors() []string {
	out := make([]string, len(deckParts))
	for i, part := range deckParts {
		out[i] = defaultColor(part)
	}
	return out
}

// inPool says whether the Wheel can give the colour: no default and no achievement item.
func (c deckColor) inPool() bool {
	return c.Rarity != "default" && !c.Achievement
}

// customColors are the line and accent colours of an account that owns custom, as #rrggbb.
type customColors struct {
	Line   string `json:"line"`
	Accent string `json:"accent"`
}

var hexColor = regexp.MustCompile(`^#[0-9a-f]{6}$`)

func (c *customColors) valid() bool {
	return c != nil && hexColor.MatchString(c.Line) && hexColor.MatchString(c.Accent)
}

// deck is what an account keeps of its deck colours (users.deck, hidden from every answer but
// the card reading's, the achievements' and the export).
type deck struct {
	Owned    []string          `json:"owned"`
	Worn     map[string]string `json:"worn"` // part → colour
	Custom   *customColors     `json:"custom"`
	CustomOn bool              `json:"customOn"`
}

// deckOf is the account's deck as it may be worn: the defaults always owned, every part wearing
// an owned colour of its kind (else the default), and custom colours on only when custom is owned
// and they are valid. Whatever the stored JSON holds, nobody wears what they do not own.
func deckOf(user *core.Record) deck {
	d := deck{}
	_ = json.Unmarshal([]byte(user.GetString("deck")), &d)
	owned := defaultColors()
	for _, id := range d.Owned {
		if _, ok := deckColorById(id); ok && !slices.Contains(owned, id) {
			owned = append(owned, id)
		}
	}
	worn := map[string]string{}
	for _, part := range deckParts {
		worn[part] = defaultColor(part)
		if c, ok := deckColorById(d.Worn[part]); ok && c.Kind == part && slices.Contains(owned, c.Id) {
			worn[part] = c.Id
		}
	}
	if !d.Custom.valid() {
		d.Custom = nil
	}
	d.Owned, d.Worn = owned, worn
	d.CustomOn = d.CustomOn && d.Custom != nil && slices.Contains(owned, "custom")
	return d
}

// saveDeck writes only the account's deck, so a save of the account elsewhere keeps it and it
// keeps what that save wrote.
func saveDeck(app core.App, userId string, d deck) error {
	raw, err := json.Marshal(d)
	if err != nil {
		return err
	}
	_, err = app.DB().NewQuery("UPDATE users SET deck = {:deck} WHERE id = {:id}").Bind(dbx.Params{"deck": string(raw), "id": userId}).Execute()
	return err
}

// look is what rooms see of a deck: its worn colours with the custom ones when on, or nil while
// it wears nothing but the defaults.
func (d deck) look() map[string]any {
	plain := !d.CustomOn
	out := map[string]any{}
	for _, part := range deckParts {
		out[part] = d.Worn[part]
		plain = plain && d.Worn[part] == defaultColor(part)
	}
	if plain {
		return nil
	}
	if d.CustomOn {
		out["custom"] = d.Custom
	}
	return out
}

// decksOf are the looks of accounts by id that wear something besides the defaults, for room
// snapshots.
func decksOf(app core.App, ids []string) (map[string]map[string]any, error) {
	out := map[string]map[string]any{}
	if len(ids) == 0 {
		return out, nil
	}
	users, err := app.FindRecordsByIds("users", ids)
	if err != nil {
		return nil, err
	}
	for _, u := range users {
		if look := deckOf(u).look(); look != nil {
			out[u.Id] = look
		}
	}
	return out, nil
}

// wearColor wears an owned colour on its part; an id of "" puts the default back, and a left-out
// (not given) or non-text id is no colour.
func (d *deck) wearColor(part, id string, given bool) error {
	if !slices.Contains(deckParts, part) {
		return badRequest("Choose the face, the pattern, the line, the accent or the main frame.")
	}
	if given && id == "" {
		d.Worn[part] = defaultColor(part)
		return nil
	}
	if c, ok := deckColorById(id); !ok || c.Kind != part || !slices.Contains(d.Owned, id) {
		return badRequest("That colour is not in your deck.")
	}
	d.Worn[part] = id
	return nil
}

// wearCustom sets the custom line and accent colours (when given) and turns them on or off (when
// given). Both need custom owned; turning them on needs valid colours, sent now or kept.
func (d *deck) wearCustom(b body) error {
	if !slices.Contains(d.Owned, "custom") {
		return badRequest("That colour is not in your deck.")
	}
	if b.has("custom") {
		v, _ := b["custom"].(map[string]any)
		line, _ := v["line"].(string)
		accent, _ := v["accent"].(string)
		c := &customColors{Line: strings.ToLower(line), Accent: strings.ToLower(accent)}
		if !c.valid() {
			return badRequest("Pick the line and accent colours as #rrggbb.")
		}
		d.Custom = c
	}
	if b.has("customOn") {
		on, ok := b.boolean("customOn")
		if !ok {
			return badRequest("Turn the custom colours on or off with true or false.")
		}
		if on && d.Custom == nil {
			return badRequest("Pick the line and accent colours as #rrggbb.")
		}
		d.CustomOn = on
	}
	return nil
}
