package odyle

import (
	"net/http"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// setMembership settles an account's membership answer as a game report would.
func setMembership(t *testing.T, app core.App, userId, answer string) {
	t.Helper()
	user, err := app.FindRecordById("users", userId)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := settleMembership(app, user, answer); err != nil {
		t.Fatal(err)
	}
}

// Only the game says whether an account has the membership (3.0.0): the end it reports settles each
// character's cap, rooms see the cap and never the answer, and players have no route to answer it.
func TestTheGamesMembershipSettlesEachCharactersCap(t *testing.T) {
	app := newTestApp(t)
	if _, err := writeSettings(app, body{"portraitsPaused": true}); err != nil {
		t.Fatal(err)
	}
	player, lead := newUser(t, app, "Player"), newUser(t, app, "Lead")
	room := saved(t, app, "party_rooms", map[string]any{"owner": lead.Id, "name": "Raid", "cost": 40})
	saved(t, app, "room_members", map[string]any{"room": room.Id, "user": lead.Id, "role": "owner"})
	main, alt := newGameCharacter(t, app, player.Id, "Main"), newGameCharacter(t, app, player.Id, "Alt")
	sharingMember(t, app, map[string]any{"room": room.Id, "user": player.Id, "role": "reporter"}, main)
	capOf := func(id string) int64 {
		t.Helper()
		c, err := app.FindRecordById("characters", id)
		if err != nil {
			t.Fatal(err)
		}
		return c.GetInt64("answeredCap")
	}
	auth := tokenOf(t, player)
	// A new account starts without the membership: every character of the account is capped at 560.
	if capOf(main) != 560 || capOf(alt) != 560 || ask(t, app, "GET", "/api/odyle/account", auth, "", 200)["membership"] != "no" {
		t.Fatalf("no membership by default: caps %d %d", capOf(main), capOf(alt))
	}
	// Players no longer answer it themselves.
	ask(t, app, http.MethodPost, "/api/odyle/membership", auth, `{"membership":"yes"}`, 404)
	// Rooms see the cap of the shared character, never the answer.
	snapshot := ask(t, app, "GET", "/api/odyle/snapshot/"+room.Id, tokenOf(t, lead), "", 200)
	members, _ := snapshot["members"].([]any)
	found := false
	for _, m := range members {
		member := m.(map[string]any)
		if _, leaked := member["membership"]; leaked {
			t.Fatal("the answer reached the room")
		}
		for _, c := range member["characters"].([]any) {
			if c.(map[string]any)["answeredCap"] == float64(560) {
				found = true
			}
		}
	}
	if !found {
		t.Fatalf("snapshot %v", snapshot)
	}
	// The game reports the membership: the largest cap; a character saved later gets it too.
	reader, session := pairedReader(t, app, player)
	ask(t, app, http.MethodPost, "/api/odyle/game-membership", reader, `{"sessionId":"`+session.Id+`","adapter":"global-reference-v2","until":"`+iso(time.Now().Add(20*24*time.Hour))+`"}`, 200)
	later := newGameCharacter(t, app, player.Id, "Later")
	if capOf(main) != 840 || capOf(later) != 840 {
		t.Fatalf("caps %d %d", capOf(main), capOf(later))
	}
	// New caps under Game settings move the answered ones with them.
	if _, err := writeSettings(app, body{"clock": map[string]any{"tickHours": []any{1.0, 4.0}, "tick": 15.0, "caps": []any{500.0, 900.0}, "paused": false}}); err != nil {
		t.Fatal(err)
	}
	if capOf(main) != 900 || capOf(newGameCharacter(t, app, lead.Id, "Lead")) != 500 {
		t.Fatalf("after new caps %d", capOf(main))
	}
	if export := ask(t, app, "GET", "/api/odyle/export", auth, "", 200); export["membership"] != "yes" || export["membershipUntil"] == "" {
		t.Fatalf("export: %v %v", export["membership"], export["membershipUntil"])
	}
}

func TestCapAlertsAndTheClockCheckUseTheAnsweredCap(t *testing.T) {
	rules := defaultClock()
	if got := capsFor(answeredCap("no", rules.Caps), 0, rules.Caps); len(got) != 1 || got[0] != 560 {
		t.Fatalf("no: %v", got)
	}
	if got := capsFor(answeredCap("yes", rules.Caps), 0, rules.Caps); len(got) != 1 || got[0] != 840 {
		t.Fatalf("yes: %v", got)
	}
	if got := capsFor(answeredCap("", rules.Caps), 0, rules.Caps); len(got) != 2 {
		t.Fatalf("open: %v", got)
	}
	if answeredCap("yes", nil) != 0 {
		t.Fatal("no caps, no answer")
	}
}
