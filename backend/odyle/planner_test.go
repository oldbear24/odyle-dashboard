package odyle

import (
	"reflect"
	"testing"
	"time"
)

func TestThePlannerListsOnlyTheAccountsOwnRuns(t *testing.T) {
	app := newTestApp(t)
	if _, err := writeSettings(app, body{"portraitsPaused": true, "catalog": []any{
		map[string]any{"name": "Sanctuary", "cost": float64(80), "unconfirmed": true},
		map[string]any{"name": "Fire Temple"},
	}}); err != nil {
		t.Fatal(err)
	}
	// A party of one, smaller than the catalog takes, so the second to go waits for a place.
	rules := readSettings(app)
	rules.Dungeons[0].PartySize = 1
	me, mate := newUser(t, app, "Me"), newUser(t, app, "Mate")
	character := func(user, name string) string {
		return saved(t, app, "characters", map[string]any{"user": user, "characterName": name, "server": "EU", "region": "GLOBAL_EU", "parserVersion": "global-reference-v2", "value": 100, "confirmed": true}).Id
	}
	first, second, theirs := character(me.Id, "First"), character(me.Id, "Second"), character(mate.Id, "Theirs")
	room := saved(t, app, "party_rooms", map[string]any{"owner": mate.Id, "name": "Raid night", "cost": 40})
	other := saved(t, app, "party_rooms", map[string]any{"owner": mate.Id, "name": "Not mine", "cost": 40})
	mine := sharingMember(t, app, map[string]any{"room": room.Id, "user": me.Id, "role": "reporter"}, first, second)
	mates := sharingMember(t, app, map[string]any{"room": room.Id, "user": mate.Id, "role": "owner"}, theirs)
	away := sharingMember(t, app, map[string]any{"room": other.Id, "user": mate.Id, "role": "owner"}, theirs)

	at := time.Now()
	run := func(room, planner, dungeon string, in time.Duration, picks map[string]string, going ...string) string {
		return saved(t, app, "room_runs", map[string]any{"room": room, "dungeon": dungeon, "startsAt": stamp(at.Add(in)), "plannedBy": planner, "attendees": going, "picks": picks}).Id
	}
	picked := run(room.Id, mates.Id, "sanctuary", time.Hour, map[string]string{mine.Id: second, mates.Id: theirs}, mine.Id, mates.Id)
	queued := run(room.Id, mates.Id, "Sanctuary", 2*time.Hour, nil, mates.Id, mine.Id)
	// A pick of a character no longer shared there counts for nothing.
	open := run(room.Id, mates.Id, "Fire Temple", 3*time.Hour, map[string]string{mine.Id: theirs}, mine.Id)
	over := run(room.Id, mates.Id, "Fire Temple", -2*time.Hour, nil, mine.Id)
	// Not mine: a run I do not go to, one of a room I am not in, one long over and one too far ahead.
	run(room.Id, mates.Id, "Fire Temple", time.Hour, nil, mates.Id)
	run(other.Id, away.Id, "Fire Temple", time.Hour, nil, away.Id)
	run(room.Id, mates.Id, "Fire Temple", -3*time.Hour, nil, mine.Id)
	run(room.Id, mates.Id, "Fire Temple", 61*24*time.Hour, nil, mine.Id)

	runs, err := plannerRuns(app, rules, me.Id, at)
	if err != nil {
		t.Fatal(err)
	}
	want := []plannerRun{
		{Id: over, Dungeon: "Fire Temple", Cost: 40, Characters: []string{first, second}},
		{Id: picked, Dungeon: "sanctuary", Cost: 80, Unconfirmed: true, Picked: true, Characters: []string{second}},
		{Id: queued, Dungeon: "Sanctuary", Cost: 80, Unconfirmed: true, Characters: []string{first, second}, Waiting: true},
		{Id: open, Dungeon: "Fire Temple", Cost: 40, Characters: []string{first, second}},
	}
	for i := range runs {
		if runs[i].RoomId != room.Id || runs[i].Room != "Raid night" || runs[i].StartsAt == "" {
			t.Errorf("run %d: %+v", i, runs[i])
		}
		runs[i].RoomId, runs[i].Room, runs[i].StartsAt = "", "", ""
	}
	if !reflect.DeepEqual(runs, want) {
		t.Fatalf("runs:\n%+v\nwant\n%+v", runs, want)
	}

	// The spends the reader named lately, of my characters only.
	type row = struct {
		value, delta int64
		kind         string
		at           time.Time
	}
	addKinds(t, app, first, []row{{60, -40, "spend", at.Add(-90 * time.Minute)}, {20, -40, "spend", at.Add(-10 * time.Minute)}, {35, 15, "regen", at.Add(-5 * time.Minute)}})
	addKinds(t, app, second, []row{{20, -80, "spend", at.Add(-70 * time.Minute)}})
	addKinds(t, app, theirs, []row{{20, -80, "spend", at.Add(-10 * time.Minute)}})
	spends, err := plannerSpends(app, me.Id, at)
	if err != nil {
		t.Fatal(err)
	}
	if len(spends) != 2 || spends[0].Character != second || spends[0].Amount != 80 || spends[1].Character != first || spends[1].Amount != 40 || spends[1].At == "" {
		t.Fatalf("spends: %+v", spends)
	}

	// An account without rooms or characters gets empty lists.
	nobody := newUser(t, app, "Nobody")
	if runs, err := plannerRuns(app, rules, nobody.Id, at); err != nil || runs == nil || len(runs) != 0 {
		t.Fatalf("no rooms: %+v %v", runs, err)
	}
	if spends, err := plannerSpends(app, nobody.Id, at); err != nil || spends == nil || len(spends) != 0 {
		t.Fatalf("no characters: %+v %v", spends, err)
	}
}
