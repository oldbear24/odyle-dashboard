package odyle

import (
	"sync"
	"sync/atomic"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// state is what the backend keeps in server memory only: the settings, the newest
// packets, the last hour's traffic, the background jobs' records, the cached Windows
// release and backup list, the armory's queue and searches, and what kept the environment's backup and proxy settings
// from applying. A restart clears it.
type state struct {
	mu        sync.Mutex
	startedAt string
	root      core.App // the app Register was given, never a transaction

	changes   *outbox        // realtime news, delivered at once
	sightings *outbox        // heartbeats for realtime, delivered every two seconds
	presence  *presence      // heartbeats not written yet
	admins    adminListeners // connections on a superusers' topic (realtimequeue.go)
	health    *health        // what each reader last reported (health.go)
	pushes    sync.WaitGroup // Run now pushes on their way (inviteToRun)

	realtimeAddresses addressCounts // open realtime connections per client address (realtimequeue.go)
	classes           classCache    // game_classes, kept until it changes (classes.go)
	weekSpends        weekSpends    // what each character spent this week, for the rooms' week (weekly.go)
	places            placeNews     // characters in flight whose rooms hear of their places in a while (location.go)

	settings settingsCache // has its own lock

	packetCount int64
	packets     []*object // the newest 200, oldest first
	traffic     *traffic  // has its own lock

	jobs    map[string]*jobRecord // the runs of each job
	running map[string]jobRun     // jobs running now: their run's id and start
	runIds  uint64                // the id of the latest run

	ops opsState // what the operator alerts and the health check watch (alerts.go)

	vacuums   map[string]*vacuumRecord // the last vacuum of each database (vacuum.go)
	vacuuming string                   // the database a vacuum runs on now

	portraits *portraitWork // has its own lock

	armory       *armoryWork        // has its own lock
	armorySearch *armorySearches    // has its own lock
	lost         atomic.Int32       // characters PLAYNC stopped listing in a row (ranks.go, loseRank)
	upgrades     *upgradeCache      // has its own lock (upgrades.go)
	catalogs     *buildCatalogCache // has its own lock (buildcatalog.go)
	curves       *powerCurves       // has its own lock (powercurve.go)
	ai           *aiWork            // has its own lock (armoryai.go)
	scout        *armoryScout       // has its own lock (scout.go)

	serverBook atomic.Pointer[serverBook] // the Global servers (servers.go), nil until read

	webhooks  webhookWaits // has its own lock
	pushWaits sync.Map     // push service host → when the wait it asked for ends (push.go)

	backups     backupList // has its own lock
	backupSetup string     // why ODYLE_BACKUP_S3_* did not apply (backups.go)
	proxySetup  string     // why ODYLE_TRUSTED_PROXY_* did not apply (proxy.go)

	storageSetup string       // why ODYLE_STORAGE_S3_* did not apply (storage.go)
	storageMove  *storageMove // the last move of the files on disk into the S3 storage
	moving       atomic.Bool  // a move runs now
	serving      atomic.Bool  // the server serves (moves start only then)
	byHand       atomic.Bool  // moves, imports and the release warm-up never start by themselves (tests run them)

	releaseAt        time.Time // the last lookup
	release          map[string]any
	releaseETag      string // of release, for asking GitHub whether it changed
	releaseChecked   bool
	releaseFetchedAt time.Time     // GitHub's last answer
	releaseError     string        // why the last lookup failed
	releaseNotBefore time.Time     // GitHub's rate limit allows no lookup before then
	releaseInFlight  chan struct{} // closed when the running lookup is done; nil while none runs

	updateAsked   map[string]any // the last Update all apps now (releases.go), told again for updateReplay
	updateAskedAt time.Time

	announcementCheckedAt time.Time // the announcement schedule's last run (settings.go)

	achievementDays sync.Map // account id → the daily period its readings last counted (achievements.go)
	readings        sync.Map // account id → its readings this minute (readerlimits.go)
}

func stateOf(app core.App) *state {
	return app.Store().GetOrSet("odyle.state", func() any {
		return &state{traffic: newTraffic(), jobs: map[string]*jobRecord{}, running: map[string]jobRun{}, vacuums: map[string]*vacuumRecord{}, portraits: newPortraitWork(), armory: newArmoryWork(), armorySearch: newArmorySearches(), upgrades: newUpgradeCache(), catalogs: newBuildCatalogCache(), curves: newPowerCurves(), ai: newAiWork(), scout: newArmoryScout(),
			changes: newOutbox(changesDelay), sightings: newOutbox(presenceDelay), presence: newPresence(), health: newHealth()}
	}).(*state)
}
