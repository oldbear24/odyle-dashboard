package odyle

import (
	"encoding/json"
	"maps"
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
		shown := viewOf[Character](record)
		showCounts(app, shown)
		v, _ := parseJSON(shown.GetString("keys"), "null").(map[string]any)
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
	if _, err := app.DB().NewQuery("UPDATE server_counts SET counts = json_set(counts, '$.invasion.at', '2026-12-01T10:00:00.000Z') WHERE user = {:user}").Bind(dbx.Params{"user": player.Id}).Execute(); err != nil {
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
	if _, err := app.DB().NewQuery("UPDATE server_counts SET counts = json_set(counts, '$.shugo.at', '2026-12-02T08:00:00.000Z') WHERE user = {:user}").Bind(dbx.Params{"user": player.Id}).Execute(); err != nil {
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
		{"no counts", `{}`, 400, "Send at least one count the game showed."},
		{"only unknown counts", `{"abyss":{"base":1}}`, 400, "Send at least one count the game showed."},
		{"not an object", `[3,3]`, 400, "Send at least one count the game showed."},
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

// The Shugo and invasion keys and the Daily Dungeon entries belong to the server: they are kept once for the
// account's characters there, and every one of them shows them, a new one too. The other counts stay with
// the character. No character of another server, region or account shows them.
func TestCountsOfTheServerAreKeptOnce(t *testing.T) {
	app := newTestApp(t)
	player, other := newUser(t, app, "Altkeeper"), newUser(t, app, "Neighbour")
	auth, session := pairedReader(t, app, player)
	character := func(user, name, server, region string) string {
		t.Helper()
		return saved(t, app, "characters", map[string]any{"user": user, "characterName": name, "server": server, "region": region, "value": 75, "confirmed": true}).Id
	}
	main, alt := character(player.Id, "Main", "Lumiel", "GLOBAL_EU"), character(player.Id, "Alt", "Lumiel", "GLOBAL_EU")
	apart := []string{character(player.Id, "Elsewhere", "Gauss", "GLOBAL_EU"), character(player.Id, "Overseas", "Lumiel", "GLOBAL_NA"), character(other.Id, "Theirs", "Lumiel", "GLOBAL_EU")}
	// The counts a character is shown with, as "base+bonus".
	shown := func(id string) map[string]string {
		t.Helper()
		record, err := app.FindRecordById("characters", id)
		if err != nil {
			t.Fatal(err)
		}
		if record.GetInt("value") != 75 {
			t.Fatal("the counts' write touched the Odyle value")
		}
		c := viewOf[Character](record)
		showCounts(app, c)
		out := map[string]string{}
		for name, count := range keysOf(c) {
			out[name] = strconv.FormatInt(count.Base, 10) + "+" + strconv.FormatInt(count.Bonus, 10)
		}
		return out
	}
	want := func(id string, counts map[string]string) {
		t.Helper()
		if got := shown(id); !maps.Equal(got, counts) {
			t.Fatalf("shown %v, want %v", got, counts)
		}
	}
	rows := func(n int64) {
		t.Helper()
		if got, err := app.CountRecords("server_counts"); err != nil || got != n {
			t.Fatalf("%d rows of server counts (%v), want %d", got, err, n)
		}
	}
	send := func(id, keys string) map[string]any {
		t.Helper()
		return ask(t, app, http.MethodPost, "/api/odyle/keys", auth, `{"sessionId":"`+session.Id+`","characterId":"`+id+`","adapter":"global-reference-v2","keys":`+keys+`}`, 200)
	}
	deliver(app)
	own := listen(t, app, player, userTopic+player.Id)
	heard := func() int {
		t.Helper()
		deliver(app)
		_, data, ok := own.next()
		if !ok {
			t.Fatal("heard nothing")
		}
		list, _ := data["characters"].([]any)
		return len(list)
	}

	// The game's own numbers of 24 Dec 2026, from the main's login.
	answer := send(main, `{"nightmare":{"base":8,"bonus":19},"ludra":{"base":0,"bonus":1},"shugo":{"base":0,"bonus":4},"invasion":{"base":1},"daily":{"base":14,"bonus":15},"ascension":{"base":3,"bonus":25}}`)
	if keys, _ := answer["keys"].(map[string]any); len(keys) != 6 {
		t.Fatalf("answered %v", answer)
	}
	server := map[string]string{"shugo": "0+4", "invasion": "1+0", "daily": "14+15", "ascension": "3+25"}
	mains := map[string]string{"nightmare": "8+19", "ludra": "0+1"}
	maps.Copy(mains, server)
	want(main, mains)
	want(alt, server)
	for _, id := range apart {
		want(id, map[string]string{})
	}
	rows(1)
	if n := heard(); n != 2 {
		t.Fatalf("the owner heard of %d characters, want both of the server", n)
	}
	// Then the alt's: its own counts are news of it alone.
	send(alt, `{"nightmare":{"base":14,"bonus":8},"ludra":{"base":1},"shugo":{"base":0,"bonus":4},"invasion":{"base":1},"daily":{"base":14,"bonus":15},"ascension":{"base":3,"bonus":25}}`)
	want(main, mains)
	alts := map[string]string{"nightmare": "14+8", "ludra": "1+0"}
	maps.Copy(alts, server)
	want(alt, alts)
	rows(1)
	if n := heard(); n != 1 {
		t.Fatalf("the owner heard of %d characters, want the alt", n)
	}
	// The same again is no news.
	send(alt, `{"nightmare":{"base":14,"bonus":8},"daily":{"base":14,"bonus":15}}`)
	deliver(app)
	own.quiet()

	// A key and an Ascension Trial spent on the main show on the alt, and on a character saved afterwards.
	send(main, `{"shugo":{"base":0,"bonus":3},"ascension":{"base":2,"bonus":25}}`)
	fresh := character(player.Id, "Fresh", "Lumiel", "GLOBAL_EU")
	if a, f := shown(alt)["shugo"], shown(fresh)["shugo"]; a != "0+3" || f != "0+3" {
		t.Fatalf("the alt shows %s, the new character %s", a, f)
	}
	if a, f := shown(alt)["ascension"], shown(fresh)["ascension"]; a != "2+25" || f != "2+25" {
		t.Fatalf("the alt shows %s Ascension Trials, the new character %s", a, f)
	}
	// Another server has counts of its own.
	send(apart[0], `{"shugo":{"base":2}}`)
	want(apart[0], map[string]string{"shugo": "2+0"})
	if got := shown(main)["shugo"]; got != "0+3" {
		t.Fatalf("the main shows %s", got)
	}
	rows(2)

	// The counts go with the last character of their server.
	remove := func(ids ...string) {
		t.Helper()
		for _, id := range ids {
			record, err := app.FindRecordById("characters", id)
			if err != nil {
				t.Fatal(err)
			}
			if err := app.Delete(record); err != nil {
				t.Fatal(err)
			}
		}
	}
	remove(main, alt)
	rows(2)
	remove(fresh)
	rows(1)
	remove(apart[0])
	rows(0)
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
		shown := viewOf[Character](record)
		showCounts(app, shown)
		return shown.GetString("keys")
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
