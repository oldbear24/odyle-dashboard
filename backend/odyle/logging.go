package odyle

import (
	"errors"
	"log/slog"
	"net/http"
	"os"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/router"
)

// Odyle's own log lines: failed jobs, failed lookups at PLAYNC, Discord and GitHub, and
// deleted inactive accounts, each with its fields (job, character, room, error, …).
// They go to the standard error as text, and to PocketBase's logs, which show them
// under Logs in the superuser dashboard once Settings → Logs keeps logs at all (the
// first migration keeps none, request logs included). In --dev mode PocketBase prints
// its logs itself, so they are not written twice.
var stderrLog = slog.NewTextHandler(os.Stderr, nil)

func logger(app core.App) *slog.Logger {
	if app == nil {
		return slog.New(stderrLog)
	}
	if app.IsDev() {
		return app.Logger()
	}
	return slog.New(slog.NewMultiHandler(stderrLog, app.Logger().Handler()))
}

func warn(app core.App, msg string, args ...any) { logger(app).Warn(msg, args...) }

func info(app core.App, msg string, args ...any) { logger(app).Info(msg, args...) }

// LogPages logs the requests of the dashboard's pages and files that failed, in place of
// PocketBase's own request log (main.go). That one logs every answer from 400 up as an error, and
// robots ask any public server for pages of other software all day (/wp-login.php, /.env), so the
// errors that matter drowned in theirs: a page that is not there is logged as information only.
func LogPages(e *core.RequestEvent) error {
	started := time.Now()
	err := e.Next()
	logs := e.App.Settings().Logs
	status := e.Status()
	var failed *router.ApiError
	if errors.As(err, &failed) && status == 0 {
		status = failed.Status
	}
	// An error after a good status is the reader leaving before the answer was through.
	if logs.MaxDays == 0 || err == nil && status < 400 || status > 0 && status < 400 {
		return err
	}
	url := cut(e.Request.URL.RequestURI(), 3000)
	args := []any{"type", "request", "url", url, "method", e.Request.Method, "referer", cut(e.Request.Referer(), 2000), "userAgent", cut(e.Request.UserAgent(), 2000),
		"status", status, "execTime", float64(time.Since(started)) / float64(time.Millisecond)}
	if logs.LogIP {
		args = append(args, "userIP", e.RealIP(), "remoteIP", e.RemoteIP())
	}
	level := slog.LevelError
	if status == http.StatusNotFound {
		level = slog.LevelInfo
	} else if err != nil {
		args = append(args, "error", err.Error())
	}
	// PocketBase's logs alone, as its request log: not the standard error.
	e.App.Logger().Log(e.Request.Context(), level, e.Request.Method+" "+url, args...)
	return err
}

// loginAlerts keeps a login alert that cannot be sent out of the warnings while no mail server is
// set up: PocketBase mails one to an account with an email that signs in from a new place, through
// sendmail without an SMTP server, which the container does not have.
func loginAlerts(app core.App) {
	app.OnMailerRecordAuthAlertSend().BindFunc(func(e *core.MailerRecordEvent) error {
		err := e.Next()
		if err != nil && !e.App.Settings().SMTP.Enabled {
			info(e.App, "No login alert was sent: no mail server is set up (Settings → Mail settings)", "collection", e.Record.Collection().Name)
			return nil
		}
		return err
	})
}
