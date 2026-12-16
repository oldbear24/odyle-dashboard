package odyle

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tests"
	batched "ganigeorgiev.com/pocketbase/pocketbase/tools/logger"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/mailer"
)

// loggedApp is a test app that keeps its logs, and what it logged since it was last asked: level
// and message.
func loggedApp(t *testing.T) (*tests.TestApp, func() []string) {
	t.Helper()
	app := newTestApp(t)
	app.Settings().Logs.MaxDays = 5
	app.Settings().Logs.MinLevel = 0
	if err := app.Save(app.Settings()); err != nil {
		t.Fatal(err)
	}
	return app, func() []string {
		t.Helper()
		batch, ok := app.Logger().Handler().(*batched.BatchHandler)
		if !ok {
			t.Fatalf("the logs' handler is %T", app.Logger().Handler())
		}
		if err := batch.WriteAll(context.WithValue(context.Background(), batched.BlockKey, true)); err != nil {
			t.Fatal(err)
		}
		logs := []*core.Log{}
		if err := app.LogQuery().OrderBy("rowid").All(&logs); err != nil {
			t.Fatal(err)
		}
		out := []string{}
		for _, l := range logs {
			out = append(out, map[int]string{0: "info ", 4: "warn ", 8: "error "}[l.Level]+l.Message)
		}
		if _, err := app.AuxDB().NewQuery("DELETE FROM _logs").Execute(); err != nil {
			t.Fatal(err)
		}
		return out
	}
}

// What robots ask for and nobody has is information; a page that fails is an error, and one that
// works is not logged.
func TestPagesOfRobotsAreNoErrors(t *testing.T) {
	app, logged := loggedApp(t)
	for path, want := range map[string]string{
		"/.env":     "info GET /.env",
		"/gone.ico": "info GET /gone.ico",
		"/broken":   "error GET /broken",
		"/fine":     "",
	} {
		scenario := tests.ApiScenario{Name: path, Method: http.MethodGet, URL: path, ExpectedStatus: map[string]int{"/broken": 500, "/fine": 200}[path], ExpectedContent: []string{"answer"},
			DisableTestAppCleanup: true, TestAppFactory: func(testing.TB) *tests.TestApp { return app },
			BeforeTestFunc: func(_ testing.TB, _ *tests.TestApp, e *core.ServeEvent) {
				e.Router.GET("/{path...}", func(e *core.RequestEvent) error {
					switch e.Request.URL.Path {
					case "/.env":
						return e.String(http.StatusNotFound, "answer: the start page")
					case "/gone.ico":
						return e.NotFoundError("No such answer.", nil)
					case "/broken":
						return e.InternalServerError("No answer.", errors.New("disk"))
					}
					return e.String(http.StatusOK, "answer")
				}).Unbind(apis.DefaultActivityLoggerMiddlewareId).BindFunc(LogPages)
			}}
		if scenario.ExpectedStatus == 0 {
			scenario.ExpectedStatus = http.StatusNotFound
		}
		logged()
		scenario.Test(t)
		got := []string{}
		for _, line := range logged() {
			if strings.Contains(line, path) {
				got = append(got, line)
			}
		}
		if strings.Join(got, "; ") != want {
			t.Errorf("%s logged %q, want %q", path, got, want)
		}
	}
}

// Without a mail server a login alert cannot be sent: no warning, while a set up one that fails
// still is.
func TestLoginAlertsWithoutAMailServer(t *testing.T) {
	app, logged := loggedApp(t)
	app.OnMailerSend().BindFunc(func(*core.MailerEvent) error { return errors.New("failed to locate a sendmail executable path") })
	collection, err := app.FindCollectionByNameOrId("users")
	if err != nil {
		t.Fatal(err)
	}
	record := core.NewRecord(collection)
	send := func() error {
		event := &core.MailerRecordEvent{}
		event.App, event.Mailer, event.Message = app, app.NewMailClient(), &mailer.Message{}
		event.Record = record
		return app.OnMailerRecordAuthAlertSend().Trigger(event, func(e *core.MailerRecordEvent) error {
			return errors.New("failed to locate a sendmail executable path")
		})
	}
	logged()
	if err := send(); err != nil {
		t.Fatalf("without a mail server: %v", err)
	}
	if got := logged(); len(got) != 1 || !strings.HasPrefix(got[0], "info No login alert was sent") {
		t.Fatalf("logged %q", got)
	}
	app.Settings().SMTP.Enabled = true
	if err := send(); err == nil {
		t.Fatal("a mail server that fails said nothing")
	}
}
