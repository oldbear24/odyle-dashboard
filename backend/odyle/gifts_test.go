package odyle

import (
	"fmt"
	"strings"
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// giftBody is a gift as the Card reading page sends it.
func giftBody(id, to string, readings int, message string) string {
	return fmt.Sprintf(`{"id":%q,%s,"readings":%d,"message":%q}`, id, to, readings, message)
}

func operatorAuth(t *testing.T, app core.App) map[string]string {
	t.Helper()
	token, err := newOperator(t, app).NewAuthToken()
	if err != nil {
		t.Fatal(err)
	}
	return map[string]string{"Authorization": token}
}

// A gift adds its readings to each account picked at once, once however often it is sent, tells the
// account's open dashboards and its rooms list until the player puts it away, and is in the audit
// log and the player's export.
func TestSuperusersGiveCardReadings(t *testing.T) {
	app := newTestApp(t)
	admin := operatorAuth(t, app)
	kai, mira, other := newUser(t, app, "Kai"), newUser(t, app, "Mira"), newUser(t, app, "Other")
	setReadings(t, app, kai.Id, 2)
	news := listen(t, app, kai, userTopic+kai.Id)
	auth := tokenOf(t, kai)
	if waiting := ask(t, app, "GET", "/api/odyle/rooms", auth, "", 200)["gifts"].([]any); len(waiting) != 0 {
		t.Fatalf("gifts before any: %v", waiting)
	}
	gift := giftBody("gift-0001", `"users":["`+kai.Id+`","`+mira.Id+`","`+kai.Id+`"]`, 3, "  Merry   Christmas! ")
	out := ask(t, app, "POST", "/api/odyle/admin/gifts", admin, gift, 200)
	if out["given"].(float64) != 2 || out["accounts"].(float64) != 3 {
		t.Fatalf("answer %v", out)
	}
	if k, m, o := readingsOf(t, app, kai.Id), readingsOf(t, app, mira.Id), readingsOf(t, app, other.Id); k != 5 || m != 3 || o != 0 {
		t.Fatalf("readings %d, %d, %d", k, m, o)
	}
	_, data, ok := news.next()
	if !ok {
		t.Fatal("no news of the gift")
	}
	told := data["gifts"].([]any)[0].(map[string]any)
	if told["readings"].(float64) != 3 || told["message"] != "Merry Christmas!" {
		t.Fatalf("news %v", data)
	}
	// Sent again, it gives nothing twice.
	if out := ask(t, app, "POST", "/api/odyle/admin/gifts", admin, gift, 200); out["given"].(float64) != 0 || readingsOf(t, app, kai.Id) != 5 {
		t.Fatalf("given twice: %v", out)
	}
	sent := out["gifts"].([]any)[0].(map[string]any)
	if sent["accounts"].(float64) != 2 || sent["seen"].(float64) != 0 || fmt.Sprint(sent["names"]) != "[Kai Mira]" || sent["everyone"] != false {
		t.Fatalf("sent %v", sent)
	}
	// It waits in the rooms list, whoever's it is, until its player puts it away.
	id := ask(t, app, "GET", "/api/odyle/rooms", auth, "", 200)["gifts"].([]any)[0].(map[string]any)["id"].(string)
	if id != told["id"] {
		t.Fatalf("waiting %s, told %v", id, told)
	}
	ask(t, app, "POST", "/api/odyle/gift-seen", tokenOf(t, mira), `{"ids":["`+id+`"]}`, 200)
	if waiting := ask(t, app, "GET", "/api/odyle/rooms", auth, "", 200)["gifts"].([]any); len(waiting) != 1 {
		t.Fatalf("another player put it away: %v", waiting)
	}
	if out := ask(t, app, "POST", "/api/odyle/gift-seen", auth, `{"ids":["`+id+`"]}`, 200); len(out["gifts"].([]any)) != 0 {
		t.Fatalf("still waits: %v", out)
	}
	if _, data, ok := news.next(); !ok || len(data["gifts"].([]any)) != 0 {
		t.Fatalf("other tabs hear %v", data)
	}
	if readingsOf(t, app, kai.Id) != 5 {
		t.Fatal("putting the note away took readings")
	}
	ask(t, app, "POST", "/api/odyle/gift-seen", auth, `{"ids":[]}`, 400)
	// Who saw it: those who did not yet come first.
	who := ask(t, app, "GET", "/api/odyle/admin/gifts/gift-0001", admin, "", 200)["accounts"].([]any)
	if len(who) != 2 || who[0].(map[string]any)["displayName"] != "Mira" || who[0].(map[string]any)["seenAt"] != "" || who[1].(map[string]any)["seenAt"] == "" {
		t.Fatalf("recipients %v", who)
	}
	entries, err := app.FindRecordsByFilter("odyle_audit", "kind = 'card-gift'", "", 0, 0)
	if err != nil || len(entries) != 1 || entries[0].GetString("summary") != "Gave 3 card readings to Kai, Mira: “Merry Christmas!”" {
		t.Fatalf("audit %v %v", entries, err)
	}
	exported := ask(t, app, "GET", "/api/odyle/export", auth, "", 200)["fortune"].(map[string]any)["gifts"].([]any)
	if len(exported) != 1 || exported[0].(map[string]any)["message"] != "Merry Christmas!" || exported[0].(map[string]any)["seenAt"] == "" {
		t.Fatalf("export %v", exported)
	}
	// Gifts go with the account.
	if err := app.Delete(kai); err != nil {
		t.Fatal(err)
	}
	if n := countOf(t, app, "card_gifts"); n != 1 {
		t.Fatalf("%d gifts left", n)
	}
}

// Everyone gets it with one send, accounts made later do not.
func TestAGiftForEveryone(t *testing.T) {
	app := newTestApp(t)
	admin := operatorAuth(t, app)
	ask(t, app, "POST", "/api/odyle/admin/gifts", admin, giftBody("gift-none", `"everyone":true`, 1, ""), 400)
	first, second := newUser(t, app, "First"), newUser(t, app, "Second")
	out := ask(t, app, "POST", "/api/odyle/admin/gifts", admin, giftBody("gift-all1", `"everyone":true`, 1, ""), 200)
	sent := out["gifts"].([]any)[0].(map[string]any)
	if out["given"].(float64) != 2 || sent["everyone"] != true || len(sent["names"].([]any)) != 0 {
		t.Fatalf("answer %v", out)
	}
	late := newUser(t, app, "Late")
	if a, b, c := readingsOf(t, app, first.Id), readingsOf(t, app, second.Id), readingsOf(t, app, late.Id); a != 1 || b != 1 || c != 0 {
		t.Fatalf("readings %d, %d, %d", a, b, c)
	}
	entries, _ := app.FindRecordsByFilter("odyle_audit", "kind = 'card-gift'", "", 0, 0)
	if len(entries) != 1 || entries[0].GetString("summary") != "Gave 1 card reading to every account (2)" {
		t.Fatalf("audit %v", entries)
	}
}

// A gift that is wrong gives nobody anything, and only superusers give any.
func TestGiftsRefused(t *testing.T) {
	app := newTestApp(t)
	admin, kai := operatorAuth(t, app), newUser(t, app, "Kai")
	to := `"users":["` + kai.Id + `"]`
	for name, bad := range map[string]string{
		"no id":        giftBody("", to, 1, ""),
		"nobody":       giftBody("gift-0001", `"users":[]`, 1, ""),
		"no readings":  giftBody("gift-0001", to, 0, ""),
		"too many":     giftBody("gift-0001", to, 21, ""),
		"half a one":   `{"id":"gift-0001",` + to + `,"readings":1.5}`,
		"long message": giftBody("gift-0001", to, 1, strings.Repeat("a", 201)),
		"no text":      `{"id":"gift-0001",` + to + `,"readings":1,"message":5}`,
	} {
		t.Run(name, func(t *testing.T) { ask(t, app, "POST", "/api/odyle/admin/gifts", admin, bad, 400) })
	}
	// One account gone: the others get nothing either.
	ask(t, app, "POST", "/api/odyle/admin/gifts", admin, giftBody("gift-0001", `"users":["`+kai.Id+`","gone00000000000"]`, 1, ""), 404)
	good := giftBody("gift-0001", to, 1, "")
	ask(t, app, "POST", "/api/odyle/admin/gifts", tokenOf(t, kai), good, 403)
	ask(t, app, "POST", "/api/odyle/admin/gifts", nil, good, 401)
	for _, path := range []string{"", "/accounts?q=kai", "/gift-0001"} {
		ask(t, app, "GET", "/api/odyle/admin/gifts"+path, tokenOf(t, kai), "", 403)
	}
	if readingsOf(t, app, kai.Id) != 0 || countOf(t, app, "card_gifts") != 0 {
		t.Fatal("a refused gift gave readings")
	}
}

// Accounts are found by their display name or a character's, and one that owns every deck colour is
// marked: its readings wait for new ones.
func TestGiftAccountsAreFound(t *testing.T) {
	app := newTestApp(t)
	admin, kai, mira := operatorAuth(t, app), newUser(t, app, "Kai"), newUser(t, app, "Mira_1")
	saved(t, app, "characters", map[string]any{"user": mira.Id, "characterName": "Kaisa", "server": "Lumiel", "region": "GLOBAL_EU"})
	ownAllBut(t, app, kai.Id)
	setReadings(t, app, kai.Id, 4)
	found := ask(t, app, "GET", "/api/odyle/admin/gifts/accounts?q=KAI", admin, "", 200)["accounts"].([]any)
	if len(found) != 2 {
		t.Fatalf("found %v", found)
	}
	first, second := found[0].(map[string]any), found[1].(map[string]any)
	if first["id"] != kai.Id || first["full"] != true || first["readings"].(float64) != 4 || len(first["characters"].([]any)) != 0 {
		t.Fatalf("first %v", first)
	}
	if second["id"] != mira.Id || second["full"] != false || fmt.Sprint(second["characters"]) != "[Kaisa]" {
		t.Fatalf("second %v", second)
	}
	for q, n := range map[string]int{"": 0, "%25": 0, "a_1": 1, "nobody": 0} {
		if found := ask(t, app, "GET", "/api/odyle/admin/gifts/accounts?q="+q, admin, "", 200)["accounts"].([]any); len(found) != n {
			t.Errorf("%q found %v", q, found)
		}
	}
}
