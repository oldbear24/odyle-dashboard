package odyle

import (
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"

	"ganigeorgiev.com/pocketbase/dbx"
)

// A player saves what the deck wears under a name, changes the deck and goes back with one click:
// the preset stays as saved until they change it, and their rooms see what is worn.
func TestPresetsKeepLooksAndWearThemAgain(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Collector")
	room := saved(t, app, "party_rooms", map[string]any{"owner": player.Id, "name": "Parlour", "cost": 40})
	saved(t, app, "room_members", map[string]any{"room": room.Id, "user": player.Id, "role": "owner"})
	auth := tokenOf(t, player)
	post := func(route, body string, status int) map[string]any {
		t.Helper()
		return ask(t, app, http.MethodPost, "/api/odyle/"+route, auth, body, status)
	}
	presets := func(state map[string]any) []map[string]any {
		out := []map[string]any{}
		for _, p := range state["presets"].([]any) {
			out = append(out, p.(map[string]any))
		}
		return out
	}
	worn := func(state map[string]any) map[string]any {
		return state["deck"].(map[string]any)["worn"].(map[string]any)
	}
	seen := func() map[string]any {
		t.Helper()
		members := ask(t, app, http.MethodGet, "/api/odyle/snapshot/"+room.Id, auth, "", 200)["members"].([]any)
		look, _ := members[0].(map[string]any)["deck"].(map[string]any)
		return look
	}
	if err := saveDeck(app, player.Id, deck{Owned: []string{"face-night", "frame-deco"}}); err != nil {
		t.Fatal(err)
	}
	if got := post("fortune", `{}`, 200); len(presets(got)) != 0 || got["presetLimit"] != float64(presetLimit) {
		t.Fatalf("a new account has %v, limit %v", got["presets"], got["presetLimit"])
	}
	for _, refused := range []string{`{}`, `{"name":""}`, `{"name":"  "}`, `{"name":7}`, `{"name":"` + strings.Repeat("a", presetNameMax+1) + `"}`} {
		post("fortune-preset", refused, 400)
	}

	post("fortune-wear", `{"kind":"face","id":"face-night"}`, 200)
	post("fortune-wear", `{"kind":"line","id":"#A1B2C3"}`, 200)
	night := presets(post("fortune-preset", `{"name":"  Night   raid "}`, 200))[0]
	if look := night["worn"].(map[string]any); night["name"] != "Night raid" || look["face"] != "face-night" || look["line"] != "#a1b2c3" || look["frame"] != "frame-plain" || len(look) != len(deckParts) {
		t.Fatalf("saved %v", night)
	}
	id := night["id"].(string)

	// The deck changes, the preset does not.
	post("fortune-wear", `{"kind":"face","id":""}`, 200)
	got := post("fortune-wear", `{"kind":"frame","id":"frame-deco"}`, 200)
	if look := presets(got)[0]["worn"].(map[string]any); look["face"] != "face-night" || look["frame"] != "frame-plain" {
		t.Fatalf("the preset followed the deck: %v", look)
	}
	got = post("fortune-preset", `{"name":"Deco"}`, 200)
	if list := presets(got); len(list) != 2 || list[1]["name"] != "Deco" || list[1]["id"] == id {
		t.Fatalf("two presets: %v", list)
	}

	// Worn again whole, in the rooms too.
	if look := worn(post("fortune-preset", `{"id":"`+id+`","wear":true}`, 200)); look["face"] != "face-night" || look["line"] != "#a1b2c3" || look["frame"] != "frame-plain" {
		t.Fatalf("wearing the preset gave %v", look)
	}
	if look := seen(); look["face"] != "face-night" || look["frame"] != "frame-plain" {
		t.Fatalf("the room sees %v", look)
	}

	// Renamed without touching its look, then changed to what the deck wears now.
	post("fortune-wear", `{"kind":"frame","id":"frame-deco"}`, 200)
	got = post("fortune-preset", `{"id":"`+id+`","name":"Raid"}`, 200)
	if p := presets(got)[0]; p["name"] != "Raid" || p["worn"].(map[string]any)["frame"] != "frame-plain" {
		t.Fatalf("renamed %v", p)
	}
	got = post("fortune-preset", `{"id":"`+id+`","update":true}`, 200)
	if p := presets(got)[0]; p["name"] != "Raid" || p["worn"].(map[string]any)["frame"] != "frame-deco" {
		t.Fatalf("changed %v", p)
	}
	post("fortune-preset", `{"id":"`+id+`","name":""}`, 400)
	post("fortune-preset", `{"id":"`+id+`"}`, 400)
	post("fortune-preset", `{"id":"NOSUCHONE1","wear":true}`, 404)

	// Another account neither sees nor reaches them; the account's own record hides them.
	other := tokenOf(t, newUser(t, app, "Stranger"))
	if state := ask(t, app, http.MethodPost, "/api/odyle/fortune", other, `{}`, 200); len(presets(state)) != 0 {
		t.Fatalf("a stranger has %v", state["presets"])
	}
	ask(t, app, http.MethodPost, "/api/odyle/fortune-preset", other, `{"id":"`+id+`","wear":true}`, 404)
	if self := ask(t, app, http.MethodGet, "/api/collections/users/records/"+player.Id, auth, "", 200); self["deckPresets"] != nil {
		t.Fatalf("the record shows %v", self["deckPresets"])
	}
	if list := ask(t, app, http.MethodGet, "/api/odyle/export", auth, "", 200)["fortune"].(map[string]any)["presets"].([]any); len(list) != 2 {
		t.Fatalf("exported %v", list)
	}

	// Deleted: the deck keeps wearing the look.
	got = post("fortune-preset", `{"id":"`+id+`","remove":true}`, 200)
	if list := presets(got); len(list) != 1 || list[0]["name"] != "Deco" || worn(got)["face"] != "face-night" {
		t.Fatalf("after deleting: %v, worn %v", list, worn(got))
	}
}

// An account keeps presetLimit presets, and the fullest list still fits the field, so the account
// can be saved as a whole.
func TestPresetsHaveALimit(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Hoarder")
	auth := tokenOf(t, player)
	for i := range presetLimit {
		name := strings.Repeat("<", presetNameMax-2) + strconv.Itoa(10+i)
		ask(t, app, http.MethodPost, "/api/odyle/fortune-preset", auth, `{"name":"`+name+`"}`, 200)
	}
	ask(t, app, http.MethodPost, "/api/odyle/fortune-preset", auth, `{"name":"One more"}`, 400)
	user, err := app.FindRecordById("users", player.Id)
	if err != nil {
		t.Fatal(err)
	}
	user.Set("displayName", "Keeper")
	if err := app.Save(user); err != nil {
		t.Fatalf("an account with every preset cannot be saved: %v", err)
	}
	if kept := presetsOf(user, deckOf(user)); len(kept) != presetLimit {
		t.Fatalf("%d presets kept", len(kept))
	}
}

// Whatever the stored presets hold, nobody wears what they do not own.
func TestPresetsNeverWearWhatIsNotOwned(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Forger")
	auth := tokenOf(t, player)
	for _, broken := range []string{`null`, `{}`, `"text"`} {
		if _, err := app.DB().NewQuery("UPDATE users SET deckPresets = {:p} WHERE id = {:id}").Bind(dbx.Params{"p": broken, "id": player.Id}).Execute(); err != nil {
			t.Fatal(err)
		}
		if list := ask(t, app, http.MethodPost, "/api/odyle/fortune", auth, `{}`, 200)["presets"].([]any); len(list) != 0 {
			t.Fatalf("%s read as %v", broken, list)
		}
	}
	if err := savePresets(app, player.Id, []deckPreset{{Id: "FORGED", Name: "Forged", Worn: map[string]string{"face": "face-starfield", "line": "url(x)", "hat": "face-ivory"}}}); err != nil {
		t.Fatal(err)
	}
	got := ask(t, app, http.MethodPost, "/api/odyle/fortune-preset", auth, `{"id":"FORGED","wear":true}`, 200)["deck"].(map[string]any)
	if look := got["worn"].(map[string]any); look["face"] != "face-ivory" || look["line"] != "line-ink" || look["hat"] != nil || slices.Contains(anyStrings(got["owned"]), "face-starfield") {
		t.Fatalf("the forged preset put on %v", look)
	}
}
