package odyle

import (
	"encoding/json"
	"math"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"
)

// Fuzz tests: go test runs their seeds; CI also fuzzes each for a few seconds
// (go test -run '^$' -fuzz '^FuzzName$' -fuzztime 10s ./odyle).

func FuzzTextLimits(f *testing.F) {
	for _, s := range []string{"", " Lumiel ", "a\u00a0b \t c", "😀😀x", "x\ufeffy", "\u2028\u3000", "\xff\xfe", "\u202eevil", "a\u200bb", "👩\u200d💻"} {
		f.Add(s, 3)
	}
	f.Fuzz(func(t *testing.T, s string, n int) {
		n = int(math.Abs(float64(n % 200)))
		short := cut(s, n)
		if length(short) > n {
			t.Fatalf("cut(%q, %d) = %q, %d units", s, n, short, length(short))
		}
		if length(s) <= n && short != s {
			t.Fatalf("cut(%q, %d) changed a short text to %q", s, n, short)
		}
		if trim(trim(s)) != trim(s) || collapse(collapse(s)) != collapse(s) {
			t.Fatalf("trim or collapse of %q is not stable", s)
		}
		if got, err := text(s, "Name", n); err == nil && (got != trim(got) || got == "" || length(got) > n || strings.ContainsFunc(got, invisible)) {
			t.Fatalf("text(%q, %d) accepted %q", s, n, got)
		}
		if strings.ContainsFunc(collapse(s), invisible) {
			t.Fatalf("collapse(%q) kept an invisible character", s)
		}
	})
}

// The information board keeps its lines but never an invisible character, a carriage return, a
// line ending in a space or two empty lines in a row, and reads the same when saved again.
func FuzzBoard(f *testing.F) {
	for _, s := range []string{"", " \n\n ", "Raid at 20:00\r\n\r\n\r\nBring potions  \n  - food", "a\u202eb\u200b\rc", "\xff\xfe\n\u2028x", strings.Repeat("😀", 1001)} {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, s string) {
		got, err := boardText(s)
		if err != nil {
			return
		}
		if length(got) > 2000 || strings.ContainsFunc(got, invisible) || strings.Contains(got, "\r") || strings.Contains(got, "\n\n\n") || strings.HasPrefix(got, "\n") || strings.HasSuffix(got, "\n") {
			t.Fatalf("boardText(%q) = %q", s, got)
		}
		for _, line := range strings.Split(got, "\n") {
			if line != strings.TrimRightFunc(line, isSpace) {
				t.Fatalf("boardText(%q) kept spaces at the end of %q", s, line)
			}
		}
		if again, err := boardText(got); err != nil || again != got {
			t.Fatalf("boardText(%q) = %q, then %q (%v)", s, got, again, err)
		}
	})
}

func FuzzParseDate(f *testing.F) {
	for _, s := range []string{"2026-10-15T12:00:00.000Z", "2026-10-15 12:00", "2026-02-30T10:00:00Z", "2026-10-15T23:59:59.123456789+02:00", "2026-10-15", "bad"} {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, s string) {
		at, ok := parseDate(s)
		if !ok || at.UTC().Year() < 1 || at.UTC().Year() > 9999 {
			return
		}
		again, ok := parseDate(at.UTC().Format(isoLayout))
		if !ok || !again.Equal(at.Truncate(time.Millisecond)) {
			t.Fatalf("%q: %v did not read back (%v, %v)", s, at, again, ok)
		}
	})
}

var acceptedWebhook = regexp.MustCompile(`^https://(?:(?:ptb|canary)\.)?discord(?:app)?\.com/api/webhooks/\d{5,30}/[\w-]{20,120}$`)

func FuzzWebhook(f *testing.F) {
	os.Unsetenv("ODYLE_DISCORD_WEBHOOK_BASE")
	for _, s := range []string{"https://discord.com/api/webhooks/123456789012/" + "a1_-b2c3d4e5f6g7h8i9j0k", " https://ptb.discord.com/api/webhooks/12345/abcdefghijklmnopqrstu\n", "https://example.com/api/webhooks/1/2", "http://discord.com/api/webhooks/123456/abcdefghijklmnopqrstuv", ""} {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, s string) {
		if link, err := webhook(s); err == nil && link != "" && !acceptedWebhook.MatchString(link) {
			t.Fatalf("webhook(%q) accepted %q", s, link)
		}
	})
}

func FuzzReading(f *testing.F) {
	f.Add(390.0, 1.0, "Lumina", "Lumiel", "GLOBAL_EU", "global-reference-v1", true)
	f.Add(-1.0, 0.5, " ", "", "GLOBAL_XX", "unknown", false)
	f.Add(1e6+1, 9007199254740993.0, "😀", "Lumiel", "GLOBAL_NA", "global-reference-v1", true)
	f.Fuzz(func(t *testing.T, value, sequence float64, name, server, region, adapter string, confirmed bool) {
		b := body{"sessionId": "s", "sequence": sequence, "value": value, "characterName": name, "server": server, "region": region, "parserVersion": adapter, "source": "packet", "confirmed": confirmed}
		r, err := validReading(b, "s", 0, []string{"global-reference-v1"})
		if err != nil {
			return
		}
		if r.value < 0 || r.value > 1000000 || float64(r.value) != value || r.sequence < 1 || !knownRegion(r.region) || r.parserVersion != "global-reference-v1" ||
			r.characterName == "" || length(r.characterName) > 40 || r.server == "" || length(r.server) > 40 {
			t.Fatalf("accepted %+v from %v", r, b)
		}
	})
}

// A PvP event that passes names players in letters and digits only, with a server and its
// region or neither, and happened within the last day.
func FuzzPvpEvent(f *testing.F) {
	f.Add("0123456789abcdef0123456789abcdef", "kill", "Vexa", "Kaisinel", "GLOBAL_EU", "", "", "", 5.0)
	f.Add("0123456789abcdef0123456789abcdef", "assist", "Šárka", "", "", "Kael", "Lumiel", "GLOBAL_EU", 0.0)
	f.Add("x", "duel", "<b>", "Kaisinel", "", "a b", "", "GLOBAL_XX", -1.0)
	f.Fuzz(func(t *testing.T, id, kind, name, server, region, by, byServer, byRegion string, ago float64) {
		at := time.Date(2026, 11, 12, 20, 0, 0, 0, time.UTC)
		events, err := validPvpEvents(body{"events": []any{map[string]any{"id": id, "kind": kind, "name": name, "server": server, "region": region, "by": by, "byServer": byServer, "byRegion": byRegion, "ago": ago}}}, at)
		if err != nil {
			return
		}
		e := events[0]
		player := func(name, server, region string) bool {
			return pvpName.MatchString(name) && length(name) <= 80 && (server == "" && region == "" || pvpServer.MatchString(server) && knownRegion(region))
		}
		if len(events) != 1 || !pvpEventId.MatchString(e.id) || !slices.Contains(pvpKinds, e.kind) || !player(e.name, e.server, e.region) || e.at.After(at) || at.Sub(e.at) > pvpLate ||
			e.by != "" && (e.kind != "assist" || !player(e.by, e.byServer, e.byRegion)) || e.by == "" && (e.byServer != "" || e.byRegion != "") {
			t.Fatalf("accepted %+v", e)
		}
	})
}

// The body helpers read any JSON a client sends: an id is its text, a number or boolean spelled
// out, and "" for anything else.
func FuzzBody(f *testing.F) {
	for _, s := range []string{`{"v":"x"}`, `{"v":1.5}`, `{"v":null}`, `{"v":[1,null,"a",[2]]}`, `{"v":{"a":1}}`, `{}`, `{"v":true}`} {
		f.Add(s)
	}
	f.Fuzz(func(t *testing.T, raw string) {
		var b body
		if json.Unmarshal([]byte(raw), &b) != nil {
			return
		}
		got := b.str("v")
		switch b["v"].(type) {
		case string, float64, bool:
		default:
			if got != "" {
				t.Fatalf("%s reads %q", raw, got)
			}
		}
		if s, ok := b["v"].(string); ok && (got != s || b.set("v") != (s != "")) {
			t.Fatalf("a string reads %q, set %v", got, b.set("v"))
		}
	})
}

// armoryDocSamples are the JSON answers docs/armory.md shows, their "…" left out, or as they
// are when they still do not parse: the info page first, then the equipment page.
func armoryDocSamples(f *testing.F) [][]byte {
	raw, err := os.ReadFile("../../docs/armory.md")
	if err != nil {
		f.Fatal(err)
	}
	out := [][]byte{}
	for _, block := range regexp.MustCompile("(?s)```json\\r?\\n(.*?)```").FindAllStringSubmatch(string(raw), -1) {
		sample := regexp.MustCompile(`\[\s*…\s*\]`).ReplaceAllString(block[1], "[]")
		sample = regexp.MustCompile(`\{\s*…\s*\}`).ReplaceAllString(sample, "{}")
		sample = regexp.MustCompile(`,\s*…\s*\}`).ReplaceAllString(sample, " }")
		if !json.Valid([]byte(sample)) {
			sample = block[1]
		}
		out = append(out, []byte(sample))
	}
	if len(out) < 2 {
		f.Fatalf("docs/armory.md shows %d answers", len(out))
	}
	return out
}

// readArmory takes any answer: it never panics, and a profile it reads has the character's name,
// stays within its limits and, with combat power and an equipment page, has gear. Anything else
// is errArmoryAnswer, so the kept profile stays.
func FuzzReadArmory(f *testing.F) {
	samples := armoryDocSamples(f)
	info, _ := json.Marshal(officialInfo("Hero"))
	equipment, _ := json.Marshal(officialEquipment())
	f.Add(samples[0], samples[1])
	f.Add(info, equipment)
	f.Add(info, []byte(`{"equipment":{"equipments":[]}}`))
	f.Add(info, []byte("null"))
	f.Add([]byte(`{"profile":{"characterName":"Ka","combatPower":0}}`), []byte(`{}`))
	f.Add(info, []byte(`{"equipment":{"equipmentList":[]},"skill":{"skillList":[{"name":"Bolt"}]}}`))
	f.Add([]byte(`{"profile":{"characterName":"<b></b>","combatPower":1e300,"characterLevel":-4}}`), []byte(`{"equipment":{"equipmentList":[{"name":"x","slotPos":1e19}]}}`))
	f.Add([]byte(`{"profile":{"characterName":"Ka","combatPower":1e300,"characterLevel":"NaN","pcId":"-1e400"}}`), []byte(`{"equipment":{"equipmentList":[{"name":"x","id":1e300}]}}`))
	f.Fuzz(func(t *testing.T, infoRaw, equipmentRaw []byte) {
		var info, equipment map[string]any
		if json.Unmarshal(infoRaw, &info) != nil {
			return
		}
		// An equipment page that is not an object stands for none (the scout's check).
		if json.Unmarshal(equipmentRaw, &equipment) != nil {
			equipment = nil
		}
		p, err := readArmory(info, equipment)
		if err != nil {
			if err != errArmoryAnswer {
				t.Fatalf("error %v", err)
			}
			return
		}
		if p.Name == "" || length(p.Name) > 40 || p.Version != armoryVersion || p.Level < 0 || p.CombatPower < 0 || p.ItemLevel < 0 {
			t.Fatalf("profile %+v", p)
		}
		if p.Stats == nil || p.Gear == nil || p.Skins == nil || p.Skills == nil || p.Boards == nil || p.Titles.Equipped == nil ||
			len(p.Stats) > 40 || len(p.Gear) > 42 || len(p.Skins) > 21 || len(p.Skills) > 80 || len(p.Boards) > 10 || len(p.Titles.Equipped) > 6 {
			t.Fatalf("lists of %+v", p)
		}
		if equipment != nil && p.CombatPower > 0 && len(p.Gear) == 0 && !undressed(equipment) {
			t.Fatalf("combat power %d without gear", p.CombatPower)
		}
		if _, err := json.Marshal(p); err != nil {
			t.Fatal(err)
		}
	})
}
