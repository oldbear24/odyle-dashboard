package odyle

import (
	"context"
	"errors"
	"net/http"
	"os"
	"regexp"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/auth"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/filesystem"
)

// Discord profile pictures. PocketBase takes the Discord avatar only into an account it
// creates, and only into a field the collection maps, so accounts kept none. At each Discord
// sign-in the backend keeps the account's Discord avatar in users.avatar: it downloads it from
// Discord's CDN when Discord names another picture than the one kept (users.avatarHash), and
// forgets it once the Discord account has none. Browsers load it from the backend, never from
// Discord (img-src 'self'). Players cannot upload or change it: only the backend writes users.

func discordAvatarBase() string {
	if v := os.Getenv("DISCORD_AVATAR_URL"); v != "" {
		return v
	}
	return "https://cdn.discordapp.com"
}

// avatarLimit is the largest avatar the users' avatar field takes; Discord sends 128 px.
const avatarLimit = 256 << 10

var (
	discordIds    = regexp.MustCompile(`^[0-9]{1,20}$`)
	avatarHashes  = regexp.MustCompile(`^(a_)?[0-9a-f]{32}$`)
	avatarTimeout = 5 * time.Second
)

// avatarTypes are the pictures the avatar field takes, by the type their bytes show.
var avatarTypes = map[string]string{"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif"}

// discordAvatar is the Discord user's id and avatar hash, "" without an avatar of their own
// (Discord then shows one of its default pictures) or with values that cannot be Discord's.
func discordAvatar(user *auth.AuthUser) (id, hash string) {
	if user == nil {
		return "", ""
	}
	hash, _ = user.RawUser["avatar"].(string)
	if !discordIds.MatchString(user.Id) || !avatarHashes.MatchString(hash) {
		return "", ""
	}
	return user.Id, hash
}

// fetchAvatar downloads the Discord avatar (an animated one as its first frame).
func fetchAvatar(id, hash string) (*filesystem.File, error) {
	res, err := send(call{method: "GET", url: discordAvatarBase() + "/avatars/" + id + "/" + hash + ".png?size=128",
		headers: map[string]string{"user-agent": userAgent}, timeout: avatarTimeout, limit: avatarLimit})
	if err != nil {
		return nil, err
	}
	// The type the bytes show, as the avatar field checks it.
	ext, ok := avatarTypes[http.DetectContentType(res.body)]
	if res.status != 200 || !ok {
		return nil, errors.New("Discord did not send the avatar.")
	}
	return filesystem.NewFileFromBytes(res.body, "avatar."+ext)
}

// watchSignIns keeps the Discord avatar at each Discord sign-in. A new account takes only its
// display name from the request: the rest of users, the avatar included, is the backend's to
// write. A picture that cannot be downloaded never stops a sign-in: the account keeps the one it
// has, and the next sign-in tries again.
func watchSignIns(app core.App) {
	app.OnRecordAuthWithOAuth2Request("users").BindFunc(func(e *core.RecordAuthWithOAuth2RequestEvent) error {
		data := map[string]any{}
		if name, ok := e.CreateData["displayName"]; ok {
			data["displayName"] = name
		}
		e.CreateData = data
		if e.ProviderName != "discord" {
			return e.Next()
		}
		id, hash := discordAvatar(e.OAuth2User)
		kept := ""
		if e.Record != nil && e.Record.GetString("avatar") != "" {
			kept = e.Record.GetString("avatarHash")
		}
		var file *filesystem.File
		if hash != "" && hash != kept {
			var err error
			if file, err = fetchAvatar(id, hash); err != nil {
				warn(e.App, "Odyle could not download a Discord avatar", "error", message(err))
				// Kept as it is: the next sign-in tries again.
				hash = kept
			}
		}
		switch {
		case e.Record == nil:
			// A new account gets the picture as it is made, so the sign-in's answer carries it.
			if file != nil {
				e.CreateData["avatar"] = file
			}
		case hash != kept || hash == "" && e.Record.GetString("avatar") != "":
			if record, err := keepAvatar(e.App, e.Record.Id, file, hash); err != nil {
				warn(e.App, "Odyle could not keep a Discord avatar", "user", e.Record.Id, "error", message(err))
			} else {
				e.Record = record
			}
		}
		if err := e.Next(); err != nil {
			return err
		}
		// A hidden field takes no value from the record's creation: noted once it is made.
		if e.IsNewRecord && file != nil && e.Record.GetString("avatar") != "" {
			if _, err := keepAvatar(e.App, e.Record.Id, nil, hash); err != nil {
				warn(e.App, "Odyle could not note a Discord avatar", "user", e.Record.Id, "error", message(err))
			}
		}
		return nil
	})
}

// keepAvatar saves the account with the Discord avatar's hash and, when file is not nil, the
// picture; with an empty hash and no file, without a picture (the old file is deleted). The
// account as saved is returned.
func keepAvatar(app core.App, id string, file *filesystem.File, hash string) (*core.Record, error) {
	record, err := app.FindRecordById("users", id)
	if err != nil {
		return nil, err
	}
	if file != nil {
		record.Set("avatar", file)
	} else if hash == "" {
		record.Set("avatar", "")
	}
	record.Set("avatarHash", hash)
	ctx, cancel := context.WithTimeout(context.Background(), bucketTimeouts.write)
	defer cancel()
	if err := app.WithContext(ctx).Save(record); err != nil {
		return nil, err
	}
	return record, nil
}
