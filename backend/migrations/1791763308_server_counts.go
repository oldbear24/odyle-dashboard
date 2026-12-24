package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// server_counts: the entry counts that belong to a server instead of a character (backend/odyle/keys.go:
// the Shugo Festival keys, the Dimensional Invasion keys and the Daily Dungeon entries), one row per
// account, region and server, as {"shugo":{"base","bonus","at"},...}. Deleted with the account; no API
// rules, so players see the counts only with the characters they may see. The counts characters.keys
// held until now move here, the one the game showed last for each server; characters.keys keeps the
// counts that belong to the character.
func init() {
	register("1791763308_server_counts.go", func(app core.App) error {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		if err := app.Save(collection(m{"name": "server_counts", "type": "base", "fields": fields(
			m{"name": "user", "type": "relation", "collectionId": users.Id, "maxSelect": 1, "cascadeDelete": true, "required": true},
			m{"name": "region", "type": "text", "max": 20, "required": true},
			m{"name": "server", "type": "text", "max": 40, "required": true},
			m{"name": "counts", "type": "json", "maxSize": 2000},
			dates(),
		), "indexes": []string{
			"CREATE UNIQUE INDEX idx_server_counts_server ON server_counts (user, region, server)",
		}})); err != nil {
			return err
		}
		return countsToServers(app)
	}, func(app core.App) error {
		if err := countsToCharacters(app); err != nil {
			return err
		}
		return deleteCollections(app, "server_counts")
	})
}

// countsToServers moves the Shugo and invasion keys of characters.keys to server_counts: of the
// account's characters on a server, the count with the latest time.
func countsToServers(app core.App) error {
	for _, query := range []string{
		`INSERT INTO server_counts (id, user, region, server, counts, created, updated)
		SELECT 'sc' || lower(substr(hex(randomblob(7)), 1, 13)), user, region, server, json_group_object(name, json(count)), strftime('%Y-%m-%d %H:%M:%fZ'), strftime('%Y-%m-%d %H:%M:%fZ')
		FROM (SELECT c.user, c.region, c.server, k.key AS name, k.value AS count,
				ROW_NUMBER() OVER (PARTITION BY c.user, c.region, c.server, k.key ORDER BY json_extract(k.value, '$.at') DESC, c.id) AS place
			FROM characters c, json_each(CASE WHEN json_valid(c.keys) AND json_type(c.keys) = 'object' THEN c.keys ELSE '{}' END) k
			WHERE k.key IN ('shugo', 'invasion') AND k.type = 'object' AND c.server != '' AND c.region != '')
		WHERE place = 1 GROUP BY user, region, server`,
		`UPDATE characters SET keys = json_remove(keys, '$.shugo', '$.invasion')
		WHERE json_valid(keys) AND json_type(keys) = 'object' AND server != '' AND region != ''`,
		`UPDATE characters SET keys = NULL WHERE json_valid(keys) AND keys = '{}'`,
	} {
		if _, err := app.DB().NewQuery(query).Execute(); err != nil {
			return err
		}
	}
	return nil
}

// countsToCharacters gives every character its server's Shugo and invasion keys back, where the
// dashboard before 3.14.0 looks for them.
func countsToCharacters(app core.App) error {
	_, err := app.DB().NewQuery(`UPDATE characters SET keys = json_patch(CASE WHEN json_valid(keys) AND json_type(keys) = 'object' THEN keys ELSE '{}' END, json_remove(s.counts, '$.daily'))
		FROM server_counts s WHERE s.user = characters.user AND s.region = characters.region AND s.server = characters.server AND json_valid(s.counts) AND json_type(s.counts) = 'object'`).Execute()
	return err
}
