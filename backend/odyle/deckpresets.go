package odyle

import (
	"encoding/json"
	"maps"
	"slices"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/security"
)

// Deck presets (3.17.0): whole looks of a deck (deckcolors.go) a player saves under a name and
// wears again with one click. A preset is what all seven parts wore when it was saved; wearing
// it copies that to the deck, and changing the deck later leaves the preset as it is. Rooms see
// only what the deck wears, never the presets.

// presetLimit is how many presets an account keeps, presetNameMax how long a name may be.
const presetLimit, presetNameMax = 12, 30

type deckPreset struct {
	Id   string            `json:"id"`
	Name string            `json:"name"`
	Worn map[string]string `json:"worn"` // part → colour, as deck.Worn
}

// presetsOf are the account's presets, oldest first, each as its deck d may wear it (wornOf).
func presetsOf(user *core.Record, d deck) []deckPreset {
	kept := []deckPreset{}
	if json.Unmarshal([]byte(user.GetString("deckPresets")), &kept) != nil || kept == nil {
		return []deckPreset{}
	}
	for i := range kept {
		kept[i].Worn = wornOf(d.Owned, kept[i].Worn)
	}
	return kept
}

// savePresets writes only the account's presets (see saveDeck).
func savePresets(app core.App, userId string, presets []deckPreset) error {
	raw, err := json.Marshal(presets)
	if err != nil {
		return err
	}
	_, err = app.DB().NewQuery("UPDATE users SET deckPresets = {:presets} WHERE id = {:id}").Bind(dbx.Params{"presets": string(raw), "id": userId}).Execute()
	return err
}

func presetNameOf(value any) (string, error) {
	name, err := text(value, "Preset name", presetNameMax)
	return collapse(name), err
}

// fortunePreset is POST /api/odyle/fortune-preset: { name } saves what the deck wears now as a
// new preset; { id, name?, update? } renames one, and update: true changes it to what the deck
// wears now; { id, wear: true } wears one, which the account's rooms show; { id, remove: true }
// deletes one. Answers the card reading's state (fortuneState).
func fortunePreset(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, affected *[]string) (any, error) {
		user, err := app.FindRecordById("users", user.Id)
		if err != nil {
			return nil, err
		}
		d := deckOf(user)
		presets := presetsOf(user, d)
		if !b.set("id") {
			name, err := presetNameOf(b["name"])
			if err != nil {
				return nil, err
			}
			if len(presets) >= presetLimit {
				return nil, badRequest("You can keep up to 12 presets. Delete one first.")
			}
			presets = append(presets, deckPreset{Id: security.RandomStringWithAlphabet(10, codeAlphabet), Name: name, Worn: d.Worn})
			if err := savePresets(app, user.Id, presets); err != nil {
				return nil, err
			}
			return fortuneState(app, user.Id)
		}
		at := slices.IndexFunc(presets, func(p deckPreset) bool { return p.Id == b.str("id") })
		if at < 0 {
			return nil, notFound("This preset no longer exists.")
		}
		switch {
		case b.isTrue("remove"):
			err = savePresets(app, user.Id, slices.Delete(presets, at, at+1))
		case b.isTrue("wear"):
			d.Worn = maps.Clone(presets[at].Worn)
			if err := saveDeck(app, user.Id, d); err != nil {
				return nil, err
			}
			var rooms []string
			rooms, err = roomsFor(app, user.Id)
			*affected = append(*affected, rooms...)
		case b.has("name") || b.isTrue("update"):
			if b.has("name") {
				name, err := presetNameOf(b["name"])
				if err != nil {
					return nil, err
				}
				presets[at].Name = name
			}
			if b.isTrue("update") {
				presets[at].Worn = d.Worn
			}
			err = savePresets(app, user.Id, presets)
		default:
			return nil, badRequest("Send a new name, update: true, wear: true or remove: true.")
		}
		if err != nil {
			return nil, err
		}
		return fortuneState(app, user.Id)
	})
}
