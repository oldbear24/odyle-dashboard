package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// The Ascension Trial's entries belong to the server like the Daily Dungeon's: 3 a week and the tickets,
// for all the account's characters there. Dashboard 3.14.0 kept them with each character, so an alt still
// showed the entries its main had spent. They move from characters.keys to server_counts
// (1791763308_server_counts.go), for each server the count shown last.
func init() {
	register("1791763309_ascension_to_server.go", ascensionToServer, ascensionToCharacters)
}

func ascensionToServer(app core.App) error {
	return inOrder(app,
		`INSERT INTO server_counts (id, user, region, server, counts, created, updated)
		SELECT 'sc' || lower(substr(hex(randomblob(7)), 1, 13)), user, region, server, json_object('ascension', json(count)), strftime('%Y-%m-%d %H:%M:%fZ'), strftime('%Y-%m-%d %H:%M:%fZ')
		FROM (SELECT c.user, c.region, c.server, k.value AS count,
				ROW_NUMBER() OVER (PARTITION BY c.user, c.region, c.server ORDER BY json_extract(k.value, '$.at') DESC, c.id) AS place
			FROM characters c, json_each(CASE WHEN json_valid(c.keys) AND json_type(c.keys) = 'object' THEN c.keys ELSE '{}' END) k
			WHERE k.key = 'ascension' AND k.type = 'object' AND c.server != '' AND c.region != '')
		WHERE place = 1
		ON CONFLICT (user, region, server) DO UPDATE SET updated = excluded.updated,
			counts = json_patch(CASE WHEN json_valid(server_counts.counts) AND json_type(server_counts.counts) = 'object' THEN server_counts.counts ELSE '{}' END, excluded.counts)`,
		`UPDATE characters SET keys = json_remove(keys, '$.ascension')
		WHERE json_valid(keys) AND json_type(keys) = 'object' AND server != '' AND region != ''`,
		`UPDATE characters SET keys = NULL WHERE json_valid(keys) AND keys = '{}'`,
	)
}

// ascensionToCharacters gives every character its server's entries back, where 3.14.0 looks for them.
func ascensionToCharacters(app core.App) error {
	return inOrder(app,
		`UPDATE characters SET keys = json_patch(CASE WHEN json_valid(keys) AND json_type(keys) = 'object' THEN keys ELSE '{}' END, json_object('ascension', json(json_extract(s.counts, '$.ascension'))))
		FROM server_counts s WHERE s.user = characters.user AND s.region = characters.region AND s.server = characters.server AND json_valid(s.counts) AND json_type(s.counts, '$.ascension') = 'object'`,
		`UPDATE server_counts SET counts = json_remove(counts, '$.ascension') WHERE json_valid(counts) AND json_type(counts) = 'object'`,
	)
}

func inOrder(app core.App, queries ...string) error {
	for _, query := range queries {
		if _, err := app.DB().NewQuery(query).Execute(); err != nil {
			return err
		}
	}
	return nil
}
