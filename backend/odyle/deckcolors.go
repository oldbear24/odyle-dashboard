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
// on the Wheel of Fortune (fortune.go). They replaced the slot machine's
// cosmetics. The backend keeps ids, kinds and rarities only: what each one looks like is the
// dashboard's (src/deckcolors.js). Cosmetic only: nothing touches Odyle, characters or parties,
// and nothing is bought.
//
// A deck has seven parts. Five are won: the card face, its texture (2.7.0), the pattern drawn over
// it (2.4.0), the frame its line is drawn as (2.7.0) and the band of the main character (main).
// The Wheel gives 161 of them (2.8.0 added 30, six for each won part; 3.1.0 the 11 achievements
// gave before; 3.2.0 50, ten for each won part).
// The line and accent colours are free (2.7.0, they hardly showed as prizes): every deck wears any
// named one or a #rrggbb of its own. Each part has a default every account owns and wears while it
// wears nothing else.

type deckColor struct {
	Id     string `json:"id"`
	Kind   string `json:"kind"`   // face, texture, pattern, frame, main, line or accent
	Rarity string `json:"rarity"` // default, free (line and accent), common, uncommon, rare, epic or legendary
}

// deckParts are the parts a deck wears, in the order answers list them.
var deckParts = []string{"face", "texture", "pattern", "frame", "main", "line", "accent"}

// freeParts are the parts every deck colours as it likes: a named colour or a #rrggbb.
var freeParts = []string{"line", "accent"}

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
	{Id: "face-mint", Kind: "face", Rarity: "common"},
	{Id: "face-peach", Kind: "face", Rarity: "uncommon"},
	{Id: "face-terracotta", Kind: "face", Rarity: "uncommon"},
	{Id: "face-sapphire", Kind: "face", Rarity: "rare"},
	{Id: "face-nebula", Kind: "face", Rarity: "epic"},
	{Id: "face-gilded", Kind: "face", Rarity: "legendary"},
	{Id: "texture-none", Kind: "texture", Rarity: "default"},
	{Id: "texture-grain", Kind: "texture", Rarity: "common"},
	{Id: "texture-laid", Kind: "texture", Rarity: "common"},
	{Id: "texture-felt", Kind: "texture", Rarity: "common"},
	{Id: "texture-watercolour", Kind: "texture", Rarity: "uncommon"},
	{Id: "texture-aged", Kind: "texture", Rarity: "uncommon"},
	{Id: "texture-mist", Kind: "texture", Rarity: "uncommon"},
	{Id: "texture-marble", Kind: "texture", Rarity: "rare"},
	{Id: "texture-brushed", Kind: "texture", Rarity: "rare"},
	{Id: "texture-moire", Kind: "texture", Rarity: "rare"},
	{Id: "texture-flakes", Kind: "texture", Rarity: "epic"},
	{Id: "texture-pearl", Kind: "texture", Rarity: "epic"},
	{Id: "texture-holo", Kind: "texture", Rarity: "legendary"},
	{Id: "texture-canvas", Kind: "texture", Rarity: "common"},
	{Id: "texture-speckle", Kind: "texture", Rarity: "common"},
	{Id: "texture-silk", Kind: "texture", Rarity: "uncommon"},
	{Id: "texture-leather", Kind: "texture", Rarity: "rare"},
	{Id: "texture-aurora", Kind: "texture", Rarity: "epic"},
	{Id: "texture-prism", Kind: "texture", Rarity: "legendary"},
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
	{Id: "pattern-crosses", Kind: "pattern", Rarity: "common"},
	{Id: "pattern-bricks", Kind: "pattern", Rarity: "uncommon"},
	{Id: "pattern-shippo", Kind: "pattern", Rarity: "rare"},
	{Id: "pattern-meander", Kind: "pattern", Rarity: "rare"},
	{Id: "pattern-rosette", Kind: "pattern", Rarity: "epic"},
	{Id: "pattern-orbits", Kind: "pattern", Rarity: "legendary"},
	{Id: "frame-plain", Kind: "frame", Rarity: "default"},
	{Id: "frame-double", Kind: "frame", Rarity: "common"},
	{Id: "frame-bold", Kind: "frame", Rarity: "common"},
	{Id: "frame-stitched", Kind: "frame", Rarity: "common"},
	{Id: "frame-beads", Kind: "frame", Rarity: "uncommon"},
	{Id: "frame-brackets", Kind: "frame", Rarity: "uncommon"},
	{Id: "frame-ticket", Kind: "frame", Rarity: "uncommon"},
	{Id: "frame-rope", Kind: "frame", Rarity: "rare"},
	{Id: "frame-deco", Kind: "frame", Rarity: "rare"},
	{Id: "frame-inlay", Kind: "frame", Rarity: "rare"},
	{Id: "frame-jewels", Kind: "frame", Rarity: "epic"},
	{Id: "frame-filigree", Kind: "frame", Rarity: "epic"},
	{Id: "frame-royal", Kind: "frame", Rarity: "legendary"},
	{Id: "frame-celestial", Kind: "frame", Rarity: "legendary"},
	{Id: "frame-triple", Kind: "frame", Rarity: "common"},
	{Id: "frame-dashdot", Kind: "frame", Rarity: "common"},
	{Id: "frame-crossed", Kind: "frame", Rarity: "uncommon"},
	{Id: "frame-scallop", Kind: "frame", Rarity: "rare"},
	{Id: "frame-chain", Kind: "frame", Rarity: "epic"},
	{Id: "frame-moon", Kind: "frame", Rarity: "legendary"},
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
	{Id: "main-bronze", Kind: "main", Rarity: "common"},
	{Id: "main-slate", Kind: "main", Rarity: "common"},
	{Id: "main-amethyst", Kind: "main", Rarity: "uncommon"},
	{Id: "main-ruby", Kind: "main", Rarity: "rare"},
	{Id: "main-sunset", Kind: "main", Rarity: "epic"},
	{Id: "main-starry", Kind: "main", Rarity: "legendary"},
	{Id: "line-ink", Kind: "line", Rarity: "default"},
	{Id: "line-gold", Kind: "line", Rarity: "free"},
	{Id: "line-silver", Kind: "line", Rarity: "free"},
	{Id: "line-sepia", Kind: "line", Rarity: "free"},
	{Id: "line-slate", Kind: "line", Rarity: "free"},
	{Id: "line-copper", Kind: "line", Rarity: "free"},
	{Id: "line-plum", Kind: "line", Rarity: "free"},
	{Id: "line-teal", Kind: "line", Rarity: "free"},
	{Id: "line-emerald", Kind: "line", Rarity: "free"},
	{Id: "line-blue", Kind: "line", Rarity: "free"},
	{Id: "line-rosegold", Kind: "line", Rarity: "free"},
	{Id: "line-indigo", Kind: "line", Rarity: "free"},
	{Id: "line-wine", Kind: "line", Rarity: "free"},
	{Id: "line-amethyst", Kind: "line", Rarity: "free"},
	{Id: "line-bronze", Kind: "line", Rarity: "free"},
	{Id: "accent-gold", Kind: "accent", Rarity: "default"},
	{Id: "accent-copper", Kind: "accent", Rarity: "free"},
	{Id: "accent-silver", Kind: "accent", Rarity: "free"},
	{Id: "accent-slate", Kind: "accent", Rarity: "free"},
	{Id: "accent-olive", Kind: "accent", Rarity: "free"},
	{Id: "accent-emerald", Kind: "accent", Rarity: "free"},
	{Id: "accent-plum", Kind: "accent", Rarity: "free"},
	{Id: "accent-teal", Kind: "accent", Rarity: "free"},
	{Id: "accent-blue", Kind: "accent", Rarity: "free"},
	{Id: "accent-rose", Kind: "accent", Rarity: "free"},
	{Id: "accent-amber", Kind: "accent", Rarity: "free"},
	{Id: "accent-wine", Kind: "accent", Rarity: "free"},
	{Id: "accent-ember", Kind: "accent", Rarity: "free"},
	{Id: "accent-aquamarine", Kind: "accent", Rarity: "free"},
	{Id: "accent-starlight", Kind: "accent", Rarity: "free"},
	// Achievements gave these until 3.1.0; the Wheel gives them since, and owners kept them.
	{Id: "face-amber", Kind: "face", Rarity: "rare"},
	{Id: "main-runic", Kind: "main", Rarity: "epic"},
	{Id: "texture-sand", Kind: "texture", Rarity: "rare"},
	{Id: "face-wax", Kind: "face", Rarity: "rare"},
	{Id: "main-laurel", Kind: "main", Rarity: "epic"},
	{Id: "frame-herald", Kind: "frame", Rarity: "rare"},
	{Id: "main-crimson", Kind: "main", Rarity: "epic"},
	{Id: "face-map", Kind: "face", Rarity: "rare"},
	{Id: "face-midnight", Kind: "face", Rarity: "epic"},
	{Id: "texture-stardust", Kind: "texture", Rarity: "legendary"},
	{Id: "frame-crest", Kind: "frame", Rarity: "legendary"},
	// 3.2.0: ten more of each won part, two of each rarity.
	{Id: "face-birch", Kind: "face", Rarity: "common"},
	{Id: "face-lagoon", Kind: "face", Rarity: "common"},
	{Id: "face-dawn", Kind: "face", Rarity: "uncommon"},
	{Id: "face-moss", Kind: "face", Rarity: "uncommon"},
	{Id: "face-denim", Kind: "face", Rarity: "rare"},
	{Id: "face-sandstone", Kind: "face", Rarity: "rare"},
	{Id: "face-terrazzo", Kind: "face", Rarity: "epic"},
	{Id: "face-ice", Kind: "face", Rarity: "epic"},
	{Id: "face-dusk", Kind: "face", Rarity: "legendary"},
	{Id: "face-rosewindow", Kind: "face", Rarity: "legendary"},
	{Id: "texture-fibres", Kind: "texture", Rarity: "common"},
	{Id: "texture-wood", Kind: "texture", Rarity: "common"},
	{Id: "texture-carbon", Kind: "texture", Rarity: "uncommon"},
	{Id: "texture-reeded", Kind: "texture", Rarity: "uncommon"},
	{Id: "texture-crumpled", Kind: "texture", Rarity: "rare"},
	{Id: "texture-quilted", Kind: "texture", Rarity: "rare"},
	{Id: "texture-crackle", Kind: "texture", Rarity: "epic"},
	{Id: "texture-contour", Kind: "texture", Rarity: "epic"},
	{Id: "texture-raindrops", Kind: "texture", Rarity: "legendary"},
	{Id: "texture-bokeh", Kind: "texture", Rarity: "legendary"},
	{Id: "pattern-morse", Kind: "pattern", Rarity: "common"},
	{Id: "pattern-herringbone", Kind: "pattern", Rarity: "common"},
	{Id: "pattern-houndstooth", Kind: "pattern", Rarity: "uncommon"},
	{Id: "pattern-basketweave", Kind: "pattern", Rarity: "uncommon"},
	{Id: "pattern-honeycomb", Kind: "pattern", Rarity: "rare"},
	{Id: "pattern-studs", Kind: "pattern", Rarity: "rare"},
	{Id: "pattern-cubes", Kind: "pattern", Rarity: "epic"},
	{Id: "pattern-compass", Kind: "pattern", Rarity: "epic"},
	{Id: "pattern-constellations", Kind: "pattern", Rarity: "legendary"},
	{Id: "pattern-suits", Kind: "pattern", Rarity: "legendary"},
	{Id: "frame-rounded", Kind: "frame", Rarity: "common"},
	{Id: "frame-bevel", Kind: "frame", Rarity: "common"},
	{Id: "frame-sawtooth", Kind: "frame", Rarity: "uncommon"},
	{Id: "frame-tape", Kind: "frame", Rarity: "uncommon"},
	{Id: "frame-stamp", Kind: "frame", Rarity: "rare"},
	{Id: "frame-fans", Kind: "frame", Rarity: "rare"},
	{Id: "frame-neon", Kind: "frame", Rarity: "epic"},
	{Id: "frame-crown", Kind: "frame", Rarity: "epic"},
	{Id: "frame-ivy", Kind: "frame", Rarity: "legendary"},
	{Id: "frame-pillars", Kind: "frame", Rarity: "legendary"},
	{Id: "main-magenta", Kind: "main", Rarity: "common"},
	{Id: "main-coral", Kind: "main", Rarity: "common"},
	{Id: "main-turquoise", Kind: "main", Rarity: "uncommon"},
	{Id: "main-chocolate", Kind: "main", Rarity: "uncommon"},
	{Id: "main-porcelain", Kind: "main", Rarity: "rare"},
	{Id: "main-malachite", Kind: "main", Rarity: "rare"},
	{Id: "main-tiger", Kind: "main", Rarity: "epic"},
	{Id: "main-damascus", Kind: "main", Rarity: "epic"},
	{Id: "main-opal", Kind: "main", Rarity: "legendary"},
	{Id: "main-rainbow", Kind: "main", Rarity: "legendary"},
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

// inPool says whether the Wheel can give the colour: no default and no free colour.
func (c deckColor) inPool() bool {
	return c.Rarity != "default" && c.Rarity != "free"
}

var hexColor = regexp.MustCompile(`^#[0-9a-f]{6}$`)

// freeColor is what a free part (line or accent) may wear: a named colour of its kind or a
// #rrggbb, lower case.
func freeColor(part, value string) (string, bool) {
	if v := strings.ToLower(value); hexColor.MatchString(v) {
		return v, true
	}
	c, ok := deckColorById(value)
	return value, ok && c.Kind == part && (c.Rarity == "default" || c.Rarity == "free")
}

// deck is what an account keeps of its deck colours (users.deck, hidden from every answer but
// the card reading's and the export).
type deck struct {
	Owned []string          `json:"owned"`
	Worn  map[string]string `json:"worn"` // part → colour (line and accent: an id or #rrggbb)
}

// deckOf is the account's deck as it may be worn: the defaults always owned and the parts wearing
// what wornOf lets them. Whatever the stored JSON holds, nobody wears what they do not own.
func deckOf(user *core.Record) deck {
	d := deck{}
	_ = json.Unmarshal([]byte(user.GetString("deck")), &d)
	owned := defaultColors()
	for _, id := range d.Owned {
		if c, ok := deckColorById(id); ok && c.Rarity != "free" && !slices.Contains(owned, id) {
			owned = append(owned, id)
		}
	}
	d.Owned, d.Worn = owned, wornOf(owned, d.Worn)
	return d
}

// wornOf is what a deck that owns owned may wear of kept, for every part: an owned colour of its
// kind on a won part and a colour it may wear on a free one, else the default.
func wornOf(owned []string, kept map[string]string) map[string]string {
	worn := map[string]string{}
	for _, part := range deckParts {
		worn[part] = defaultColor(part)
		if slices.Contains(freeParts, part) {
			if v, ok := freeColor(part, kept[part]); ok {
				worn[part] = v
			}
		} else if c, ok := deckColorById(kept[part]); ok && c.Kind == part && slices.Contains(owned, c.Id) {
			worn[part] = c.Id
		}
	}
	return worn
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

// look is what rooms see of a deck: what each part wears, or nil while it wears nothing but the
// defaults.
func (d deck) look() map[string]any {
	plain := true
	out := map[string]any{}
	for _, part := range deckParts {
		out[part] = d.Worn[part]
		plain = plain && d.Worn[part] == defaultColor(part)
	}
	if plain {
		return nil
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

// wearColor wears a colour on a part: an owned one on a won part, a named one or a #rrggbb on the
// line or accent. An id of "" puts the default back, and a left-out (not given) or non-text id is
// no colour.
func (d *deck) wearColor(part, id string, given bool) error {
	if !slices.Contains(deckParts, part) {
		return badRequest("Choose a part of the deck: the face, texture, pattern, frame, main band, line or accent.")
	}
	if given && id == "" {
		d.Worn[part] = defaultColor(part)
		return nil
	}
	if slices.Contains(freeParts, part) {
		v, ok := freeColor(part, id)
		if !ok {
			return badRequest("Pick one of the deck's colours or your own as #rrggbb.")
		}
		d.Worn[part] = v
		return nil
	}
	if c, ok := deckColorById(id); !ok || c.Kind != part || !slices.Contains(d.Owned, id) {
		return badRequest("That colour is not in your deck.")
	}
	d.Worn[part] = id
	return nil
}
