package odyle

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"testing"

	"ganigeorgiev.com/pocketbase/dbx"
)

// The key counts the app reads are stored per count, merged with those it does not send, reach
// the room and the owner with the character, and are refused like its other readings.
func TestGameKeysAreStoredMergedAndShared(t *testing.T) {
	app := newTestApp(t)
	if _, err := writeSettings(app, body{"portraitsPaused": true}); err != nil {
		t.Fatal(err)
	}
	player, mate, other := newUser(t, app, "Keeper"), newUser(t, app, "Mate"), newUser(t, app, "Stranger")
	auth, session := pairedReader(t, app, player)
	theirs, theirSession := pairedReader(t, app, other)
	c := saved(t, app, "characters", map[string]any{"user": player.Id, "characterName": "Keybearer", "server": "Lumiel", "region": "GLOBAL_EU", "value": 120, "confirmed": true})
	room := saved(t, app, "party_rooms", map[string]any{"owner": player.Id, "name": "Festival", "cost": 40})
	sharingMember(t, app, map[string]any{"room": room.Id, "user": player.Id, "role": "owner"}, c.Id)
	saved(t, app, "room_members", map[string]any{"room": room.Id, "user": mate.Id, "role": "reporter"})
	deliver(app)
	mates, own := listen(t, app, mate, roomTopic+room.Id), listen(t, app, player, userTopic+player.Id)
	send := func(headers map[string]string, sessionId, characterId, keys string, status int) map[string]any {
		t.Helper()
		return ask(t, app, http.MethodPost, "/api/odyle/keys", headers, `{"sessionId":"`+sessionId+`","characterId":"`+characterId+`","adapter":"global-reference-v2","keys":`+keys+`}`, status)
	}
	stored := func() map[string]any {
		t.Helper()
		record, err := app.FindRecordById("characters", c.Id)
		if err != nil {
			t.Fatal(err)
		}
		v, _ := parseJSON(record.GetString("keys"), "null").(map[string]any)
		return v
	}
	heard := func(l *listener) map[string]any {
		t.Helper()
		_, data, ok := l.next()
		if !ok {
			t.Fatal("heard nothing")
		}
		list, _ := data["characters"].([]any)
		if len(list) != 1 {
			t.Fatalf("heard %v", data)
		}
		k, _ := list[0].(map[string]any)["keys"].(map[string]any)
		return k
	}
	count := func(keys map[string]any, name string) (float64, float64, string) {
		t.Helper()
		k, ok := keys[name].(map[string]any)
		if !ok {
			t.Fatalf("no %s in %v", name, keys)
		}
		at, _ := k["at"].(string)
		return k["base"].(float64), k["bonus"].(float64), at
	}

	// The first counts: both are stored, the room and the owner hear of them.
	answer := send(auth, session.Id, c.Id, `{"shugo":{"base":3,"bonus":3},"invasion":{"base":6}}`, 200)
	if keys, _ := answer["keys"].(map[string]any); len(keys) != 2 || answer["serverNow"] == nil {
		t.Fatalf("answer %v", answer)
	}
	if base, bonus, at := count(stored(), "shugo"); base != 3 || bonus != 3 || at == "" {
		t.Fatalf("shugo %v+%v at %q", base, bonus, at)
	}
	if base, bonus, _ := count(stored(), "invasion"); base != 6 || bonus != 0 {
		t.Fatalf("invasion %v+%v", base, bonus)
	}
	if record, _ := app.FindRecordById("characters", c.Id); record.GetInt("value") != 120 {
		t.Fatal("the keys' write touched the Odyle value")
	}
	deliver(app)
	for _, l := range []*listener{mates, own} {
		if base, bonus, _ := count(heard(l), "shugo"); base != 3 || bonus != 3 {
			t.Fatalf("heard shugo %v+%v", base, bonus)
		}
	}

	// A request replaces only the counts it sends; the others keep their numbers and time.
	if _, err := app.DB().NewQuery("UPDATE characters SET keys = json_set(keys, '$.invasion.at', '2026-12-01T10:00:00.000Z') WHERE id = {:id}").Bind(dbx.Params{"id": c.Id}).Execute(); err != nil {
		t.Fatal(err)
	}
	send(auth, session.Id, c.Id, `{"shugo":{"base":4},"abyss":{"base":9}}`, 200)
	keys := stored()
	if base, bonus, at := count(keys, "shugo"); base != 4 || bonus != 0 || at == "" {
		t.Fatalf("shugo %v+%v", base, bonus)
	}
	if base, _, at := count(keys, "invasion"); base != 6 || at != "2026-12-01T10:00:00.000Z" {
		t.Fatalf("invasion %v at %q, want it untouched", base, at)
	}
	if _, unknown := keys["abyss"]; unknown || len(keys) != 2 {
		t.Fatalf("stored %v, want only the known counts", keys)
	}
	deliver(app)
	if base, _, _ := count(heard(mates), "shugo"); base != 4 {
		t.Fatalf("the room heard shugo %v", base)
	}
	heard(own)

	// The same numbers again change nothing: the time stays and nobody hears of it.
	if _, err := app.DB().NewQuery("UPDATE characters SET keys = json_set(keys, '$.shugo.at', '2026-12-02T08:00:00.000Z') WHERE id = {:id}").Bind(dbx.Params{"id": c.Id}).Execute(); err != nil {
		t.Fatal(err)
	}
	answer = send(auth, session.Id, c.Id, `{"shugo":{"base":4,"bonus":0}}`, 200)
	if _, _, at := count(stored(), "shugo"); at != "2026-12-02T08:00:00.000Z" {
		t.Fatalf("an unchanged count moved its time to %q", at)
	}
	if keys, _ := answer["keys"].(map[string]any); len(keys) != 2 {
		t.Fatalf("answer %v, want every stored count", answer)
	}
	deliver(app)
	mates.quiet()
	own.quiet()

	// Rooms' snapshots, the owner's export and the owner's rooms carry the counts.
	snapshot := ask(t, app, http.MethodGet, "/api/odyle/snapshot/"+room.Id, tokenOf(t, mate), "", 200)
	if !strings.Contains(canonicalJSON(snapshot), `"keys":{"invasion":{"at":"2026-12-01T10:00:00.000Z","base":6,"bonus":0}`) {
		t.Fatalf("the snapshot lacks the keys: %v", snapshot["members"])
	}
	export := ask(t, app, http.MethodGet, "/api/odyle/export", tokenOf(t, player), "", 200)
	if !strings.Contains(canonicalJSON(export), `"shugo":{"at":"2026-12-02T08:00:00.000Z","base":4,"bonus":0}`) {
		t.Fatal("the export lacks the keys")
	}

	// Refusals, none of which changes the counts.
	before := canonicalJSON(stored())
	for _, refused := range []struct {
		name, keys string
		status     int
		message    string
	}{
		{"no counts", `{}`, 400, "Send at least one key count"},
		{"only unknown counts", `{"abyss":{"base":1}}`, 400, "Send at least one key count"},
		{"not an object", `[3,3]`, 400, "Send at least one key count"},
		{"a count above 1000", `{"shugo":{"base":1001}}`, 400, "Key counts must be whole numbers from 0 to 1000."},
		{"a negative bonus", `{"shugo":{"base":1,"bonus":-1}}`, 400, "Key counts must be whole numbers from 0 to 1000."},
		{"a fraction", `{"invasion":{"base":2.5}}`, 400, "Key counts must be whole numbers from 0 to 1000."},
		{"no base", `{"invasion":{"bonus":2}}`, 400, "Key counts must be whole numbers from 0 to 1000."},
		{"a number for a count", `{"invasion":7}`, 400, "Key counts must be whole numbers from 0 to 1000."},
	} {
		s := send(auth, session.Id, c.Id, refused.keys, refused.status)
		if msg, _ := s["message"].(string); !strings.Contains(msg, refused.message) {
			t.Errorf("%s: %v", refused.name, s)
		}
	}
	wrong := strings.Replace(`{"sessionId":"`+session.Id+`","characterId":"`+c.Id+`","adapter":"global-reference-v2","keys":{"shugo":{"base":9}}}`, "global-reference-v2", "global-reference-v1", 1)
	if s := ask(t, app, http.MethodPost, "/api/odyle/keys", auth, wrong, 400); s["message"] != "This packet adapter is not accepted." {
		t.Errorf("a wrong adapter: %v", s)
	}
	if s := send(theirs, theirSession.Id, c.Id, `{"shugo":{"base":9}}`, 403); s["message"] != "This character belongs to another account." {
		t.Errorf("another account's character: %v", s)
	}
	if s := send(theirs, session.Id, c.Id, `{"shugo":{"base":9}}`, 403); s["message"] != "Publisher session expired. Reconnect." {
		t.Errorf("another account's session: %v", s)
	}
	if s := send(tokenOf(t, player), session.Id, c.Id, `{"shugo":{"base":9}}`, 401); s["message"] != pairAgain {
		t.Errorf("a browser's token: %v", s)
	}
	if _, err := writeSettings(app, body{"readerPaused": true}); err != nil {
		t.Fatal(err)
	}
	if s := send(auth, session.Id, c.Id, `{"shugo":{"base":9}}`, 503); s["message"] != "Packet readers are paused by the server operators." {
		t.Errorf("paused readers: %v", s)
	}
	if after := canonicalJSON(stored()); after != before {
		t.Fatalf("a refused request changed the counts: %s → %s", before, after)
	}
	deliver(app)
	mates.quiet()
}

// canonicalJSON is a value as JSON, its object keys sorted.
func canonicalJSON(v any) string {
	raw, _ := json.Marshal(v)
	return string(raw)
}

// A character without counts, or with a null or broken field, has none, and a first count can
// be added to them.
func TestKeysOfACharacterWithoutCounts(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Keyless")
	for i, value := range []any{nil, "null", "[]"} {
		c := viewOf[Character](saved(t, app, "characters", map[string]any{"user": player.Id, "characterName": "Keyless" + strconv.Itoa(i), "server": "Lumiel", "region": "GLOBAL_EU", "keys": value}))
		stored := keysOf(c)
		if len(stored) != 0 {
			t.Fatalf("keys of %v: %v", value, stored)
		}
		stored["shugo"] = keyCount{Base: 1}
	}
}

// Both counts belong to the server: one read on a character is stored on the account's other
// characters of that server, never on those of another server, region or account.
func TestKeysAreSharedByTheCharactersOfAServer(t *testing.T) {
	app := newTestApp(t)
	player, other := newUser(t, app, "Altkeeper"), newUser(t, app, "Neighbour")
	auth, session := pairedReader(t, app, player)
	character := func(user, name, server, region string, keys any) string {
		t.Helper()
		return saved(t, app, "characters", map[string]any{"user": user, "characterName": name, "server": server, "region": region, "value": 75, "confirmed": true, "keys": keys}).Id
	}
	old := map[string]any{"shugo": map[string]any{"base": 2, "bonus": 5, "at": "2026-12-20T10:00:00.000Z"}, "invasion": map[string]any{"base": 1, "bonus": 0, "at": "2026-12-19T10:00:00.000Z"}}
	main, alt, fresh := character(player.Id, "Main", "Lumiel", "GLOBAL_EU", old), character(player.Id, "Alt", "Lumiel", "GLOBAL_EU", old), character(player.Id, "Fresh", "Lumiel", "GLOBAL_EU", nil)
	apart := []string{character(player.Id, "Elsewhere", "Gauss", "GLOBAL_EU", old), character(player.Id, "Overseas", "Lumiel", "GLOBAL_NA", old), character(other.Id, "Theirs", "Lumiel", "GLOBAL_EU", old)}
	stored := func(id string) map[string]keyCount {
		t.Helper()
		record, err := app.FindRecordById("characters", id)
		if err != nil {
			t.Fatal(err)
		}
		if record.GetInt("value") != 75 {
			t.Fatal("the keys' write touched the Odyle value")
		}
		return keysOf(viewOf[Character](record))
	}
	send := func(id, keys string) {
		t.Helper()
		ask(t, app, http.MethodPost, "/api/odyle/keys", auth, `{"sessionId":"`+session.Id+`","characterId":"`+id+`","adapter":"global-reference-v2","keys":`+keys+`}`, 200)
	}
	names := func(l *listener) int {
		t.Helper()
		_, data, ok := l.next()
		if !ok {
			t.Fatal("heard nothing")
		}
		list, _ := data["characters"].([]any)
		return len(list)
	}
	deliver(app)
	own := listen(t, app, player, userTopic+player.Id)

	// A key spent on the main: the alt shows it too, and a character never read gets the count.
	send(main, `{"shugo":{"base":1,"bonus":5}}`)
	spent := stored(main)["shugo"]
	if spent.Base != 1 || spent.Bonus != 5 || spent.At == "2026-12-20T10:00:00.000Z" {
		t.Fatalf("the main has %v", spent)
	}
	for _, id := range []string{alt, fresh} {
		if got := stored(id)["shugo"]; got != spent {
			t.Fatalf("a character of the server has %v, want %v", got, spent)
		}
	}
	// A count the request does not send stays as it is.
	if got := stored(alt)["invasion"]; got.Base != 1 || got.At != "2026-12-19T10:00:00.000Z" {
		t.Fatalf("the alt's invasion keys became %v", got)
	}
	if _, has := stored(fresh)["invasion"]; has {
		t.Fatal("a count nobody sent was stored")
	}
	for _, id := range apart {
		if got := stored(id)["shugo"]; got.Base != 2 || got.At != "2026-12-20T10:00:00.000Z" {
			t.Fatalf("a character apart has %v", got)
		}
	}
	deliver(app)
	if n := names(own); n != 3 {
		t.Fatalf("the owner heard of %d characters, want 3", n)
	}

	// The same numbers again are no news, but an alt left with an old count is brought up to date.
	send(alt, `{"shugo":{"base":1,"bonus":5}}`)
	deliver(app)
	own.quiet()
	if _, err := app.DB().NewQuery("UPDATE characters SET keys = json_set(keys, '$.shugo.base', 3) WHERE id = {:id}").Bind(dbx.Params{"id": alt}).Execute(); err != nil {
		t.Fatal(err)
	}
	send(main, `{"shugo":{"base":1,"bonus":5}}`)
	if got := stored(alt)["shugo"]; got != spent {
		t.Fatalf("the alt kept %v, want %v", got, spent)
	}
	deliver(app)
	if n := names(own); n != 1 {
		t.Fatalf("the owner heard of %d characters, want 1", n)
	}
}

// Windows 1.3.0 read the keys from the wrong counters: its counts are answered as taken and never stored,
// while 1.3.1's are.
func TestKeysOfTheAppThatReadTheWrongCounters(t *testing.T) {
	app := newTestApp(t)
	player := newUser(t, app, "Festive")
	auth, session := pairedReader(t, app, player)
	c := saved(t, app, "characters", map[string]any{"user": player.Id, "characterName": "Festive", "server": "Lumiel", "region": "GLOBAL_EU", "value": 120, "confirmed": true})
	send := func() map[string]any {
		t.Helper()
		return ask(t, app, http.MethodPost, "/api/odyle/keys", auth, `{"sessionId":"`+session.Id+`","characterId":"`+c.Id+`","adapter":"global-reference-v2","keys":{"shugo":{"base":3,"bonus":3}}}`, http.StatusOK)
	}
	stored := func() string {
		t.Helper()
		record, err := app.FindRecordById("characters", c.Id)
		if err != nil {
			t.Fatal(err)
		}
		return record.GetString("keys")
	}
	for _, version := range []string{"1.3.0", "1.3.0.0"} {
		session.Set("appVersion", version)
		if err := app.Save(session); err != nil {
			t.Fatal(err)
		}
		if answer := send(); answer["ignored"] != true || stored() != "null" && stored() != "" {
			t.Fatalf("%s: %v, stored %s", version, answer, stored())
		}
	}
	session.Set("appVersion", "1.3.1")
	if err := app.Save(session); err != nil {
		t.Fatal(err)
	}
	if answer := send(); answer["ignored"] != nil || !strings.Contains(stored(), `"base":3`) {
		t.Fatalf("1.3.1: %v, stored %s", answer, stored())
	}
	if !wrongKeysApp("1.3.0") || wrongKeysApp("1.3.1") || wrongKeysApp("") || wrongKeysApp("1.2.2") {
		t.Fatal("wrongKeysApp")
	}
}
