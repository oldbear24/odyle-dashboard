// Server status (#/odyle/status), Usage (#/odyle/usage) and Storage & backups (#/odyle/storage):
// three views of the same status answer (statusFeed).
const {
  pageLink,
  timestamp,
  number,
  capital,
  ago,
  when,
  signature,
  millis,
  minuteLabel,
  readerLabels,
  older,
  byVersion,
  layout,
  stat,
  statusFeed,
} = await import('./odyle.js' + new URL(import.meta.url).search);

// The traffic chart's series, stacked from the baseline in this order (rejected first, so
// it is read against the axis); colors in odyle.css.
const series = [
  { id: 'rejected', label: 'Rejected' },
  { id: 'app', label: 'Windows app' },
  { id: 'web', label: 'Dashboard' },
  { id: 'read', label: 'Reads' },
];
const sourceLabels = { app: 'Windows app', web: 'Dashboard', read: 'Read' };
const plotHeight = 160;
// The scale's top: 2, 4, 6, 8 or 10 times a power of ten, so its half is a whole number too.
function ceiling(value) {
  for (let power = 1; ; power *= 10)
    for (const step of [2, 4, 6, 8, 10]) if (step * power >= value) return step * power;
}
const duration = ms => {
  const m = Math.floor(ms / 60000);
  return !(m >= 1)
    ? Math.max(0, Math.floor(ms / 1000) || 0) + 's'
    : m < 60
      ? m + 'm'
      : m < 1440
        ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm'
        : Math.floor(m / 1440) + 'd ' + Math.floor((m % 1440) / 60) + 'h';
};
const share = (part, whole) =>
  whole ? ((part / whole) * 100).toLocaleString([], { maximumFractionDigits: 1 }) + ' %' : '—';
// Packet routes link to the packet list, filtered; reads are never listed as packets.
const packets = (kind, extra = '') => '#/odyle?kind=' + encodeURIComponent(kind) + extra;
// The stored days' columns (odyle-stats job, backend/odyle/stats.go).
const dayHeads = [
  ['day', 'Day'],
  ['accounts', 'Accounts'],
  ['activeAccounts', 'Active 24 h'],
  ['pairedAccounts', 'Paired'],
  ['readingAccounts', 'Reading'],
  ['sharingAccounts', 'Sharing'],
  ['roomsReading', 'Rooms together'],
  ['readings', 'Odyle changes'],
  ['roomsWithRuns', 'Rooms with runs'],
  ['wishlistEntries', 'Wishes'],
  ['taskAccounts', 'With tasks'],
  ['discordRooms', 'Discord'],
];
// A daily backup schedule ("minute hour * * *", UTC) in words; any other as PocketBase takes it.
function schedule(cron) {
  const daily = /^(\d{1,2}) (\d{1,2}) \* \* \*$/.exec(cron || '');
  return !cron ? 'Off' : daily ? 'Daily ' + daily[2].padStart(2, '0') + ':' + daily[1].padStart(2, '0') + ' UTC' : cron;
}
const size = bytes => (typeof bytes === 'number' ? app.utils.formattedFileSize(bytes) : '—');

// What backups and files need: no backup for 48 hours, or an S3 setup or move that failed. On Server
// status with the server's other warnings, and on Storage & backups beside what they are about.
function storageWarnings({ state, now }) {
  const backups = () => state.data.backups || {},
    storage = () => state.data.storage || {};
  const stale = () => Boolean(state.data.serverNow) && !(now() - timestamp(backups().latest?.at) < 48 * 3600000);
  return {
    stale,
    alerts: [
      () =>
        stale()
          ? t.div(
              { className: 'alert warning m-b-sm' },
              backups().latest
                ? 'No backup in the last 48 hours: the newest is from ' + when(backups().latest.at) + '. '
                : 'There is no backup yet. ',
              !backups().schedule
                ? 'Scheduled backups are off; turn them on under '
                : backups().latest
                  ? 'Check the server log for failed backups, and make one now under '
                  : 'Backups run ' +
                    (/^Daily /.test(schedule(backups().schedule))
                      ? schedule(backups().schedule).replace('Daily ', 'daily at ')
                      : 'on the schedule ' + backups().schedule) +
                    '; make one now under ',
              t.a({ href: '#/settings/backups' }, 'Settings → Backups'),
              '.',
            )
          : null,
      () =>
        [backups().setup, storage().setup]
          .filter(Boolean)
          .map(problem => t.div({ className: 'alert warning m-b-sm odyle-error' }, problem)),
    ],
  };
}

export function statusPage() {
  // hover is the minute (its time) the chart's tooltip shows.
  const feed = statusFeed({ hover: '', profiling: '' });
  const { state, now, load, polling, failure } = feed;
  const traffic = () => state.data.traffic,
    minutes = () => traffic().minutes,
    total = m => series.reduce((sum, s) => sum + m[s.id], 0);
  const top = () => ceiling(Math.max(0, ...minutes().map(total)));
  const busiest = () => Math.max(0, ...minutes().map(total));
  // Per minute over the hour, or over the minutes since a server start less than an hour ago.
  const perMinute = () =>
    traffic().total.count /
    Math.min(60, Math.max(1, Math.ceil((now() - timestamp(state.data.startedAt)) / 60000)) || 60);
  const latest = () => state.data.release.version || '';
  const storage = storageWarnings(feed),
    proxy = () => state.data.proxy || { headers: [] };
  const readers = () =>
    state.data.readers || {
      reporting: 0,
      connected: 0,
      stuck: 0,
      statuses: {},
      games: [],
      refusedAdapters: [],
      alerts: false,
    };
  const clock = () => readers().clock || { checked: 0, matched: 0, checkedToday: 0, missedToday: 0 };
  // Most of an hour's requests (20 or more) from private or loopback addresses come through
  // a reverse proxy, and rate limits count all of them as one client unless it is trusted.
  const proxied = () => traffic().total.count >= 20 && (traffic().private || 0) * 2 > traffic().total.count;
  // The page that shows more of a problem the server reports (its key in backend/odyle/alerts.go).
  const problemPage = key =>
    ({ backup: '#/odyle/storage', storage: '#/odyle/storage', armory: '#/odyle/armory', job: '#/odyle/jobs' })[
      key.split(':')[0]
    ];

  // Requests per minute, stacked by source. Each minute's column is its hover target; the
  // arrow keys move through the minutes when the chart has focus.
  const segment = (m, s, scale) =>
    m[s.id]
      ? t.div({
          className: 'odyle-segment ' + s.id,
          style: 'height:' + Math.max(2, Math.round((m[s.id] / scale) * plotHeight)) + 'px',
        })
      : null;
  const column = m => {
    const scale = top();
    return t.div(
      {
        rid: m.at + '@' + signature(m) + '@' + scale,
        className: () => 'odyle-minute' + (state.hover === m.at ? ' active' : ''),
        onpointerenter: () => (state.hover = m.at),
      },
      total(m)
        ? t.div(
            { className: 'odyle-bar' },
            series.map(s => segment(m, s, scale)),
          )
        : null,
    );
  };
  const hovered = () => minutes().findIndex(m => m.at === state.hover);
  const tip = () => {
    const i = hovered();
    if (i < 0) return null;
    // Beside the minute, towards the middle of the chart, so the bar stays in sight.
    const m = minutes()[i],
      side = i < minutes().length / 2 ? ' after' : ' before';
    return t.div(
      { className: 'odyle-tip' + side, style: 'left:' + ((i + 0.5) / minutes().length) * 100 + '%' },
      t.div(
        { className: 'txt-hint txt-sm' },
        minuteLabel(m.at) + ' – ' + minuteLabel(new Date(timestamp(m.at) + 60000).toISOString()),
      ),
      series.map(s =>
        t.div(
          { className: 'odyle-tip-row' },
          t.span({ className: 'odyle-key-line ' + s.id }),
          t.strong(null, number(m[s.id])),
          t.span({ className: 'txt-hint' }, s.label),
        ),
      ),
      t.div(
        { className: 'odyle-tip-row total' },
        t.strong(null, number(total(m))),
        t.span({ className: 'txt-hint' }, total(m) === 1 ? 'request' : 'requests'),
      ),
    );
  };
  function move(e) {
    const list = minutes(),
      i = hovered(),
      last = list.length - 1;
    const next = {
      ArrowLeft: Math.max(0, (i < 0 ? last : i) - 1),
      ArrowRight: Math.min(last, (i < 0 ? last : i) + 1),
      Home: 0,
      End: last,
    }[e.key];
    if (next === undefined || !list.length) return;
    e.preventDefault();
    state.hover = list[next].at;
  }
  const legend = () =>
    series.map(s =>
      t.span(
        { className: 'odyle-key' },
        t.span({ className: 'odyle-swatch ' + s.id }),
        s.id === 'rejected' ? t.i({ className: 'ri-error-warning-line', ariaHidden: true }) : null,
        s.label,
        ' ',
        t.strong(null, () => number(minutes().reduce((sum, m) => sum + m[s.id], 0))),
      ),
    );
  const chart = t.div(
    {
      className: 'odyle-chart',
      tabIndex: 0,
      role: 'group',
      ariaLabel: 'Requests per minute over the last hour. The arrow keys read each minute.',
      onkeydown: move,
      onfocus: () => {
        if (!state.hover && minutes().length) state.hover = minutes()[minutes().length - 1].at;
      },
      onblur: () => (state.hover = ''),
    },
    t.div({ className: 'odyle-legend' }, legend()),
    t.div(
      { className: 'odyle-plot', style: 'height:' + plotHeight + 'px' },
      t.div(
        { className: 'odyle-gridline', style: 'bottom:' + plotHeight + 'px' },
        t.span(null, () => number(top())),
      ),
      t.div(
        { className: 'odyle-gridline', style: 'bottom:' + plotHeight / 2 + 'px' },
        t.span(null, () => number(top() / 2)),
      ),
      t.div({ className: 'odyle-gridline base', style: 'bottom:0' }, t.span(null, '0')),
      t.div(
        {
          className: 'odyle-bars',
          onpointerleave: () => {
            if (document.activeElement !== chart) state.hover = '';
          },
        },
        () => minutes().map(column),
      ),
      t.div({ className: 'odyle-tip-layer', ariaLive: 'polite' }, tip),
    ),
    // A time under every quarter hour.
    t.div({ className: 'odyle-axis', ariaHidden: true }, () =>
      minutes().map(m =>
        t.span({ rid: m.at }, new Date(timestamp(m.at)).getMinutes() % 15 === 0 ? minuteLabel(m.at) : ''),
      ),
    ),
  );
  // The same minutes as a table, newest first, for reading without the chart.
  const minuteTable = () => {
    const busy = minutes().filter(total).reverse();
    return busy.length
      ? t.div(
          { className: 'odyle-table m-t-xs' },
          t.table(
            null,
            t.thead(
              null,
              t.tr(
                null,
                t.th(null, 'Minute'),
                series.map(s => t.th({ className: 'txt-right' }, s.label)),
                t.th({ className: 'txt-right' }, 'Total'),
              ),
            ),
            t.tbody(
              null,
              busy.map(m =>
                t.tr(
                  null,
                  t.td({ className: 'txt-nowrap' }, minuteLabel(m.at)),
                  series.map(s => t.td({ className: 'txt-right' }, number(m[s.id]))),
                  t.td({ className: 'txt-right txt-bold' }, number(total(m))),
                ),
              ),
            ),
          ),
        )
      : t.div({ className: 'txt-hint txt-sm m-t-xs' }, 'No requests in the last hour.');
  };

  const routeRow = r =>
    t.tr(
      { rid: signature(r) },
      t.td(
        { className: 'txt-code' },
        r.source === 'read' ? r.kind : t.a({ href: packets(r.kind), title: 'Show these packets' }, r.kind),
      ),
      t.td(null, sourceLabels[r.source] || r.source),
      t.td({ className: 'txt-right' }, number(r.count)),
      t.td(
        { className: 'txt-right txt-nowrap' },
        !r.rejected
          ? t.span({ className: 'txt-hint' }, '0')
          : r.source === 'read'
            ? t.span({ className: 'txt-danger' }, number(r.rejected) + ' · ' + share(r.rejected, r.count))
            : t.a(
                {
                  href: packets(r.kind, '&filter=rejected'),
                  className: 'txt-danger',
                  title: 'Show the rejected ones among the latest packets',
                },
                number(r.rejected) + ' · ' + share(r.rejected, r.count),
              ),
      ),
      t.td({ className: 'txt-right txt-nowrap' }, millis(r.averageMs)),
      t.td({ className: 'txt-right txt-nowrap' }, '≤ ' + millis(r.medianMs)),
      t.td({ className: 'txt-right txt-nowrap' }, '≤ ' + millis(r.p95Ms)),
      t.td({ className: 'txt-right txt-nowrap' }, millis(r.maxMs)),
    );
  const routeHeads = ['Route', 'Source', 'Requests', 'Rejected', 'Average', 'Median', '95 %', 'Slowest'];
  const reasonRow = r =>
    t.tr(
      { rid: signature(r) },
      t.td({ className: 'odyle-error' }, r.message),
      t.td({ className: 'txt-code txt-nowrap' }, r.kind),
      t.td({ className: 'txt-right' }, number(r.count)),
      t.td({ className: 'txt-nowrap odyle-age', title: when(r.lastAt) }, () => ago(r.lastAt, now())),
      t.td(
        { className: 'txt-right txt-nowrap' },
        r.kind.startsWith('GET ')
          ? null
          : t.a(
              { href: packets(r.kind, '&filter=rejected'), title: 'The rejected ones among the latest packets' },
              'Show packets',
            ),
      ),
    );
  const versionRow = v =>
    t.tr(
      { rid: signature(v) + '@' + latest() },
      t.td({ className: 'txt-code' }, v.version || t.span({ className: 'txt-hint' }, 'not sent (older app)')),
      t.td({ className: 'txt-right' }, number(v.apps)),
      t.td(
        null,
        !v.version || !latest()
          ? null
          : older(v.version, latest())
            ? t.span({ className: 'label sm warning' }, 'update available')
            : t.span({ className: 'txt-hint txt-sm' }, 'newest'),
      ),
    );
  const release = () => state.data.release;
  const build = () => state.data.build,
    run = () => state.data.runtime;
  // Go's profiles of the running server, saved as files for go tool pprof.
  async function profile(name, query = '') {
    state.profiling = name;
    try {
      const res = await fetch(app.pb.buildURL('/api/odyle/admin/pprof/' + name + query), {
        headers: { Authorization: app.pb.authStore.token },
      });
      if (!res.ok) throw new Error('The ' + name + ' profile could not be taken (' + res.status + ').');
      const link = t.a({
        href: URL.createObjectURL(await res.blob()),
        download: 'odyle-' + name + '-' + new Date().toISOString().slice(0, 19).replace(/:/g, '') + '.pb.gz',
      });
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (error) {
      state.failed = error.message;
    }
    state.profiling = '';
  }
  const profileButton = (name, label, query) =>
    t.button(
      {
        type: 'button',
        className: 'btn sm secondary',
        disabled: () => Boolean(state.profiling),
        onclick: () => profile(name, query),
      },
      () => (state.profiling === name ? 'Taking…' : label),
    );

  return layout(
    '#/odyle/status',
    app.components.refreshButton({ onclick: load }),
    t.div(
      polling,
      failure,
      ...storage.alerts,
      () =>
        proxied()
          ? t.div(
              { className: 'alert warning m-b-sm' },
              number(traffic().private) +
                " of the last hour's " +
                number(traffic().total.count) +
                ' requests came from private or loopback addresses',
              proxy().headers.length
                ? ' although ' +
                    proxy().headers.join(', ') +
                    " is trusted. Check that your reverse proxy sets it with the client's address."
                : ' and no proxy header is trusted, so rate limits count everyone behind your reverse proxy as one client. Set ODYLE_TRUSTED_PROXY_HEADERS to the header your proxy writes (docs/deployment.md).',
            )
          : null,
      () =>
        readers().stuck
          ? t.div(
              { className: 'alert warning m-b-sm' },
              number(readers().stuck) +
                ' of ' +
                number(readers().connected) +
                (readers().connected === 1 ? ' app' : ' apps') +
                ' connected to the game have read no Odyle they could save for 10 minutes' +
                (readers().games.length
                  ? ' (' +
                    readers()
                      .games.map(g => g.game)
                      .join(', ') +
                    ')'
                  : '') +
                '. After a game patch, pause the readers under ',
              pageLink('#/odyle/controls'),
              ' or switch the adapter off under ',
              pageLink('#/odyle/adapters'),
              ", then follow the patch-day runbook in the Windows app's docs/packet-reader.md.",
            )
          : null,
      () =>
        clock().checkedToday >= 5 && clock().missedToday * 2 > clock().checkedToday
          ? t.div(
              { className: 'alert warning m-b-sm' },
              number(clock().missedToday) +
                ' of ' +
                number(clock().checkedToday) +
                ' login readings in the last 24 hours did not match the Odyle clock. A game patch may have changed the regeneration: check its rules under ',
              pageLink('#/odyle/settings'),
              ', or hide the Odyle clock there until they are right.',
            )
          : null,
      () =>
        readers().refusedAdapters.length
          ? t.div(
              { className: 'alert warning m-b-sm' },
              'Readings arrive under ' +
                readers().refusedAdapters.join(', ') +
                ', which this backend refuses, so they are not saved. Accept it under ',
              pageLink('#/odyle/adapters'),
              ' or deploy the backend that lists it.',
            )
          : null,
      () => (proxy().setup ? t.div({ className: 'alert warning m-b-sm odyle-error' }, proxy().setup) : null),
      // The server's own problems the operator alerts tell of (backend/odyle/alerts.go), but a stale backup warned of above.
      () =>
        (readers().serverProblems || [])
          .filter(p => !(p.key === 'backup' && storage.stale()))
          .map(p =>
            t.div(
              { className: 'alert warning m-b-sm odyle-error' },
              p.message,
              problemPage(p.key) ? [' More under ', pageLink(problemPage(p.key)), '.'] : null,
            ),
          ),
      t.div(
        { className: 'odyle-stats m-b-base' },
        stat(
          'Server running',
          () => (state.data.startedAt ? duration(now() - timestamp(state.data.startedAt)) : '—'),
          () => (state.data.startedAt ? 'since ' + when(state.data.startedAt) : ''),
        ),
        stat(
          'Requests last hour',
          () => number(traffic().total.count),
          () =>
            perMinute().toLocaleString([], { maximumFractionDigits: 1 }) + ' a minute · busiest ' + number(busiest()),
        ),
        stat(
          'Rejected last hour',
          () => number(traffic().total.rejected),
          () => share(traffic().total.rejected, traffic().total.count) + ' of the requests',
        ),
        stat(
          'Handling time',
          () => (traffic().total.count ? '≤ ' + millis(traffic().total.p95Ms) : '—'),
          () =>
            traffic().total.count
              ? '95 % of requests · median ≤ ' +
                millis(traffic().total.medianMs) +
                ' · slowest ' +
                millis(traffic().total.maxMs)
              : 'no requests yet',
        ),
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Requests per minute'),
        t.span({ className: 'txt-hint txt-sm' }, 'the last hour, by source; rejected ones from any source'),
      ),
      t.div(
        { className: 'odyle-card m-b-base' },
        chart,
        t.details(
          { className: 'odyle-minutes' },
          t.summary({ className: 'txt-sm' }, 'Minutes as a table'),
          minuteTable,
        ),
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Routes'),
        t.span({ className: 'txt-hint txt-sm' }, 'the last hour, busiest first'),
      ),
      t.div(
        { className: 'odyle-table m-b-xs' },
        t.table(
          null,
          t.thead(
            null,
            t.tr(
              null,
              routeHeads.map((h, i) => t.th({ className: i > 1 ? 'txt-right' : '' }, h)),
            ),
          ),
          t.tbody(null, () =>
            traffic().routes.length
              ? traffic().routes.map(routeRow)
              : t.tr(
                  null,
                  t.td({ colSpan: routeHeads.length, className: 'txt-hint txt-center' }, () =>
                    state.loading ? 'Loading…' : 'No requests in the last hour.',
                  ),
                ),
          ),
        ),
      ),
      t.p(
        { className: 'txt-hint txt-sm m-b-base' },
        "Handling time is measured inside Odyle's route, from the request to its answer. Median and 95 % are upper bounds: times are counted in steps of 1, 2, 5, 10, 25, 50, 100, 250 and 500 ms, 1, 2.5 and 5 s.",
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Rejection reasons'),
        t.span({ className: 'txt-hint txt-sm' }, 'the last hour, most frequent first'),
      ),
      t.div(
        { className: 'odyle-table m-b-base' },
        t.table(
          null,
          t.thead(
            null,
            t.tr(
              null,
              t.th(null, 'Reason'),
              t.th(null, 'Route'),
              t.th({ className: 'txt-right' }, 'Count'),
              t.th(null, 'Last'),
              t.th(null, ''),
            ),
          ),
          t.tbody(null, () =>
            traffic().errors.length
              ? traffic().errors.map(reasonRow)
              : t.tr(
                  null,
                  t.td({ colSpan: 5, className: 'txt-hint txt-center' }, () =>
                    state.loading ? 'Loading…' : 'Nothing was rejected in the last hour.',
                  ),
                ),
          ),
        ),
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Readers'),
        t.span({ className: 'txt-hint txt-sm' }, "what the connected apps' readers report with their heartbeats, now"),
      ),
      t.div(
        { className: 'odyle-stats m-b-sm' },
        stat(
          'Reporting',
          () => number(readers().reporting),
          () =>
            Object.entries(readers().statuses)
              .map(([s, n]) => number(n) + ' ' + (readerLabels[s] || s))
              .join(' · ') || 'no reports yet; apps send them from the next Windows release on',
        ),
        stat(
          'Listening, nothing saved',
          () => number(readers().stuck),
          () => 'for 10 minutes, of ' + number(readers().connected) + ' connected to the game',
        ),
        stat(
          'Game builds',
          () =>
            readers().games.length
              ? readers()
                  .games.map(g => g.game.replace(/^Steam build /, ''))
                  .join(', ')
              : '—',
          () =>
            readers().games.length
              ? readers()
                  .games.map(g => number(g.apps) + ' on ' + g.game)
                  .join(' · ')
              : 'Steam builds the apps read',
        ),
        stat(
          'Odyle clock',
          () => (clock().checked ? Math.round((clock().matched / clock().checked) * 100) + '%' : '—'),
          () =>
            clock().checked
              ? number(clock().matched) +
                ' of ' +
                number(clock().checked) +
                ' login readings of the last 7 days matched its projection'
              : 'login readings after a tick, compared with its projection',
        ),
        stat(
          'Operator alerts',
          () => (readers().alerts ? 'on' : 'off'),
          () =>
            readers().alerts
              ? 'Discord, by the Reader health job every 5 minutes'
              : 'set ODYLE_ALERT_WEBHOOK to a Discord webhook',
        ),
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Windows app'),
        t.span(
          { className: 'txt-hint txt-sm' },
          'the newest release, and the versions connected now; update them all at once under ',
          pageLink('#/odyle'),
          ', hold a version back under ',
          pageLink('#/odyle/adapters'),
        ),
      ),
      t.div(
        { className: 'grid m-b-base' },
        t.div(
          { className: 'col-lg-5' },
          t.div(
            { className: 'odyle-card' },
            t.div({ className: 'txt-hint txt-sm' }, 'Newest release'),
            t.div({ className: 'txt-lg txt-bold' }, () => latest() || '—'),
            t.div({ className: 'txt-sm' }, () =>
              release().publishedAt ? 'published ' + when(release().publishedAt) : 'not known yet',
            ),
            t.div({ className: 'txt-hint txt-sm' }, () =>
              release().checkedAt
                ? 'GitHub checked ' +
                  ago(release().checkedAt, now()) +
                  (release().fetchedAt
                    ? ', last answered ' + ago(release().fetchedAt, now())
                    : ', no answer since the server started')
                : '',
            ),
            () =>
              release().error
                ? t.div({ className: 'alert warning m-t-xs odyle-error' }, 'The last lookup failed: ', release().error)
                : null,
            () =>
              release().repository
                ? t.a(
                    {
                      className: 'txt-sm',
                      href: 'https://github.com/' + release().repository + '/releases',
                      target: '_blank',
                      rel: 'noopener noreferrer',
                    },
                    'Releases on GitHub ↗',
                  )
                : null,
          ),
        ),
        t.div(
          { className: 'col-lg-7' },
          t.div(
            { className: 'odyle-table' },
            t.table(
              null,
              t.thead(
                null,
                t.tr(
                  null,
                  t.th(null, 'Connected app version'),
                  t.th({ className: 'txt-right' }, 'Apps'),
                  t.th(null, ''),
                ),
              ),
              t.tbody(null, () =>
                state.data.versions.length
                  ? state.data.versions
                      .slice()
                      .sort((a, b) => byVersion(a.version, b.version))
                      .map(versionRow)
                  : t.tr(
                      null,
                      t.td({ colSpan: 3, className: 'txt-hint txt-center' }, () =>
                        state.loading ? 'Loading…' : 'No Windows app is connected.',
                      ),
                    ),
              ),
            ),
          ),
          t.div({ className: 'field-help' }, 'Apps in contact within the last 90 seconds.'),
        ),
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Server'),
        t.span({ className: 'txt-hint txt-sm' }, () =>
          [build().go, build().pocketbase ? 'PocketBase ' + build().pocketbase : '', build().platform]
            .filter(Boolean)
            .join(' · '),
        ),
      ),
      t.div(
        { className: 'odyle-stats m-b-sm' },
        stat(
          'Version',
          () => build().version || '—',
          () =>
            build().commit
              ? 'commit ' +
                build().commit.slice(0, 12) +
                (build().modified ? ' (modified)' : '') +
                (build().builtAt ? ' · ' + when(build().builtAt) : '')
              : '',
        ),
        stat(
          'Goroutines',
          () => number(run().goroutines),
          () => number(run().realtimeClients) + ' realtime connections',
        ),
        stat(
          'Memory',
          () => size(run().heapBytes),
          () => number(run().heapObjects) + ' objects · ' + size(run().systemBytes) + ' from the system',
        ),
        stat(
          'Garbage collection',
          () => number(run().gcCycles),
          () =>
            typeof run().lastPauseMs === 'number'
              ? 'cycles · last pause ' + millis(run().lastPauseMs) + ' · ' + millis(run().pauseTotalMs) + ' in all'
              : '',
        ),
        stat(
          'Processors',
          () => number(run().maxProcs),
          () => (typeof run().cpus === 'number' ? 'in use of ' + number(run().cpus) + ' CPUs' : ''),
        ),
        stat(
          'Trusted proxy',
          () => (proxy().headers.length ? proxy().headers.join(', ') : 'none'),
          () =>
            (proxy().headers.length ? (proxy().leftmost ? 'leftmost' : 'rightmost') + ' address · ' : '') +
            (traffic().total.count
              ? share(traffic().private, traffic().total.count) + " of the last hour's requests from private addresses"
              : 'no requests in the last hour'),
        ),
      ),
      t.div(
        { className: 'flex m-b-base odyle-profiles' },
        t.span({ className: 'txt-hint txt-sm' }, 'Profiles for go tool pprof:'),
        profileButton('profile', 'CPU, 30 s', '?seconds=30'),
        profileButton('heap', 'Heap'),
        profileButton('allocs', 'Allocations'),
        profileButton('goroutine', 'Goroutines'),
      ),
      t.p(
        { className: 'txt-hint txt-sm' },
        "Traffic counts every Odyle route, the dashboard's reads included, per minute in server memory only; a restart starts it over, and requests refused before Odyle handles them (no sign-in) are not counted. The page refreshes every 10 seconds.",
      ),
    ),
  );
}

export function usagePage() {
  const { state, load, polling, failure } = statusFeed();
  const counts = name => state.data.counts[name] || {};
  const reached = () => state.data.activation?.now || {},
    days = () => state.data.activation?.days || [];
  const dayRow = d =>
    t.tr(
      { rid: signature(d) },
      dayHeads.map(([key]) =>
        key === 'day' ? t.td({ className: 'txt-nowrap' }, d.day) : t.td({ className: 'txt-right' }, number(d[key])),
      ),
    );
  return layout(
    '#/odyle/usage',
    app.components.refreshButton({ onclick: load }),
    t.div(
      polling,
      failure,
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Activation'),
        t.span(
          { className: 'txt-hint txt-sm' },
          'accounts that reached each step and what they use, now; totals only, no account is followed',
        ),
      ),
      t.div(
        { className: 'odyle-stats m-b-sm' },
        stat(
          'Signed up',
          () => number(reached().accounts),
          () => number(reached().activeAccounts) + ' used Odyle in 24 h',
        ),
        stat(
          'Paired a PC',
          () => number(reached().pairedAccounts),
          () => share(reached().pairedAccounts, reached().accounts) + ' of the accounts',
        ),
        stat(
          'First reading',
          () => number(reached().readingAccounts),
          () => share(reached().readingAccounts, reached().pairedAccounts) + ' of those paired',
        ),
        stat(
          'Shared in a room',
          () => number(reached().sharingAccounts),
          () => share(reached().sharingAccounts, reached().readingAccounts) + ' of those reading',
        ),
        stat('Reading together', () => number(reached().roomsReading), 'rooms with 2 or more members read in 7 days'),
      ),
      t.div(
        { className: 'odyle-stats m-b-sm' },
        stat('Rooms with runs', () => number(reached().roomsWithRuns), 'from yesterday to 7 days ahead'),
        stat('Wishlist entries', () => number(reached().wishlistEntries), 'in all rooms'),
        stat('Accounts with tasks', () => number(reached().taskAccounts), 'daily or weekly'),
        stat('Discord reminders', () => number(reached().discordRooms), 'rooms with a webhook'),
        stat('Odyle changes', () => number(reached().readings), 'saved in the last 24 h'),
      ),
      t.div(
        { className: 'flex m-b-base odyle-chips' },
        t.span({ className: 'txt-hint txt-sm' }, 'Windows apps of the last 24 hours, one per PC:'),
        () =>
          (reached().appVersions || []).length
            ? reached()
                .appVersions.slice()
                .sort((a, b) => byVersion(a.version, b.version))
                .map(v => t.span({ className: 'label sm' }, (v.version || 'not sent') + ' · ' + number(v.apps)))
            : t.span({ className: 'txt-hint txt-sm' }, 'none'),
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Last 30 days'),
        t.span(
          { className: 'txt-hint txt-sm' },
          'the same totals, stored every night at 23:55 UTC by the Daily numbers job, newest first',
        ),
      ),
      t.div(
        { className: 'odyle-table m-b-base' },
        t.table(
          null,
          t.thead(
            null,
            t.tr(
              null,
              dayHeads.map(([key, label]) => t.th({ className: key === 'day' ? '' : 'txt-right' }, label)),
            ),
          ),
          t.tbody(null, () =>
            days().length
              ? days().map(dayRow)
              : t.tr(
                  null,
                  t.td({ colSpan: dayHeads.length, className: 'txt-hint txt-center' }, () =>
                    state.loading
                      ? 'Loading…'
                      : "No day stored yet. Run Daily numbers under Background jobs to store today's.",
                  ),
                ),
          ),
        ),
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Stored data'),
        t.span({ className: 'txt-hint txt-sm' }, 'what the server holds now'),
      ),
      t.div(
        { className: 'odyle-stats m-b-base' },
        stat(
          'Accounts',
          () => number(counts('accounts').total),
          () =>
            number(counts('accounts').active24h) +
            ' active in 24 h · ' +
            number(counts('accounts').active7d) +
            ' in 7 days',
        ),
        stat(
          'Characters',
          () => number(counts('characters').total),
          () => number(counts('characters').live) + ' with a live reading',
        ),
        stat(
          'Rooms',
          () => number(counts('rooms').total),
          () => number(counts('rooms').discordReminders) + ' with Discord reminders',
        ),
        stat(
          'Paired PCs',
          () => number(counts('pairedPcs').total),
          () =>
            number(counts('readerSessions').connected) +
            ' apps connected · ' +
            number(counts('readerSessions').open) +
            ' sessions open',
        ),
        stat(
          'Planned runs',
          () => number(counts('plannedRuns').total),
          () => number(counts('plannedRuns').upcoming) + ' still to start',
        ),
        stat('Odyle history', () => number(counts('historyPoints').total), 'changes of the last 30 days'),
        stat('Checklist tasks', () => number(counts('tasks').total), 'daily and weekly'),
      ),
      t.p({ className: 'txt-hint txt-sm' }, 'The page refreshes every 10 seconds.'),
    ),
  );
}

export function storagePage() {
  const feed = statusFeed({ vacuuming: '' });
  const { state, now, load, polling, failure } = feed;
  const backups = () => state.data.backups || {},
    storage = () => state.data.storage || {},
    warnings = storageWarnings(feed);
  // VACUUM rewrites a database file without the space deleted rows left (backend/odyle/vacuum.go).
  const database = () => state.data.database || {};
  const reclaimable = name =>
    database()[name + 'FreeBytes'] ? size(database()[name + 'FreeBytes']) + ' reclaimable' : 'nothing to reclaim';
  function lastVacuum(name) {
    const v = database().vacuums?.[name];
    return !v
      ? 'not vacuumed since the server started'
      : v.error
        ? 'last vacuum failed ' + ago(v.at, now())
        : 'vacuumed ' + ago(v.at, now()) + ', ' + size(v.beforeBytes) + ' → ' + size(v.afterBytes);
  }
  function vacuum(name, label) {
    app.modals.confirm(
      'Vacuum the ' +
        label +
        ' database? It rewrites its ' +
        size(database()[name + 'Bytes']) +
        ', needs about as much free disk space for a moment, and every write to it waits until it is done.',
      async () => {
        state.vacuuming = name;
        try {
          const data = await app.pb.send('/api/odyle/admin/vacuum/' + name, { method: 'POST', requestKey: null });
          state.data = { ...state.data, database: data.database };
          const r = data.result;
          if (r.error) app.toasts.error('The ' + label + ' vacuum failed: ' + r.error);
          else
            app.toasts.success(
              capital(label) +
                ' database vacuumed in ' +
                millis(r.ms) +
                ': ' +
                size(r.beforeBytes) +
                ' → ' +
                size(r.afterBytes) +
                '.',
            );
        } catch (error) {
          app.checkApiError(error);
        }
        state.vacuuming = '';
      },
      null,
      { yesButton: 'Vacuum' },
    );
  }
  const vacuumButton = (name, label) =>
    t.button(
      {
        type: 'button',
        className: () => 'btn sm secondary' + (state.vacuuming === name ? ' loading' : ''),
        disabled: () => Boolean(state.vacuuming || database().vacuuming),
        onclick: () => vacuum(name, label),
      },
      t.i({ className: 'ri-eraser-line', ariaHidden: true }),
      t.span({ className: 'txt' }, 'Vacuum ' + label),
    );

  return layout(
    '#/odyle/storage',
    app.components.refreshButton({ onclick: load }),
    t.div(
      polling,
      failure,
      ...warnings.alerts,
      () =>
        (state.data.readers?.serverProblems || [])
          .filter(p => (p.key === 'backup' && !warnings.stale()) || p.key === 'storage')
          .map(p => t.div({ className: 'alert warning m-b-sm odyle-error' }, p.message)),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Backups'),
        t.a({ className: 'txt-sm', href: '#/settings/backups' }, 'Settings → Backups'),
      ),
      t.div(
        { className: 'odyle-stats m-b-sm' },
        stat(
          'Last backup',
          () => (backups().latest ? ago(backups().latest.at, now()) : '—'),
          () => (backups().latest ? size(backups().latest.size) + ' · ' + backups().latest.name : 'none yet'),
        ),
        stat(
          'Schedule',
          () => schedule(backups().schedule),
          () => (backups().schedule ? 'keeps the newest ' + number(backups().keep) : 'backups only by hand'),
        ),
        stat(
          'Stored',
          () => number(backups().count),
          () => (backups().offHost ? 'off the host, in S3 storage' : 'on the data volume only'),
        ),
      ),
      () =>
        backups().error
          ? t.div(
              { className: 'alert warning m-b-sm odyle-error' },
              'The backups could not be listed: ' + backups().error,
            )
          : null,
      t.p({ className: 'txt-hint txt-sm m-b-base' }, () =>
        backups().offHost
          ? 'Backups go to S3 storage, set by ODYLE_BACKUP_S3_* or under Settings → Backups. Restore one there, or by hand as docs/deployment.md describes.'
          : 'Backups stay on the same disk as the data and would be lost with it. Set ODYLE_BACKUP_S3_* to keep them off the host (docs/deployment.md). Restore one under Settings → Backups.',
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Files'),
        t.a({ className: 'txt-sm', href: '#/settings/storage' }, 'Settings → Files storage'),
      ),
      t.div(
        { className: 'odyle-stats m-b-sm' },
        stat(
          'Kept in',
          () => (storage().offHost ? 'S3 storage' : 'the data volume'),
          () => (storage().offHost ? 'bucket ' + storage().bucket : 'pb_data/storage'),
        ),
        stat(
          'Moved into S3',
          () => (storage().moving ? 'moving…' : storage().moved ? number(storage().moved.files) : '—'),
          () =>
            storage().moved
              ? (storage().moved.files ? size(storage().moved.bytes) : 'nothing was left on disk') +
                ' · ' +
                ago(storage().moved.at, now()) +
                (storage().moved.failed ? ' · ' + number(storage().moved.failed) + ' failed' : '')
              : storage().offHost
                ? 'the files on disk move when the server starts'
                : 'the files on disk move once S3 storage is on',
        ),
      ),
      () =>
        storage().moved?.error
          ? t.div(
              { className: 'alert warning m-b-sm odyle-error' },
              'Some files could not be moved into S3 storage and stay on disk until the next start: ' +
                storage().moved.error,
            )
          : null,
      t.p({ className: 'txt-hint txt-sm m-b-base' }, () =>
        storage().offHost
          ? "Character portraits and the armory's images are kept in S3 storage, set by ODYLE_STORAGE_S3_* or under Settings → Files storage. Browsers still load them from this server and keep them. They are copies of PLAYNC's images, so backups leave them out."
          : "Character portraits and the armory's images are kept on the data volume. Set ODYLE_STORAGE_S3_* to keep them in S3 storage instead (docs/deployment.md); the files on disk then move there.",
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Database'),
        t.span({ className: 'txt-hint txt-sm' }, 'SQLite files on the data volume, with their write-ahead logs'),
      ),
      t.div(
        { className: 'odyle-stats m-b-sm' },
        stat(
          'Data',
          () => size(database().dataBytes),
          () => reclaimable('data') + ' · ' + lastVacuum('data'),
        ),
        stat(
          'Logs',
          () => size(database().logsBytes),
          () => reclaimable('logs') + ' · ' + lastVacuum('logs'),
        ),
      ),
      t.div({ className: 'flex m-b-xs odyle-profiles' }, vacuumButton('data', 'data'), vacuumButton('logs', 'logs')),
      t.p(
        { className: 'txt-hint txt-sm m-b-base' },
        'Deleted rows (expired sessions, old history, request logs) leave free pages inside the file. A vacuum rewrites the file without them and gives the space back to the disk; while it runs, every write to that database waits. Vacuum after a large clean-up, ideally at a quiet hour.',
      ),
    ),
  );
}
