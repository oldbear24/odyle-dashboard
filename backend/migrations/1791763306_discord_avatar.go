package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// users.avatar: the account's Discord profile picture, which the backend downloads at each
// Discord sign-in when it changed (backend/odyle/avatars.go), and users.avatarHash, Discord's
// hash of the picture it holds (hidden). 1791763208 removed PocketBase's own avatar while every
// account could upload one through the collection's update rule; since 1791763218 only the
// backend writes users records, so players still cannot upload or change it. Like a character's
// portrait the file is served from an unguessable link, which only the account itself receives.
func init() {
	register("1791763306_discord_avatar.go", func(app core.App) error {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		users.Fields.Add(field(&core.FileField{}, m{"name": "avatar", "maxSelect": 1, "maxSize": 262144, "mimeTypes": []string{"image/jpeg", "image/png", "image/webp", "image/gif"}, "protected": false}))
		users.Fields.Add(field(&core.TextField{}, m{"name": "avatarHash", "max": 40, "hidden": true}))
		return app.Save(users)
	}, func(app core.App) error { return removeFields(app, "users", "avatar", "avatarHash") })
}
