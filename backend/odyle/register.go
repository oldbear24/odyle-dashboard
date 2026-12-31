// Package odyle is the Odyle backend on PocketBase: the /api/odyle routes the dashboard
// and the Windows app use, the realtime room checks, the background jobs and the Odyle
// page of the superuser dashboard. The HTTP contract is described in docs/api.md.
package odyle

import (
	"net/http"
	"path"
	"regexp"
	"strings"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/hook"

	"github.com/oldbear24/odyle-dashboard/backend/admin"
)

type action struct {
	name   string
	handle func(*core.RequestEvent) error
}

// POST /api/odyle/<action> for signed-in accounts.
var accountActions = []action{
	{"create", create}, {"join", join}, {"character", character}, {"report", report}, {"heartbeat", heartbeat}, {"sharing", sharing}, {"wishlist", wishlist},
	{"task", checklistTask}, {"session", session}, {"invalidate", invalidate}, {"leave", leave}, {"close", closeRoom}, {"revoke", revoke},
	{"invite-create", inviteCreate}, {"invite-revoke", inviteRevoke},
	{"rename", rename}, {"role", role}, {"transfer", transfer}, {"plan", plan}, {"discord-webhook", discordWebhook}, {"profile", profile},
	{"desktop-code", desktopCode}, {"forget-device", forgetDevice}, {"sign-out-everywhere", signOutEverywhere},
	{"delete-account", deleteAccount}, {"delete-character", deleteCharacter}, {"notifications", notifications},
	{"push-subscribe", pushSubscribe}, {"push-unsubscribe", pushUnsubscribe}, {"push-test", pushTest}, {"share-new", shareNewSetting},
	{"no-odyle", noOdyle}, {"main-character", mainCharacter},
	{"fortune", fortune}, {"fortune-read", fortuneRead}, {"fortune-wear", fortuneWear}, {"fortune-preset", fortunePreset}, {"gift-seen", giftSeen}, {"calendar", calendarFeed}, {"room-features", roomFeaturesSetting},
	{"location", location}, {"location-sharing", locationSharing}, {"card", cardChoice}, {"game-group", group},
	{"achievements", achievementsRoute}, {"pvp-stats", pvpSetting}, {"teammates-sharing", teammatesSharing}, {"keys", gameKeys}, {"game-membership", gameMembership}, {"skin", skinChoice},
}

// Public like pairing: a paired Windows app signs in, or forgets its pairing, with its
// device key, and whoever opens an invite link learns which room it opens.
var publicActions = []action{{"pair", pair}, {"desktop-sign-in", desktopSignIn}, {"unpair", unpair}, {"invite-preview", invitePreview}}

// staleTokenIgnored lets the public actions (pairing, a Windows app's sign-in with its device key,
// unpairing, an invite's preview) answer a request whose Authorization header names a token that
// signs nobody in, as they did before PocketBase 0.42.0, which refuses such a request with 401 on
// every route. Windows apps send their expired token with the very request that renews it
// (desktop-sign-in), and take a 401 there for a pairing that ended. A token that does sign someone
// in stays; the header is dropped only just before PocketBase's check.
var staleTokenIgnored = &hook.Handler[*core.RequestEvent]{
	Id:       "odyleStaleTokenIgnored",
	Priority: apis.DefaultRejectUnknownTokenMiddlewarePriority - 1,
	Func: func(e *core.RequestEvent) error {
		if e.Auth == nil {
			e.Request.Header.Del("Authorization")
		}
		return e.Next()
	},
}

// testFixtures adds the routes of the disposable test backend (build tag odyletest).
var testFixtures func(se *core.ServeEvent)

// Register adds Odyle to a PocketBase app.
func Register(app core.App) {
	stateOf(app).root = app
	app.OnServe().BindFunc(func(se *core.ServeEvent) error {
		// Superuser dashboard → Odyle (backend/admin, a PocketBase UI extension).
		se.UIExtensions = append(se.UIExtensions, core.UIExtension{Name: "odyle", FS: admin.Files})
		se.Router.BindFunc(hardening)
		// A paired app's token works only while its PC is paired (devices.go).
		se.Router.Bind(boundDevice)
		routes(se)
		if testFixtures != nil {
			testFixtures(se)
		}
		// The newest Windows release, so the first visitors need not wait for GitHub. Not in the
		// tests (byHand), where every request serves: the lookup's warning would race a test's
		// settings save, which sets the logger's level (go test -race).
		if !stateOf(se.App).byHand.Load() {
			go latestRelease(se.App)
		}
		// The files on disk move into the S3 storage when it is on (storage.go).
		stateOf(se.App).serving.Store(true)
		startMove(se.App)
		return se.Next()
	})

	// Realtime topics and their news (realtime.go), heartbeats (presence.go).
	watchSubscriptions(app)
	watchRealtimeConnections(app)
	watchChanges(app)
	watchServerCounts(app)
	watchAffordable(app)
	watchGameClasses(app)
	watchWeekSpends(app)
	watchPlaces(app)
	watchPresence(app)
	watchHealth(app)
	watchDevices(app)
	loginAlerts(app)

	// The Background jobs page counts from this server start.
	app.OnBootstrap().BindFunc(func(e *core.BootstrapEvent) error {
		if err := e.Next(); err != nil {
			return err
		}
		s := stateOf(e.App)
		// Off-host backups and the trusted proxy come from the environment (backups.go,
		// proxy.go); a wrong value is logged and shown on the Server status page.
		backupSetup, storageSetup, proxySetup := configureBackups(e.App), configureStorage(e.App), configureProxy(e.App)
		for _, problem := range []string{backupSetup, storageSetup, proxySetup} {
			if problem != "" {
				warn(e.App, "Odyle could not apply a setting from the environment", "error", problem)
			}
		}
		s.mu.Lock()
		s.startedAt = now()
		s.backupSetup, s.storageSetup, s.proxySetup = backupSetup, storageSetup, proxySetup
		s.mu.Unlock()
		return configureDiscord(e.App)
	})

	// A new backup, scheduled or made by hand, shows on the Storage & backups page at once. The
	// armory's images are a copy of PLAYNC's (armoryimages.go): backups leave their files out. A
	// restored database can name an image whose file the server lacks: the image route forgets
	// it, and the profile that names it fetches it again when opened.
	app.OnBackupCreate().BindFunc(func(e *core.BackupEvent) error {
		if images, err := e.App.FindCachedCollectionByNameOrId(armoryImagesCollection); err == nil {
			e.Exclude = append(e.Exclude, path.Join(core.LocalStorageDirName, images.Id))
		}
		err := e.Next()
		stateOf(e.App).backups.drop()
		// A backup that failed is the operator's to hear of (alerts.go).
		stateOf(e.App).ops.noteBackup(err)
		return err
	})

	// A superuser turning the S3 file storage on moves the files on disk into it (storage.go).
	app.OnSettingsReload().BindFunc(func(e *core.SettingsReloadEvent) error {
		if err := e.Next(); err != nil {
			return err
		}
		startMove(e.App)
		return nil
	})

	// Every account deletion (by its owner, in the superuser dashboard or for inactivity)
	// first passes the rooms it owns to another player or closes them.
	app.OnRecordDelete("users").BindFunc(func(e *core.RecordEvent) error {
		if err := handOver(e.App, e.Record.Id); err != nil {
			return err
		}
		return e.Next()
	})
	dropHistoryInBulk(app)
	watchServing(app)

	watchSettings(app)
	watchAudit(app)
	watchAiKnowledge(app)
	watchServerIds(app)
	watchShares(app)
	watchCharacters(app)
	watchMembership(app)
	watchSignIns(app)
	watchArmoryProfiles(app)
	watchArmoryRanks(app)
	watchRunPosts(app)
	scheduleJobs(app)
}

func routes(se *core.ServeEvent) {
	signedIn, small := apis.RequireAuth("users"), apis.BodyLimit(4096)
	// Every request also feeds the superuser dashboard's packet list.
	for _, a := range accountActions {
		se.Router.POST("/api/odyle/"+a.name, observed(a.name, a.handle)).Bind(signedIn, small)
	}
	for _, a := range publicActions {
		se.Router.POST("/api/odyle/"+a.name, observed(a.name, a.handle)).Bind(small, staleTokenIgnored)
	}
	// A full information board (2,000 characters with its lines) needs more than 4 KB.
	se.Router.POST("/api/odyle/board", observed("board", board)).Bind(signedIn, apis.BodyLimit(16384))
	// Twenty PvP events with their players' names need more too.
	se.Router.POST("/api/odyle/pvp", observed("pvp", pvp)).Bind(signedIn, apis.BodyLimit(16384))
	// So do a force's members' names.
	se.Router.POST("/api/odyle/teammates", observed("teammates", teammates)).Bind(signedIn, apis.BodyLimit(16384))
	// A build's plan (builds.go) is up to 64 KB.
	se.Router.POST("/api/odyle/build", observed("build", buildChange)).Bind(signedIn, apis.BodyLimit(98304))
	// Reads are timed for the superuser dashboard's Server status page (traffic.go).
	se.Router.GET("/api/odyle/rooms", timed("rooms", rooms)).Bind(signedIn)
	se.Router.GET("/api/odyle/tasks", timed("tasks", tasks)).Bind(signedIn)
	se.Router.GET("/api/odyle/snapshot/{id}", timed("snapshot", snapshot)).Bind(signedIn)
	se.Router.GET("/api/odyle/history/{id}", timed("history", history)).Bind(signedIn)
	se.Router.GET("/api/odyle/history/{id}/changes", timed("history-changes", historyChanges)).Bind(signedIn)
	se.Router.GET("/api/odyle/locations/{id}", timed("locations", locations)).Bind(signedIn)
	se.Router.GET("/api/odyle/pvp/{id}", timed("pvp", pvpStats)).Bind(signedIn)
	se.Router.GET("/api/odyle/invites/{id}", timed("invites", inviteList)).Bind(signedIn)
	se.Router.GET("/api/odyle/upcoming", timed("upcoming", upcoming)).Bind(signedIn)
	se.Router.GET("/api/odyle/week", timed("week", weekRoute)).Bind(signedIn)
	se.Router.GET("/api/odyle/planner", timed("planner", plannerRoute)).Bind(signedIn)
	// Builds (builds.go): the account's, one with its plan, and a shared one for anyone with its link.
	se.Router.GET("/api/odyle/builds", timed("builds", buildsRoute)).Bind(signedIn)
	se.Router.GET("/api/odyle/builds/shared/{code}", timed("build-shared", sharedBuildRoute))
	se.Router.GET("/api/odyle/builds/{id}", timed("build", buildRoute)).Bind(signedIn)
	// The private calendar feed (#35): its token is in the address, so a request that succeeds is
	// not written to the activity log.
	se.Router.GET("/api/odyle/calendar/{file}", timed("calendar", calendarFile)).Bind(apis.SkipSuccessActivityLog())
	se.Router.GET("/api/odyle/account", timed("account", account)).Bind(signedIn)
	se.Router.GET("/api/odyle/export", timed("export", exportData)).Bind(signedIn)
	// Public: the newest Windows companion release, cached from GitHub (no account data involved).
	se.Router.GET("/api/odyle/windows-release", timed("windows-release", windowsRelease))
	// Public: the armory (armory.go), signed in or not, with its own rate limits per address.
	se.Router.GET("/api/odyle/armory/servers", timed("armory-servers", armoryServersRoute))
	se.Router.GET("/api/odyle/armory/search", timed("armory-search", armorySearchRoute))
	// The characters the armory knows whose name holds the text typed, while it is typed (armoryfind.go).
	se.Router.GET("/api/odyle/armory/suggest", timed("armory-suggest", suggestRoute))
	// The armory's AI (armoryai.go), for the accounts superusers let use it: whether the account may,
	// and a question, whose answer streams back as it comes. A conversation of 20 messages with
	// answers of up to 12,000 characters needs more than the usual 4 KB.
	se.Router.GET("/api/odyle/armory/ai", timed("armory-ai", aiStatusRoute)).Bind(signedIn)
	se.Router.POST("/api/odyle/armory/ai", aiAskRoute).Bind(signedIn, apis.BodyLimit(262144))
	se.Router.GET("/api/odyle/armory/{region}/{serverId}/{characterId}", timed("armory", armoryRoute))
	// What the strongest characters of a class wear, for a profile's Upgrade tab (upgrades.go).
	se.Router.GET("/api/odyle/armory/upgrades/{class}", timed("armory-upgrades", upgradesRoute))
	// What a build of a class can hold, from what the armory keeps of the class (buildcatalog.go).
	se.Router.GET("/api/odyle/armory/catalog/{class}", timed("armory-catalog", catalogRoute))
	// The strongest characters of each class the armory knows (ranks.go).
	se.Router.GET("/api/odyle/armory/top", timed("armory-top", topRoute))
	// Its images (armoryimages.go) are outside /api/odyle/armory/, under the general rate limit:
	// a profile shows some hundred of them, which browsers then keep.
	se.Router.GET("/api/odyle/armory-images/{file}", timed("armory-image", armoryImageRoute))
	// Public: the game rules the timers page shows (timers.go): resets, the Odyle clock, the
	// weekly maintenance and the dungeon catalog, nothing of any account.
	se.Router.GET("/api/odyle/game", timed("game", gameRoute))
	// Public: the achievements there are and the items they give (achievements.go); an account
	// fetches its own with POST.
	se.Router.GET("/api/odyle/achievements", timed("achievements", achievementsCatalog))
	// Public: what crawlers may read and the pages they may list (pages.go).
	se.Router.GET("/robots.txt", robotsRoute)
	se.Router.GET("/sitemap.xml", sitemapRoute)
	// Public: the message superusers set under Announcement & switches, for the dashboard (signed in or not).
	// Open dashboards ask every minute, so the answer also names the release this backend was
	// built as ("dashboard", left out by a build without one): a tab of an older release offers
	// to load the new one, or loads it while hidden (#197).
	se.Router.GET("/api/odyle/announcement", timed("announcement", func(e *core.RequestEvent) error {
		answer := map[string]any{"announcement": announcement(readSettings(e.App))}
		if Version != "" {
			answer["dashboard"] = Version
		}
		return e.JSON(200, answer)
	}))
	// Superuser dashboard → Odyle: connected Windows apps, live requests, server status,
	// background jobs and the server-wide settings with what a retention period would
	// delete (monitor.go).
	superuser := apis.RequireSuperuserAuth()
	se.Router.GET("/api/odyle/admin/ui", uiVersion)
	se.Router.GET("/api/odyle/admin/monitor", monitor).Bind(superuser)
	se.Router.GET("/api/odyle/admin/status", status).Bind(superuser)
	se.Router.GET("/api/odyle/admin/pprof/{name}", pprofRoute).Bind(superuser)
	se.Router.GET("/api/odyle/admin/jobs", jobsRoute).Bind(superuser)
	se.Router.POST("/api/odyle/admin/jobs/{name}", runJobRoute).Bind(superuser)
	se.Router.GET("/api/odyle/admin/settings", settingsRoute).Bind(superuser)
	se.Router.GET("/api/odyle/admin/retention", retentionRoute).Bind(superuser)
	se.Router.POST("/api/odyle/admin/vacuum/{name}", vacuumRoute).Bind(superuser)
	// Every running Windows app updates to the newest release now (releases.go).
	se.Router.POST("/api/odyle/admin/update-apps", updateAppsRoute).Bind(superuser)
	// Every character the armory knows is read again, the top players first (rankrefresh.go).
	se.Router.POST("/api/odyle/admin/armory-refresh", refreshRoute).Bind(superuser)
	se.Router.DELETE("/api/odyle/admin/armory-refresh", refreshRoute).Bind(superuser)
	// What superusers did, by whom and when (audit.go).
	se.Router.GET("/api/odyle/admin/audit", auditRoute).Bind(superuser)
	// Who may use the armory's AI and what it took (aiaccess.go).
	se.Router.GET("/api/odyle/admin/ai", aiAdminRoute).Bind(superuser)
	se.Router.GET("/api/odyle/admin/ai/knowledge", aiKnowledgeRoute).Bind(superuser)
	se.Router.POST("/api/odyle/admin/ai/knowledge", aiKnowledgeSaveRoute).Bind(superuser, apis.BodyLimit(131072))
	se.Router.DELETE("/api/odyle/admin/ai/knowledge/{id}", aiKnowledgeDeleteRoute).Bind(superuser)
	se.Router.GET("/api/odyle/admin/ai/accounts", aiAccountsRoute).Bind(superuser)
	se.Router.POST("/api/odyle/admin/ai/access", aiAccessRoute).Bind(superuser)
	// Card readings superusers give players (gifts.go); a gift names up to 200 accounts.
	se.Router.GET("/api/odyle/admin/gifts", giftsRoute).Bind(superuser)
	se.Router.GET("/api/odyle/admin/gifts/accounts", giftAccountsRoute).Bind(superuser)
	se.Router.GET("/api/odyle/admin/gifts/{batch}", giftRoute).Bind(superuser)
	se.Router.POST("/api/odyle/admin/gifts", giftSendRoute).Bind(superuser, apis.BodyLimit(16384))
	// A full dungeon catalog (200 names of up to 60 characters) needs more than the 4 KB of the other routes.
	se.Router.POST("/api/odyle/admin/settings", saveSettingsRoute).Bind(superuser, apis.BodyLimit(65536))
}

// The cookie that marks browsers which dropped their cache of the superuser dashboard.
var entryCookie = regexp.MustCompile(`(?:^|;\s*)odyle_entry=1(?:;|$)`)

const contentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src 'self'; frame-src https://aion2.th.gl; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"

// hardening adds browser hardening to the dashboard pages and files it serves. API and
// admin responses are left alone: the OAuth redirect page and the PocketBase UI need
// inline scripts, and JSON needs none of these headers.
func hardening(e *core.RequestEvent) error {
	path, headers := e.Request.URL.Path, e.Response.Header()
	// PocketBase lets browsers keep the superuser dashboard's extension entry (admin/main.js)
	// for 14 days unless a header is already set, so a changed entry would miss them that long.
	if path == "/_/extensions.js" {
		headers.Set("Cache-Control", "no-cache")
	} else if path == "/_/" && e.Request.Method == http.MethodGet && !entryCookie.MatchString(e.Request.Header.Get("Cookie")) {
		// Browsers that opened the superuser dashboard before that header keep their old entry
		// without asking again, the Odyle link out of sight on phones included. Their HTTP cache
		// of this site is dropped once, on the next visit to the dashboard, so they fetch the
		// current entry; the cookie marks browsers that have done it.
		headers.Set("Clear-Site-Data", `"cache"`)
		headers.Add("Set-Cookie", "odyle_entry=1; Path=/_/; Max-Age=31536000; SameSite=Lax; HttpOnly")
	} else if !strings.HasPrefix(path, "/api/") && !strings.HasPrefix(path, "/_/") {
		headers.Set("Content-Security-Policy", contentSecurityPolicy)
		headers.Set("X-Frame-Options", "DENY")
		headers.Set("X-Content-Type-Options", "nosniff")
		headers.Set("Referrer-Policy", "no-referrer")
	}
	return e.Next()
}

// historyTables are the character's own rows that go with it: its history, places and PvP
// events. Nothing refers to them and they have no files or hooks (as for purge).
var historyTables = []string{"character_readings", "character_locations", "character_pvp"}

// dropHistoryInBulk deletes a character's history, places and PvP events with one statement
// each when the character is deleted, instead of PocketBase's cascade deleting them one record
// at a time inside the write transaction (20,000 readings took about a second). It runs after
// PocketBase's own handler (priority 99) has opened the deleting transaction and before the
// character's row and the other cascades go, so a deletion that fails keeps them.
func dropHistoryInBulk(app core.App) {
	app.OnRecordDeleteExecute("characters").Bind(&hook.Handler[*core.RecordEvent]{
		Func: func(e *core.RecordEvent) error {
			for _, table := range historyTables {
				if _, err := e.App.DB().NewQuery("DELETE FROM {{" + table + "}} WHERE [[character]] = {:id}").Bind(dbx.Params{"id": e.Record.Id}).Execute(); err != nil {
					return err
				}
			}
			// The readings went without their record hooks, so the rooms' week (weekly.go) forgets them here.
			forgetWeekSpends(e.App, e.Record.Id)
			return e.Next()
		},
		Priority: 100,
	})
}
