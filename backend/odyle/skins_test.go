package odyle

import (
	"net/http"
	"os"
	"regexp"
	"slices"
	"testing"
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
	if exported["skin"] != "ivory" {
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
}
