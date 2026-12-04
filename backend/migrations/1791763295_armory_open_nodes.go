package migrations

import (
	"encoding/base64"
	"encoding/json"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// The builds in armory_ranks keep which Daevanion nodes are open from 1.12.0 (each board's
// openNodes, a bitmap: backend/odyle/armory.go nodeBits), and the Upgrade tab and the Daevanion
// tab show how many of a group opened each node (upgrades.go). A build kept before has none.
// Where the armory keeps the profile of the character (a reader looked it up), each board of the
// build with open nodes takes them from the profile's board of the same id, when that lists as
// many open nodes as the build counts (so the profile read them as the build has them). The
// scout's builds take theirs when it reads their gear and boards again. Nothing is asked of
// PLAYNC; undone, the bitmaps stay.
func init() {
	register("1791763295_armory_open_nodes.go", armoryOpenNodesUp, func(core.App) error { return nil })
}

// The parts of a kept profile this migration reads: each board's id and nodes.
type nodesProfile struct {
	Boards []struct {
		Id    int64 `json:"id"`
		Nodes []struct {
			Row  int64 `json:"r"`
			Col  int64 `json:"c"`
			Open bool  `json:"o"`
		} `json:"nodes"`
	} `json:"boards"`
}

func armoryOpenNodesUp(app core.App) error {
	pairs := []struct {
		Rank    string `db:"rank"`
		Profile string `db:"profile"`
	}{}
	if err := app.DB().NewQuery("SELECT r.id AS rank, p.id AS profile FROM armory_ranks r JOIN armory_profiles p ON p.serverId = r.serverId AND p.characterId = r.characterId WHERE r.builtAt != ''").All(&pairs); err != nil {
		return err
	}
	for _, pair := range pairs {
		// One build and one profile at a time: kept profiles run to tens of KB each.
		var build, profile string
		if err := app.DB().NewQuery("SELECT COALESCE(CAST(build AS TEXT), '') FROM armory_ranks WHERE id = {:id}").Bind(dbx.Params{"id": pair.Rank}).Row(&build); err != nil {
			return err
		}
		if err := app.DB().NewQuery("SELECT COALESCE(CAST(profile AS TEXT), '') FROM armory_profiles WHERE id = {:id}").Bind(dbx.Params{"id": pair.Profile}).Row(&profile); err != nil {
			return err
		}
		patched, changed := withOpenNodes(build, profile)
		if !changed {
			continue
		}
		if _, err := app.DB().NewQuery("UPDATE armory_ranks SET build = {:build} WHERE id = {:id}").Bind(dbx.Params{"build": patched, "id": pair.Rank}).Execute(); err != nil {
			return err
		}
	}
	return nil
}

// withOpenNodes is the build with the open nodes of the profile's boards on its boards that have
// open nodes and no bitmap yet, where the profile lists as many open as the build counts, and
// whether any board took them.
func withOpenNodes(build, profile string) (string, bool) {
	var b map[string]any
	var p nodesProfile
	if json.Unmarshal([]byte(build), &b) != nil || json.Unmarshal([]byte(profile), &p) != nil {
		return build, false
	}
	boards, _ := b["boards"].([]any)
	changed := false
	for _, x := range boards {
		board, _ := x.(map[string]any)
		id, _ := board["id"].(float64)
		open, _ := board["open"].(float64)
		if board == nil || open <= 0 || board["openNodes"] != nil {
			continue
		}
		for _, kept := range p.Boards {
			if kept.Id != int64(id) || len(kept.Nodes) == 0 {
				continue
			}
			// Bit row*16+col of 32 bytes, as odyle's nodeBits.
			var bits [32]byte
			count := 0
			for _, n := range kept.Nodes {
				if n.Open && n.Row >= 0 && n.Row <= 15 && n.Col >= 0 && n.Col <= 15 {
					i := n.Row*16 + n.Col
					bits[i/8] |= 1 << (i % 8)
					count++
				}
			}
			if count == int(open) {
				board["openNodes"], changed = base64.RawURLEncoding.EncodeToString(bits[:]), true
			}
			break
		}
	}
	if !changed {
		return build, false
	}
	raw, err := json.Marshal(b)
	if err != nil {
		return build, false
	}
	return string(raw), true
}
