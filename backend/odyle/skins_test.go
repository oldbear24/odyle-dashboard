package odyle

import (
	"fmt"
	"net/http"
	"os"
	"regexp"
	"slices"
	"testing"
	"time"
)

func TestAccountsKeepTheSkinTheyChose(t *testing.T) {
	app := newTestApp(t)
	user, other := newUser(t, app, "Skinned"), newUser(t, app, "Plain")
	auth := tokenOf(t, user)
	deliver(app)
	own, theirs := listen(t, app, user, userTopic+user.Id), listen(t, app, other, userTopic+other.Id)
	skinOf := func() string {
		t.Helper()
		record := ask(t, app, http.MethodPost, "/api/collections/users/auth-refresh", auth, "", 200)["record"].(map[string]any)
		skin, ok := record["skin"].(string)
		if !ok {
			t.Fatalf("the sign-in brings no skin: %v", record)
		}
		return skin
	}

	// None chosen: the sign-in says so, and each browser keeps its own.
	if got := skinOf(); got != "" {
		t.Fatalf("skin %q before any was chosen", got)
	}
	if out := ask(t, app, http.MethodPost, "/api/odyle/skin", auth, `{"skin":"velvet"}`, 400); out["message"] != "Choose one of the skins offered." {
		t.Fatalf("answer %v", out)
	}
	if out := ask(t, app, http.MethodPost, "/api/odyle/skin", auth, `{"skin":"midnight"}`, 200); out["skin"] != "midnight" {
		t.Fatalf("answer %v", out)
	}
	deliver(app)
	if _, data, ok := own.next(); !ok || data["skin"] != "midnight" {
		t.Fatalf("its dashboards heard %v %v", ok, data)
	}
	if _, data, ok := theirs.next(); ok {
		t.Fatalf("another account heard %v", data)
	}
	if got := skinOf(); got != "midnight" {
		t.Fatalf("skin %q after choosing midnight", got)
	}
	// Ivory is a choice like the others: other dashboards of the account go back to it.
	ask(t, app, http.MethodPost, "/api/odyle/skin", auth, `{"skin":"ivory"}`, 200)
	if got := skinOf(); got != "ivory" {
		t.Fatalf("skin %q after choosing ivory", got)
	}
	exported := ask(t, app, http.MethodGet, "/api/odyle/export", auth, "", 200)["account"].(map[string]any)
	if exported["skin"] != "ivory" || exported["seasonSkinOff"] != "" {
		t.Fatalf("export %v", exported)
	}
}

// In a season everyone wears its skin over the one they chose: a lasting skin chosen with the
// season turns the season's off for that season and keeps the choice; the season's own skin turns
// it on again and keeps the lasting one for after it. A season the dashboard cannot be in is refused.
func TestASeasonsSkinIsTurnedOffForThatSeason(t *testing.T) {
	app := newTestApp(t)
	user := newUser(t, app, "Festive")
	auth := tokenOf(t, user)
	deliver(app)
	own := listen(t, app, user, userTopic+user.Id)
	season := fmt.Sprintf("christmas-%d", time.Now().Year())
	record := func() map[string]any {
		t.Helper()
		return ask(t, app, http.MethodPost, "/api/collections/users/auth-refresh", auth, "", 200)["record"].(map[string]any)
	}
	heard := func(skin, off string) {
		t.Helper()
		deliver(app)
		if _, data, ok := own.next(); !ok || data["skin"] != skin || data["seasonSkinOff"] != off {
			t.Fatalf("its dashboards heard %v %v, want %q %q", ok, data, skin, off)
		}
	}
	if r := record(); r["seasonSkinOff"] != "" {
		t.Fatalf("the season is off before anything was chosen: %v", r)
	}

	// Turned off: the account wears Emerald for the rest of this season.
	out := ask(t, app, http.MethodPost, "/api/odyle/skin", auth, `{"skin":"emerald","season":"`+season+`"}`, 200)
	if out["skin"] != "emerald" || out["seasonSkinOff"] != season {
		t.Fatalf("answer %v", out)
	}
	heard("emerald", season)
	if r := record(); r["skin"] != "emerald" || r["seasonSkinOff"] != season {
		t.Fatalf("the sign-in brings %v", r)
	}
	// On again: Emerald waits for after the season.
	out = ask(t, app, http.MethodPost, "/api/odyle/skin", auth, `{"skin":"christmas"}`, 200)
	if out["skin"] != "emerald" || out["seasonSkinOff"] != "" {
		t.Fatalf("answer %v", out)
	}
	heard("emerald", "")
	// A lasting skin chosen out of every season leaves the season alone.
	ask(t, app, http.MethodPost, "/api/odyle/skin", auth, `{"skin":"midnight"}`, 200)
	heard("midnight", "")
	for _, wrong := range []string{"christmas-1999", "halloween-2026", "christmas", "christmas-26", `christmas-2026"`} {
		if out := ask(t, app, http.MethodPost, "/api/odyle/skin", auth, `{"skin":"ivory","season":`+fmt.Sprintf("%q", wrong)+`}`, 400); out["message"] != "Choose one of the seasons offered." {
			t.Fatalf("season %q: answer %v", wrong, out)
		}
	}
	if r := record(); r["skin"] != "midnight" || r["seasonSkinOff"] != "" {
		t.Fatalf("a refused season changed the account: %v", r)
	}
	if exported := ask(t, app, http.MethodGet, "/api/odyle/export", auth, "", 200)["account"].(map[string]any); exported["seasonSkinOff"] != "" {
		t.Fatalf("export %v", exported)
	}
}

// The account takes the skins the dashboard offers (src/skins.js), no more and no fewer.
func TestSkinsAreTheDashboards(t *testing.T) {
	raw, err := os.ReadFile("../../src/skins.js")
	if err != nil {
		t.Fatal(err)
	}
	ids := []string{}
	for _, m := range regexp.MustCompile(`(?m)^\s+id: '([a-z]+)',`).FindAllStringSubmatch(string(raw), -1) {
		ids = append(ids, m[1])
	}
	if !slices.Equal(ids, skins) {
		t.Fatalf("the dashboard offers %v, the account takes %v", ids, skins)
	}
	seasonal := []string{}
	for _, m := range regexp.MustCompile(`(?m)^\s+id: '([a-z]+)',\n(?:\s+[a-z]+: .*\n)*?\s+season: \{`).FindAllStringSubmatch(string(raw), -1) {
		seasonal = append(seasonal, m[1])
	}
	if !slices.Equal(seasonal, seasonSkins) {
		t.Fatalf("the dashboard's seasons are %v, the account's %v", seasonal, seasonSkins)
	}
}
