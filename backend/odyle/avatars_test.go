package odyle

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tests"
)

// discordStandIn stands in for Discord's OAuth endpoints and its CDN: the user it answers with
// has the given id and avatar hash (none while it is ""), and the CDN sends a one-pixel PNG
// unless it is broken. It counts the avatars downloaded.
type discordStandIn struct {
	mu        sync.Mutex
	id, hash  string
	broken    bool
	downloads atomic.Int32
}

func (d *discordStandIn) set(id, hash string, broken bool) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.id, d.hash, d.broken = id, hash, broken
}

func (d *discordStandIn) serve(t *testing.T) string {
	png, _ := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		d.mu.Lock()
		id, hash, broken := d.id, d.hash, d.broken
		d.mu.Unlock()
		switch {
		case r.URL.Path == "/token":
			w.Header().Set("Content-Type", "application/json")
			w.Write([]byte(`{"access_token":"test-discord-access","token_type":"Bearer","expires_in":3600}`))
		case r.URL.Path == "/user":
			user := map[string]any{"id": id, "username": "tester" + id, "global_name": "Tester", "email": id + "@test.invalid", "verified": true, "avatar": nil}
			if hash != "" {
				user["avatar"] = hash
			}
			json.NewEncoder(w).Encode(user)
		case r.URL.Path == "/avatars/"+id+"/"+hash+".png" && r.URL.Query().Get("size") == "128":
			d.downloads.Add(1)
			if broken {
				w.WriteHeader(http.StatusInternalServerError)
				return
			}
			w.Header().Set("Content-Type", "image/png")
			w.Write(png)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	t.Cleanup(server.Close)
	t.Setenv("DISCORD_AVATAR_URL", server.URL)
	return server.URL
}

// A Discord sign-in keeps the account's Discord avatar: downloaded when the account is made and
// whenever Discord names another one, kept while Discord's cannot be downloaded, forgotten once
// the Discord account has none. Nothing else of a new account comes from the sign-in request.
func TestDiscordSignInKeepsTheDiscordAvatar(t *testing.T) {
	discord := &discordStandIn{}
	base := discord.serve(t)
	app := newTestApp(t)
	users, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatal(err)
	}
	users.OAuth2.Enabled = true
	users.OAuth2.Providers = []core.OAuth2ProviderConfig{{Name: "discord", ClientId: "test-application", ClientSecret: "test-only-secret", TokenURL: base + "/token", UserInfoURL: base + "/user"}}
	if err := app.Save(users); err != nil {
		t.Fatal(err)
	}
	signIn := func(createData string) map[string]any {
		t.Helper()
		body := `{"provider":"discord","code":"valid-test-discord-code","codeVerifier":"` + strings.Repeat("a", 43) + `","redirectURL":"http://127.0.0.1/api/oauth2-redirect","createData":` + createData + `}`
		record, _ := ask(t, app, http.MethodPost, "/api/collections/users/auth-with-oauth2", nil, body, 200)["record"].(map[string]any)
		if record == nil {
			t.Fatal("the sign-in answered no record")
		}
		if _, ok := record["avatarHash"]; ok {
			t.Fatal("the sign-in answered the hidden avatarHash")
		}
		return record
	}
	stored := func(id string) *core.Record {
		t.Helper()
		user, err := app.FindRecordById("users", id)
		if err != nil {
			t.Fatal(err)
		}
		return user
	}
	exists := func(user *core.Record, name string) bool {
		t.Helper()
		fsys, err := app.NewFilesystem()
		if err != nil {
			t.Fatal(err)
		}
		defer fsys.Close()
		there, err := fsys.Exists(user.BaseFilesPath() + "/" + name)
		if err != nil {
			t.Fatal(err)
		}
		return there
	}
	first, second := strings.Repeat("1", 32), "a_"+strings.Repeat("2", 32)

	discord.set("100000000000000001", first, false)
	record := signIn(`{"displayName":"Adventurer","membership":"yes","lastActiveAt":"2099-01-01 00:00:00.000Z","avatar":"elsewhere.png","avatarHash":"forged"}`)
	id, avatar := record["id"].(string), record["avatar"].(string)
	user := stored(id)
	if avatar == "" || user.GetString("avatar") != avatar || user.GetString("avatarHash") != first || !exists(user, avatar) || discord.downloads.Load() != 1 {
		t.Fatalf("a new account did not get its Discord avatar: %q, %q, %d downloads", avatar, user.GetString("avatarHash"), discord.downloads.Load())
	}
	if user.GetString("displayName") != "Adventurer" || user.GetString("membership") != "no" || strings.HasPrefix(user.GetString("lastActiveAt"), "2099") {
		t.Fatal("a new account took more than its display name from the sign-in request")
	}
	(&tests.ApiScenario{Name: "the avatar's file", Method: http.MethodGet, URL: "/api/files/users/" + id + "/" + avatar, ExpectedStatus: 200, ExpectedContent: []string{"PNG"},
		TestAppFactory: func(testing.TB) *tests.TestApp { return app }, DisableTestAppCleanup: true}).Test(t)

	// The same picture is not downloaded again.
	if again := signIn(`{"displayName":"Adventurer"}`); again["id"] != id || again["avatar"] != avatar || discord.downloads.Load() != 1 {
		t.Fatalf("an unchanged avatar was downloaded again: %v, %d downloads", again["avatar"], discord.downloads.Load())
	}

	// Another picture replaces it, in the sign-in's own answer.
	discord.set("100000000000000001", second, false)
	changed := signIn(`{"displayName":"Adventurer"}`)
	if user = stored(id); changed["avatar"] == avatar || changed["avatar"] != user.GetString("avatar") || user.GetString("avatarHash") != second || exists(user, avatar) || !exists(user, user.GetString("avatar")) {
		t.Fatalf("a changed avatar was not kept: %v, %q", changed["avatar"], user.GetString("avatarHash"))
	}
	avatar = user.GetString("avatar")

	// A picture Discord does not send keeps the one the account has, and never stops the sign-in.
	discord.set("100000000000000001", strings.Repeat("3", 32), true)
	if kept := signIn(`{"displayName":"Adventurer"}`); kept["avatar"] != avatar || stored(id).GetString("avatarHash") != second {
		t.Fatalf("a failed download changed the avatar: %v", kept["avatar"])
	}

	// A Discord account without an avatar of its own leaves none.
	discord.set("100000000000000001", "", false)
	if none := signIn(`{"displayName":"Adventurer"}`); none["avatar"] != "" || stored(id).GetString("avatarHash") != "" || exists(user, avatar) {
		t.Fatalf("a removed Discord avatar was kept: %v", none["avatar"])
	}

	// A new account whose picture Discord does not send is made without one.
	discord.set("100000000000000002", first, true)
	if other := signIn(`{"displayName":"Adventurer"}`); other["id"] == id || other["avatar"] != "" || stored(other["id"].(string)).GetString("avatarHash") != "" {
		t.Fatalf("a new account without its picture: %v", other)
	}
}
