package odyle

import (
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Card reading gifts (3.13.0): superusers give players card readings (fortune.go) on the Card
// reading page of the superuser dashboard, to accounts they pick or to every account, with a
// message if they like. The readings are on the account at once (users.spins); there is nothing to
// claim and nothing expires. A note above every page of the dashboard tells the player
// until they put it away: open dashboards hear of it at once (the account's topic), others with
// the rooms list. card_gifts keeps each gift with the account, and every send goes to the audit log.

// giftMost is the most readings one gift holds, giftMessage how long its message may be, giftPicked
// how many accounts one gift may name (everyone aside) and giftsShown how many sends the page lists.
const giftMost, giftMessage, giftPicked, giftsShown = 20, 200, 200, 50

const auditGift = "card-gift"

// giftBatch is a send's id, made by the page: sent again (a double click, an answer that got
// lost), it gives nothing twice.
var giftBatch = regexp.MustCompile(`^[A-Za-z0-9-]{8,40}$`)

// giftNotice is a gift the account has not put away yet, as its dashboards show it.
type giftNotice struct {
	Id       string `json:"id" db:"id"`
	Readings int64  `json:"readings" db:"readings"`
	Message  string `json:"message" db:"message"`
	At       string `json:"at" db:"created"`
	User     string `json:"-" db:"user"`
}

// isoStamp is a stored date as answers carry it.
func isoStamp(stored string) string {
	if at, err := time.Parse(stampLayout, stored); err == nil {
		return isoTime(at)
	}
	return ""
}

// waitingGifts are the gifts not put away yet of the accounts the condition names, by account,
// oldest first.
func waitingGifts(app core.App, where string, params dbx.Params) (map[string][]giftNotice, error) {
	rows := []giftNotice{}
	if err := app.DB().NewQuery("SELECT id, user, readings, message, created FROM card_gifts WHERE seenAt = '' AND " + where + " ORDER BY created, rowid").Bind(params).All(&rows); err != nil {
		return nil, err
	}
	out := map[string][]giftNotice{}
	for _, g := range rows {
		g.At = isoStamp(g.At)
		out[g.User] = append(out[g.User], g)
	}
	return out, nil
}

// giftsOf are the account's gifts not put away yet, never nil.
func giftsOf(app core.App, userId string) ([]giftNotice, error) {
	waiting, err := waitingGifts(app, "user = {:user}", dbx.Params{"user": userId})
	if err != nil || waiting[userId] == nil {
		return []giftNotice{}, err
	}
	return waiting[userId], nil
}

// tellGifts tells the account's open dashboards which gifts wait now, all of them, so the latest
// news stands alone.
func tellGifts(app core.App, userId string, waiting []giftNotice) {
	changes(app).user(app, userId, func(n *userNews) { n.gifts = &waiting })
}

// POST /api/odyle/gift-seen { ids }: the player put the note about these gifts away, on every
// device. It answers the gifts that still wait (one given meanwhile).
func giftSeen(e *core.RequestEvent) error {
	return mutate(e, func(app core.App, user *core.Record, b body, _ *[]string) (any, error) {
		seen := giftIds(b["ids"])
		if seen == nil {
			return nil, badRequest("Name the gifts to put away.")
		}
		params := dbx.Params{"at": stamp(time.Now()), "user": user.Id}
		if _, err := app.DB().NewQuery("UPDATE card_gifts SET seenAt = {:at} WHERE user = {:user} AND seenAt = '' AND " + inList("id", "gift", anys(seen), params)).Bind(params).Execute(); err != nil {
			return nil, err
		}
		waiting, err := giftsOf(app, user.Id)
		if err != nil {
			return nil, err
		}
		tellGifts(app, user.Id, waiting)
		return map[string]any{"gifts": waiting}, nil
	})
}

// giftIds reads a list of 1 to 200 record ids, each once; nil for anything else.
func giftIds(v any) []string {
	list, _ := v.([]any)
	out := []string{}
	for _, item := range list {
		id, ok := item.(string)
		if !ok || id == "" || len(id) > 40 {
			return nil
		}
		out = append(out, id)
	}
	if out = unique(out); len(out) == 0 || len(out) > giftPicked {
		return nil
	}
	return out
}

// ---------------------------------------------------------------- superusers

// sentGift is one send as the Card reading page lists it: what it gave, to how many of the accounts
// that still exist, how many of them put the note away, and the first of their names.
type sentGift struct {
	Batch    string   `db:"batch" json:"id"`
	Created  string   `db:"created" json:"created"`
	Readings int64    `db:"readings" json:"readings"`
	Message  string   `db:"message" json:"message"`
	Everyone bool     `db:"everyone" json:"everyone"`
	Accounts int64    `db:"accounts" json:"accounts"`
	Seen     int64    `db:"seen" json:"seen"`
	Names    []string `db:"-" json:"names"`
}

// giftNames is how many of a send's accounts its row names.
const giftNames = 5

// sentGifts are the last sends, newest first, with how many accounts everyone is now.
func sentGifts(app core.App) (map[string]any, error) {
	sent := []sentGift{}
	if err := app.DB().NewQuery("SELECT batch, MIN(created) AS created, MAX(readings) AS readings, MAX(message) AS message, MAX(everyone) AS everyone, COUNT(*) AS accounts, SUM(seenAt != '') AS seen " +
		"FROM card_gifts GROUP BY batch ORDER BY created DESC, MAX(rowid) DESC LIMIT {:shown}").Bind(dbx.Params{"shown": giftsShown}).All(&sent); err != nil {
		return nil, err
	}
	at, batches := map[string]int{}, []any{}
	for i := range sent {
		sent[i].Created, sent[i].Names = isoStamp(sent[i].Created), []string{}
		if at[sent[i].Batch] = i; !sent[i].Everyone {
			batches = append(batches, sent[i].Batch)
		}
	}
	if len(batches) > 0 {
		names := []struct {
			Batch string `db:"batch"`
			Name  string `db:"displayName"`
		}{}
		params := dbx.Params{"named": giftNames}
		if err := app.DB().NewQuery("SELECT batch, displayName FROM (SELECT g.batch, u.displayName, ROW_NUMBER() OVER (PARTITION BY g.batch ORDER BY lower(u.displayName), u.id) AS place " +
			"FROM card_gifts g JOIN users u ON u.id = g.user WHERE " + inList("g.batch", "batch", batches, params) + ") WHERE place <= {:named} ORDER BY batch, place").Bind(params).All(&names); err != nil {
			return nil, err
		}
		for _, n := range names {
			gift := &sent[at[n.Batch]]
			gift.Names = append(gift.Names, n.Name)
		}
	}
	accounts, err := app.CountRecords("users")
	if err != nil {
		return nil, err
	}
	return map[string]any{"gifts": sent, "accounts": accounts, "limits": map[string]any{"readings": giftMost, "message": giftMessage, "accounts": giftPicked}, "serverNow": now()}, nil
}

// giftsRoute answers GET /api/odyle/admin/gifts: the last sends. Superusers.
func giftsRoute(e *core.RequestEvent) error {
	out, err := sentGifts(e.App)
	if err != nil {
		return err
	}
	return e.JSON(200, out)
}

// giftRoute answers GET /api/odyle/admin/gifts/{batch}: who got the gift and when each put its note
// away, those who did not yet first, up to 1,000. Superusers.
func giftRoute(e *core.RequestEvent) error {
	got := []struct {
		Id          string `db:"id" json:"id"`
		DisplayName string `db:"displayName" json:"displayName"`
		SeenAt      string `db:"seenAt" json:"seenAt"`
	}{}
	if err := e.App.DB().NewQuery("SELECT u.id, u.displayName, g.seenAt FROM card_gifts g JOIN users u ON u.id = g.user WHERE g.batch = {:batch} ORDER BY g.seenAt != '', lower(u.displayName), u.id LIMIT 1000").
		Bind(dbx.Params{"batch": e.Request.PathValue("batch")}).All(&got); err != nil {
		return err
	}
	for i := range got {
		got[i].SeenAt = isoStamp(got[i].SeenAt)
	}
	return e.JSON(200, map[string]any{"accounts": got})
}

// giftAccount is an account the search found: what tells it from others of the same name, the readings
// it has and whether it owns every deck colour the Wheel gives (its readings then wait for new ones).
type giftAccount struct {
	Id          string   `json:"id"`
	DisplayName string   `json:"displayName"`
	Characters  []string `json:"characters"`
	Readings    int      `json:"readings"`
	Full        bool     `json:"full"`
}

// giftAccountsRoute answers GET /api/odyle/admin/gifts/accounts?q=: up to 20 accounts whose display
// name, or one of whose characters' names, holds the text. Superusers.
func giftAccountsRoute(e *core.RequestEvent) error {
	out, text := []giftAccount{}, trim(e.Request.URL.Query().Get("q"))
	if text == "" || length(text) > 40 {
		return e.JSON(200, map[string]any{"accounts": out})
	}
	order := []string{}
	if err := e.App.DB().NewQuery("SELECT u.id FROM users u WHERE u.displayName LIKE {:like} ESCAPE '\\' OR EXISTS (SELECT 1 FROM characters c WHERE c.user = u.id AND c.characterName LIKE {:like} ESCAPE '\\') " +
		"ORDER BY lower(u.displayName) = lower({:text}) DESC, lower(u.displayName), u.id LIMIT 20").Bind(dbx.Params{"like": "%" + likeText(text) + "%", "text": text}).Column(&order); err != nil {
		return err
	}
	if len(order) == 0 {
		return e.JSON(200, map[string]any{"accounts": out})
	}
	found, err := e.App.FindRecordsByIds("users", order)
	if err != nil {
		return err
	}
	slices.SortFunc(found, func(a, b *core.Record) int { return slices.Index(order, a.Id) - slices.Index(order, b.Id) })
	names, params := []struct {
		User string `db:"user"`
		Name string `db:"characterName"`
	}{}, dbx.Params{}
	if err := e.App.DB().NewQuery("SELECT user, characterName FROM characters WHERE characterName != '' AND " + inList("user", "user", anys(ids(found)), params) + " ORDER BY created").Bind(params).All(&names); err != nil {
		return err
	}
	characters := map[string][]string{}
	for _, n := range names {
		characters[n.User] = append(characters[n.User], n.Name)
	}
	loot := readSettings(e.App).Fortune.Loot
	for _, user := range found {
		mine := characters[user.Id]
		if mine == nil {
			mine = []string{}
		}
		out = append(out, giftAccount{Id: user.Id, DisplayName: user.GetString("displayName"), Characters: mine, Readings: user.GetInt("spins"), Full: len(prizePool(deckOf(user).Owned, loot)) == 0})
	}
	return e.JSON(200, map[string]any{"accounts": out})
}

// giftSendRoute answers POST /api/odyle/admin/gifts { id, users | everyone: true, readings, message? }:
// gives each of the accounts the readings, all or none of them, and answers the list with how many
// accounts got it (given; 0 for a send already done). Superusers.
func giftSendRoute(e *core.RequestEvent) error {
	b, err := requestBody(e)
	if err != nil {
		return err
	}
	batch, _ := b.text("id")
	if !giftBatch.MatchString(batch) {
		return badRequest("The gift needs an id of its own. Reload the page and try again.")
	}
	n, ok := b["readings"].(float64)
	if !ok || n != float64(int64(n)) || n < 1 || n > giftMost {
		return badRequest("A gift is 1 to 20 card readings.")
	}
	message := ""
	if b.has("message") {
		text, ok := b.text("message")
		if message = trim(collapse(text)); !ok || length(message) > giftMessage {
			return badRequest("The message can have up to 200 characters.")
		}
	}
	everyone, chosen := b.isTrue("everyone"), []string{}
	if !everyone {
		if chosen = giftIds(b["users"]); chosen == nil {
			return badRequest("Choose who gets the gift, up to 200 accounts, or everyone.")
		}
	}
	given := int64(0)
	if err := e.App.RunInTransaction(func(tx core.App) error {
		var err error
		given, err = give(tx, e.Auth, batch, chosen, everyone, int64(n), message)
		return err
	}); err != nil {
		return err
	}
	out, err := sentGifts(e.App)
	if err != nil {
		return err
	}
	out["given"] = given
	return e.JSON(200, out)
}

// give gives the accounts (or everyone) n readings each inside the caller's transaction, keeps the
// gifts, tells the accounts' open dashboards and writes the audit log. A batch given before gives
// nothing again.
func give(app core.App, by *core.Record, batch string, chosen []string, everyone bool, n int64, message string) (int64, error) {
	of := dbx.Params{"batch": batch}
	var before int64
	if err := app.DB().NewQuery("SELECT COUNT(*) FROM card_gifts WHERE batch = {:batch}").Bind(of).Row(&before); err != nil || before > 0 {
		return 0, err
	}
	params, who := dbx.Params{"batch": batch, "n": n, "message": message, "everyone": everyone, "at": stamp(time.Now())}, "TRUE"
	if !everyone {
		who = inList("id", "user", anys(chosen), params)
	}
	// Ids as PocketBase makes them for rows written without one.
	result, err := app.DB().NewQuery("INSERT INTO card_gifts (id, user, readings, message, batch, everyone, seenAt, created) " +
		"SELECT 'r' || lower(hex(randomblob(7))), id, {:n}, {:message}, {:batch}, {:everyone}, '', {:at} FROM users WHERE " + who).Bind(params).Execute()
	if err != nil {
		return 0, err
	}
	given, err := result.RowsAffected()
	if err != nil {
		return 0, err
	}
	if !everyone && given != int64(len(chosen)) {
		return 0, notFound("One of the accounts no longer exists. Nobody got the gift.")
	}
	if given == 0 {
		return 0, badRequest("There is no account to give it to yet.")
	}
	if _, err := app.DB().NewQuery("UPDATE users SET spins = spins + {:n} WHERE id IN (SELECT user FROM card_gifts WHERE batch = {:batch})").Bind(dbx.Params{"n": n, "batch": batch}).Execute(); err != nil {
		return 0, err
	}
	waiting, err := waitingGifts(app, "user IN (SELECT user FROM card_gifts WHERE batch = {:batch})", of)
	if err != nil {
		return 0, err
	}
	for user, gifts := range waiting {
		tellGifts(app, user, gifts)
	}
	return given, auditedGift(app, by, batch, everyone, given, n, message)
}

// auditedGift records a gift: how many readings, to whom (the first 50 accounts by name) and the message.
func auditedGift(app core.App, by *core.Record, batch string, everyone bool, given, n int64, message string) error {
	accounts := []struct {
		Id          string `db:"id" json:"id"`
		DisplayName string `db:"displayName" json:"displayName"`
	}{}
	to := fmt.Sprintf("every account (%d)", given)
	if !everyone {
		if err := app.DB().NewQuery("SELECT u.id, u.displayName FROM card_gifts g JOIN users u ON u.id = g.user WHERE g.batch = {:batch} ORDER BY lower(u.displayName), u.id LIMIT 50").
			Bind(dbx.Params{"batch": batch}).All(&accounts); err != nil {
			return err
		}
		named := []string{}
		for _, a := range accounts[:min(3, len(accounts))] {
			named = append(named, a.DisplayName)
		}
		to = strings.Join(named, ", ")
		if more := given - int64(len(named)); more > 0 {
			to += fmt.Sprintf(" and %d more", more)
		}
	}
	summary := fmt.Sprintf("Gave %d card %s to %s", n, map[bool]string{true: "reading", false: "readings"}[n == 1], to)
	if message != "" {
		summary += ": “" + message + "”"
	}
	return audit(app, by, auditGift, viaOdyle, summary, map[string]any{"batch": batch, "readings": n, "message": message, "everyone": everyone, "accounts": given, "users": accounts})
}

// giftsExport are the gifts the account got, newest first, as its export lists them.
func giftsExport(app core.App, userId string) ([]map[string]any, error) {
	rows := []struct {
		Readings int64  `db:"readings"`
		Message  string `db:"message"`
		Created  string `db:"created"`
		SeenAt   string `db:"seenAt"`
	}{}
	if err := app.DB().NewQuery("SELECT readings, message, created, seenAt FROM card_gifts WHERE user = {:user} ORDER BY created DESC, rowid DESC").Bind(dbx.Params{"user": userId}).All(&rows); err != nil {
		return nil, err
	}
	out := make([]map[string]any, len(rows))
	for i, r := range rows {
		out[i] = map[string]any{"readings": r.Readings, "message": r.Message, "at": isoStamp(r.Created), "seenAt": isoStamp(r.SeenAt)}
	}
	return out, nil
}
