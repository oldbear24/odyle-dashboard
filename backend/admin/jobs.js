// Background jobs (#/odyle/jobs): what each job does, when it ran last and how it went; and the
// Audit log (#/odyle/audit): what superusers did.
const { timestamp, number, ago, when, localHour, signature, millis, layout } = await import(
  './odyle.js' + new URL(import.meta.url).search
);

// What each background job does; the backend's odyle/jobs.go holds the schedules and the records.
const jobInfo = {
  'odyle-expiry': {
    label: 'Clean-up',
    schedule: () => 'Every 5 minutes',
    unit: 'removed',
    about:
      'Removes invite links three days after they expired, expired pairing codes and reader sessions, Odyle history and places older than Data retention keeps them, runs a day after they started and audit log entries older than a year.',
  },
  'odyle-portraits': {
    label: 'Portrait refresh',
    schedule: () => 'Every minute',
    unit: 'portraits checked',
    about:
      'Up to five characters a run, two at a time, get their official portrait from PLAYNC: ones not looked up yet, the others daily. A character the search does not list is tried again after an hour, six hours and a day, then weekly; characters no reader has seen for 60 days wait until one does. New characters are looked up as soon as they are saved, up to ten at a time.',
  },
  'odyle-reminders': {
    label: 'Discord reminders',
    schedule: () => 'Every minute',
    unit: 'reminders posted',
    about: "Posts planned runs to their room's Discord channel 15 minutes before they start.",
  },
  'odyle-retention': {
    label: 'Inactive accounts',
    schedule: () => 'Daily at 03:17 UTC (' + localHour(3, 17) + ' here)',
    unit: 'accounts deleted',
    about: 'Deletes accounts unused for the period set under Data retention, up to 200 a night.',
  },
  'odyle-old-characters': {
    label: 'Old characters',
    schedule: () => 'Daily at 03:29 UTC (' + localHour(3, 29) + ' here)',
    unit: 'characters deleted',
    about:
      'Deletes characters no Windows reader has read or seen for 12 months, with their history, up to 500 a night. Playing one again with the reader saves it anew.',
  },
  'odyle-stats': {
    label: 'Daily numbers',
    schedule: () => 'Daily at 23:55 UTC (' + localHour(23, 55) + ' here)',
    unit: 'days stored',
    about:
      "Stores the day's activation and feature-use totals shown under Usage, so their trend survives restarts; a run by hand replaces today's. Totals only, no account is recorded.",
  },
  'odyle-health': {
    label: 'Reader health',
    schedule: () => 'Every 5 minutes',
    unit: 'alerts posted',
    about:
      "Posts to the Discord webhook in ODYLE_ALERT_WEBHOOK when most apps connected to the game have read no Odyle they could save for 10 minutes (a game patch, most likely) or readings arrive under a refused adapter, once when it starts and once when it clears. Without the variable it only keeps the readers' reports, which Server status shows.",
  },
  'odyle-cap-alerts': {
    label: 'Cap alerts',
    schedule: () => 'Hourly at :05',
    unit: 'alerts sent',
    about:
      "Tells players who turned cap alerts on when a character's natural pool, as the Odyle clock projects it, is about to reach its cap or is full: in their Windows app, open dashboards and by Web Push, outside their quiet hours. Never to rooms or Discord.",
  },
  'odyle-player-alerts': {
    label: 'Player alerts',
    schedule: () => 'Every 5 minutes, from :02',
    unit: 'alerts sent',
    about:
      'Tells players who turned them on when a character has enough Odyle for a dungeon they chose, when the character they bring to a planned run is forecast to be short for it, and which weekly entries are left before the reset: in their Windows app, open dashboards and by Web Push, outside their quiet hours. Never to rooms or Discord. While the Odyle clock is hidden only the entries are looked at.',
  },
  'odyle-membership': {
    label: 'Membership ends',
    schedule: () => 'Every 10 minutes',
    unit: 'warnings sent',
    about:
      'Switches accounts whose game membership ended, by the end their Windows app read in the game, to no membership, so the Odyle clock counts with the smaller cap. Warns players three days before the end, on its last day and when it ended: in their Windows app, open dashboards and by Web Push, outside their quiet hours.',
  },
  'odyle-push': {
    label: 'Push reminders',
    schedule: () => 'Every minute',
    unit: 'notifications sent',
    about:
      'Sends planned-run reminders by Web Push to players going to a run who turned push on, at their reminder times and outside their quiet hours. Devices whose push service forgot them are removed.',
  },
  'odyle-party-ready': {
    label: 'Party ready',
    schedule: () => 'Every minute',
    unit: 'runs told',
    about:
      'From an hour before a planned run to half an hour after its start: once everyone going plays live with enough Odyle for a cube, tells each of them once (dashboards, Windows apps and push, by their notification settings).',
  },
  'odyle-armory': {
    label: 'Armory clean-up',
    schedule: () => 'Daily at 04:41 UTC (' + localHour(4, 41) + ' here)',
    unit: 'profiles and top players forgotten',
    about:
      "Deletes armory profiles nobody opened for 30 days, forgets the top players below their class's top 500 checked more than 30 days ago, and deletes the images no profile or top player names. Hidden ones stay, so the armory keeps them out. Then reads PLAYNC's class list again and downloads the class emblems the server lacks. Profiles are fetched from PLAYNC when readers open them, one at a time, not by this job.",
  },
  'odyle-armory-scout': {
    label: 'Armory scout',
    schedule: () => 'Every minute',
    unit: 'PLAYNC pages read',
    about:
      "PLAYNC lists no rankings for Global, so this builds the armory's top players by class: up to 5 pages a run, 10 seconds apart: the info pages of the characters it found, for their combat power; then those of each class's top 500 and the 250 below them whose combat power is 3 days old, and during a refresh (Armory) of every character read before it, the strongest first; then the characters Odyle's accounts play; then searches for the party and force members apps sent and the players met in PvP, by name; else PLAYNC's character search (random servers, classes and letters); while no reader waits, the gear of the strongest top-500 characters not read for 14 days or since the refresh, each of the scout's lanes one every 3 minutes at most, so they read at once. Paused with the armory, and while PLAYNC refuses the server.",
  },
  'odyle-release': {
    label: 'Release check',
    schedule: () => 'Every 2 minutes',
    unit: 'lookups',
    about:
      'Asks GitHub for the newest Windows release. A newer one is news for every open dashboard and running app at once, so run it by hand right after publishing a release.',
  },
  'odyle-announcement': {
    label: 'Announcement schedule',
    schedule: () => 'Every minute',
    unit: 'changes told',
    about:
      'When a scheduled announcement (Announcement & switches) starts or ends, tells every open dashboard and running Windows app at once, so it shows or goes within a minute. A saved change is told when it is saved.',
  },
};
// Where a paused job is resumed: the armory's switch is on its own page.
const pausedAt = job => (job.name === 'odyle-armory-scout' ? '#/odyle/armory' : '#/odyle/controls');
const skips = {
  paused: 'Skipped, paused',
  off: 'Skipped, Data retention keeps every account',
  clock: 'Skipped, the Odyle clock is hidden under Game rules',
};

export function jobsPage() {
  const state = store({ loading: true, failed: '', jobs: [], startedAt: '', offset: 0, now: Date.now(), starting: '' });
  const now = () => state.now + state.offset;
  let poll = 0,
    tick = 0;
  const accept = data => {
    if (!Array.isArray(data?.jobs)) return;
    state.offset = timestamp(data.serverNow) - Date.now();
    state.jobs = data.jobs;
    state.startedAt = data.startedAt;
    state.failed = '';
  };
  async function load() {
    try {
      accept(await app.pb.send('/api/odyle/admin/jobs', { requestKey: null }));
    } catch (error) {
      if (!error.isAbort) state.failed = error.message || 'The jobs could not be loaded.';
    }
    state.loading = false;
  }
  const summary = (job, result) =>
    result.skipped
      ? skips[result.skipped] || 'Skipped'
      : number(result.done || 0) +
        ' ' +
        jobInfo[job.name].unit +
        (result.failed ? ' · ' + number(result.failed) + ' failed' : '');
  async function start(job) {
    if (state.starting) return;
    state.starting = job.name;
    try {
      const data = await app.pb.send('/api/odyle/admin/jobs/' + encodeURIComponent(job.name), {
        method: 'POST',
        requestKey: null,
      });
      accept(data);
      app.toasts.success(jobInfo[job.name].label + ': ' + summary(job, data.result) + '.');
    } catch (error) {
      app.checkApiError(error);
    }
    state.starting = '';
  }
  const stateLabel = job =>
    job.state === 'paused'
      ? t.a({ href: pausedAt(job), className: 'label sm warning', title: 'Resume it on its page' }, 'Paused')
      : job.state === 'off'
        ? t.span({ className: 'label sm' }, 'Off')
        : null;
  const fact = (label, ...value) =>
    t.div({ className: 'odyle-fact' }, t.div({ className: 'txt-hint txt-sm' }, label), ...value);
  // One card per job, keyed by its record: only a job that ran again is redrawn.
  const jobCard = job =>
    t.div(
      { rid: signature(job) + '@' + state.starting, className: 'odyle-job' },
      t.div(
        { className: 'flex odyle-job-head' },
        t.span({ className: 'txt-bold txt-lg' }, jobInfo[job.name].label),
        stateLabel(job),
        job.running ? t.span({ className: 'label sm info' }, 'Running') : null,
        t.div({ className: 'm-r-auto' }),
        t.span({ className: 'txt-hint txt-sm' }, jobInfo[job.name].schedule()),
        job.manual
          ? t.button(
              {
                type: 'button',
                className: () => 'btn sm secondary' + (state.starting === job.name ? ' loading' : ''),
                disabled: () => Boolean(state.starting) || job.state === 'paused' || job.running,
                title: job.state === 'paused' ? 'Paused: resume it first' : 'Run it now, outside its schedule',
                onclick: () => start(job),
              },
              t.i({ className: 'ri-play-line', ariaHidden: true }),
              t.span({ className: 'txt' }, 'Run now'),
            )
          : t.span({ className: 'label sm', title: 'It deletes accounts, so it never runs by hand' }, 'Schedule only'),
      ),
      t.div(
        { className: 'txt-hint txt-sm m-b-sm' },
        jobInfo[job.name].about,
        ' ',
        t.span({ className: 'txt-code' }, job.name),
      ),
      t.div(
        { className: 'odyle-facts' },
        fact(
          'Last run',
          job.lastRunAt
            ? [
                t.div({ title: when(job.lastRunAt) }, () => ago(job.lastRunAt, now())),
                t.div({ className: 'txt-hint txt-sm' }, number(job.ms) + ' ms' + (job.byHand ? ' · by hand' : '')),
              ]
            : t.div({ className: 'txt-hint' }, 'Not since the server started'),
        ),
        fact(
          'Result',
          job.lastRunAt
            ? t.div({ className: job.failed ? 'txt-danger' : job.skipped ? 'txt-hint' : '' }, summary(job, job))
            : t.div({ className: 'txt-hint' }, '—'),
        ),
        fact(
          'Since the server started',
          job.runs
            ? [
                t.div(
                  null,
                  number(job.runs) +
                    (job.runs === 1 ? ' run · ' : ' runs · ') +
                    number(job.totalDone) +
                    ' ' +
                    jobInfo[job.name].unit,
                ),
                job.failedRuns
                  ? t.div(
                      { className: 'txt-sm txt-danger' },
                      number(job.failedRuns) + (job.failedRuns === 1 ? ' run with failures' : ' runs with failures'),
                    )
                  : t.div({ className: 'txt-hint txt-sm' }, 'no failures'),
              ]
            : t.div({ className: 'txt-hint' }, '—'),
        ),
      ),
      // The last failure stays listed after later runs succeed.
      job.failedRuns
        ? t.div(
            { className: 'odyle-job-error' + (job.error ? ' current' : '') },
            t.span(
              { className: 'txt-sm txt-bold' },
              job.error ? 'Last run failed' : 'Last failure',
              ' ',
              t.span({ className: 'txt-hint', title: when(job.lastFailureAt) }, () => ago(job.lastFailureAt, now())),
            ),
            t.div({ className: 'odyle-error' }, job.lastError),
          )
        : null,
    );

  return layout(
    '#/odyle/jobs',
    app.components.refreshButton({ onclick: load }),
    t.div(
      {
        onmount: () => {
          load();
          poll = setInterval(load, 10000);
          tick = setInterval(() => (state.now = Date.now()), 1000);
        },
        onunmount: () => {
          clearInterval(poll);
          clearInterval(tick);
        },
      },
      () => (state.failed ? t.div({ className: 'alert danger m-b-sm' }, state.failed) : null),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Scheduled jobs'),
        t.span({ className: 'txt-hint txt-sm', title: () => when(state.startedAt) }, () =>
          state.startedAt ? 'counted since the server started ' + ago(state.startedAt, now()) : '',
        ),
      ),
      t.div({ className: 'odyle-jobs m-b-base' }, () =>
        state.jobs.length
          ? state.jobs.map(jobCard)
          : t.div({ className: 'txt-hint txt-center' }, () => (state.loading ? 'Loading…' : 'No jobs.')),
      ),
      t.p(
        { className: 'txt-hint txt-sm' },
        'Each run is recorded in server memory, so a restart starts these counts over; details of every failure are also in the server log. The account clean-up only runs on its schedule.',
      ),
    ),
  );
}

// The audit log (backend/odyle/audit.go): what superusers did, newest first, 50 at a time,
// and what they do next as it happens. Links open it filtered: #/odyle/audit?kind=settings,
// ?actor=<superuser id>.
const auditKinds = [
  { id: '', label: 'All' },
  { id: 'settings', label: 'Settings' },
  { id: 'job', label: 'Jobs' },
  { id: 'update-apps', label: 'App updates' },
  { id: 'vacuum', label: 'Vacuums' },
  { id: 'armory-refresh', label: 'Armory refreshes' },
  { id: 'ai-access', label: 'AI access' },
  { id: 'ai-knowledge', label: 'AI knowledge' },
  { id: 'card-gift', label: 'Card gifts' },
];
const auditLabels = {
  settings: 'settings',
  job: 'job run',
  'update-apps': 'update all apps',
  vacuum: 'vacuum',
  'armory-refresh': 'armory refresh',
  'ai-access': 'AI access',
  'ai-knowledge': 'AI knowledge',
  'card-gift': 'card gift',
};
const auditClass = { settings: 'info', 'update-apps': 'warning', 'armory-refresh': 'warning' };
const isoMoment = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;
// A value an entry keeps, in words: switches on and off, nothing as none, moments in local time
// with their UTC, and list entries by their name first, then what they hold.
function auditText(v) {
  if (v === undefined || v === null || v === '') return 'none';
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  if (typeof v === 'number') return number(v);
  if (typeof v === 'string') return isoMoment.test(v) ? when(v) + ' (' + v.slice(0, 16).replace('T', ' ') + ' UTC)' : v;
  if (Array.isArray(v)) return v.length ? v.map(auditText).join(', ') : 'none';
  const names = ['name', 'class', 'title', 'id'],
    pairs = Object.entries(v);
  return [
    ...pairs.filter(([key]) => names.includes(key)).map(([key, x]) => (key === 'id' ? 'map ' + x : String(x))),
    ...pairs
      .filter(([key, x]) => !names.includes(key) && x !== '' && x !== false && x !== 0 && x !== null)
      .map(([key, x]) => (x === true ? key : key + ' ' + auditText(x))),
  ].join(' · ');
}
// The rows of one changed setting: a value before and after, or each list entry added, removed
// or changed, the setting named on its first row only.
function changeRows(c) {
  if (!('added' in c || 'removed' in c || 'changed' in c || c.reordered))
    return [[c.label, auditText(c.before), auditText(c.after)]];
  const rows = [
    ...(c.added || []).map(v => [c.label, '—', 'added: ' + auditText(v)]),
    ...(c.removed || []).map(v => [c.label, auditText(v), 'removed']),
    ...(c.changed || []).map(e => [c.label, auditText(e.before), auditText(e.after)]),
  ];
  if (c.reordered) rows.push([c.label, '', 'in another order']);
  if (c.omitted) rows.push([c.label, '', number(c.omitted) + ' more, too many to keep']);
  return rows.map((row, i) => (i ? ['', row[1], row[2]] : row));
}
const bytes = n => (typeof n === 'number' ? (n / 1e6).toLocaleString([], { maximumFractionDigits: 1 }) + ' MB' : '—');

export function auditPage(route) {
  const query = name => route?.query?.[name]?.[0] || '';
  // asked numbers the loads, so an older answer never replaces a newer one.
  const state = store({
    loading: true,
    failed: '',
    entries: [],
    more: false,
    actors: [],
    keptDays: 365,
    kind: auditKinds.some(k => k.id === query('kind')) ? query('kind') : '',
    actor: query('actor'),
    search: '',
    open: '',
    loadingMore: false,
    live: false,
    offset: 0,
    now: Date.now(),
  });
  const now = () => state.now + state.offset;
  let alive = true,
    tick = 0,
    typing = 0,
    asked = 0,
    unsubscribe = null;
  const filters = (extra = {}) => ({
    ...(state.kind ? { kind: state.kind } : {}),
    ...(state.actor ? { actor: state.actor } : {}),
    ...(state.search.trim() ? { q: state.search.trim() } : {}),
    ...extra,
  });
  async function load() {
    const ask = ++asked;
    try {
      const data = await app.pb.send('/api/odyle/admin/audit', { query: filters(), requestKey: null });
      if (ask === asked && Array.isArray(data?.entries))
        Object.assign(state, {
          offset: timestamp(data.serverNow) - Date.now(),
          entries: data.entries,
          more: data.more,
          actors: data.actors || [],
          keptDays: data.keptDays || 365,
          failed: '',
        });
    } catch (error) {
      if (!error.isAbort && ask === asked) state.failed = error.message || 'The audit log could not be loaded.';
    }
    if (ask === asked) state.loading = false;
  }
  const filter = next => {
    Object.assign(state, next);
    state.open = '';
    load();
  };
  async function older() {
    const last = state.entries.at(-1),
      ask = asked;
    if (!last || state.loadingMore) return;
    state.loadingMore = true;
    try {
      const data = await app.pb.send('/api/odyle/admin/audit', {
        query: filters({ before: last.created, beforeId: last.id }),
        requestKey: null,
      });
      if (ask === asked && Array.isArray(data?.entries)) {
        const known = new Set(state.entries.map(e => e.id));
        state.entries = [...state.entries, ...data.entries.filter(e => !known.has(e.id))];
        state.more = data.more;
      }
    } catch (error) {
      if (!error.isAbort) app.checkApiError(error);
    }
    state.loadingMore = false;
  }
  // A new entry arrives over realtime as its record; it joins the list when the filters keep it.
  const words = () => state.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = e =>
    (!state.kind || e.kind === state.kind) &&
    (!state.actor || e.actor === state.actor) &&
    words().every(word =>
      (e.summary + ' ' + e.actorEmail + ' ' + JSON.stringify(e.details)).toLowerCase().includes(word),
    );
  function arrive(record) {
    const entry = {
      id: record.id,
      created: record.created,
      kind: record.kind,
      via: record.via,
      actor: record.actor,
      actorEmail: record.actorEmail,
      summary: record.summary,
      details: record.details || {},
    };
    if (entry.actor && !state.actors.some(a => a.id === entry.actor))
      state.actors = [{ id: entry.actor, email: entry.actorEmail }, ...state.actors];
    if (matches(entry) && !state.entries.some(e => e.id === entry.id))
      state.entries = [{ ...entry, fresh: true }, ...state.entries];
  }
  const actorName = () =>
    state.actors.find(a => a.id === state.actor)?.email ||
    state.entries.find(e => e.actor === state.actor)?.actorEmail ||
    state.actor;
  const narrowed = () => state.kind || state.actor || words().length;
  function exportShown() {
    const entries = state.entries.map(({ fresh, ...entry }) => entry);
    app.utils.downloadJSON(
      {
        exportedAt: new Date().toISOString(),
        server: location.origin,
        filters: { kind: state.kind, actor: state.actor, search: state.search.trim() },
        entries,
      },
      'odyle-audit-' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-'),
    );
  }
  const chip = (label, value, clear) =>
    t.span(
      { className: 'label sm odyle-chip' },
      t.span({ className: 'txt-hint' }, label),
      ' ',
      value,
      t.button(
        {
          type: 'button',
          className: 'odyle-chip-clear',
          title: 'Clear',
          ariaLabel: 'Clear ' + label.toLowerCase(),
          onclick: clear,
        },
        t.i({ className: 'ri-close-line', ariaHidden: true }),
      ),
    );
  const moment = at =>
    Number.isFinite(timestamp(at))
      ? new Date(timestamp(at)).toLocaleString([], {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
  const fact = (label, value) => [t.dt({ className: 'txt-hint' }, label), t.dd(null, value)];
  function detail(e) {
    const d = e.details || {};
    let body = null;
    if (e.kind === 'settings')
      body = t.div(
        { className: 'odyle-table odyle-changes' },
        t.table(
          null,
          t.thead(null, t.tr(null, t.th(null, 'Setting'), t.th(null, 'Before'), t.th(null, 'After'))),
          t.tbody(
            null,
            (d.changes || [])
              .flatMap(changeRows)
              .map(([label, before, after]) =>
                t.tr(
                  null,
                  t.td({ className: 'txt-bold' }, label),
                  t.td({ className: 'txt-hint' }, before),
                  t.td(null, after),
                ),
              ),
          ),
        ),
      );
    else if (e.kind === 'job')
      body = t.dl(
        { className: 'odyle-fields' },
        fact('Job', (jobInfo[d.job]?.label || d.job) + ' · ' + d.job),
        fact('Done', number(d.done)),
        fact('Failed', number(d.failed)),
        d.skipped ? fact('Skipped', skips[d.skipped] || d.skipped) : null,
        d.error ? fact('Error', d.error) : null,
      );
    else if (e.kind === 'update-apps')
      body = t.dl(
        { className: 'odyle-fields' },
        fact('Version sent', d.version || 'none: each app looked up the newest release'),
        d.apps === undefined ? null : fact('Windows apps told', number(d.apps)),
        fact('Connections told', number(d.told)),
      );
    else if (e.kind === 'vacuum')
      body = t.dl(
        { className: 'odyle-fields' },
        fact('Database', d.file || d.database),
        fact('Before', bytes(d.beforeBytes)),
        fact('After', bytes(d.afterBytes)),
        fact('Took', millis(d.ms)),
        d.error ? fact('Error', d.error) : null,
      );
    else if (e.kind === 'card-gift')
      body = t.dl(
        { className: 'odyle-fields' },
        fact('Card readings', number(d.readings) + (d.accounts === 1 ? '' : ' each')),
        fact(
          'To',
          d.everyone
            ? 'every account (' + number(d.accounts) + ')'
            : (d.users || []).map(u => u.displayName).join(', ') +
                (d.accounts > (d.users || []).length ? ' and ' + number(d.accounts - d.users.length) + ' more' : ''),
        ),
        fact('Message', d.message || 'none'),
      );
    return t.div(
      { className: 'odyle-packet-detail', onclick: ev => ev.stopPropagation() },
      body,
      t.div(
        { className: 'txt-hint txt-sm m-t-xs' },
        when(e.created) +
          ' · ' +
          (e.actorEmail || 'no superuser signed in') +
          (e.via === 'collections'
            ? ' · under Collections → ' + (e.kind === 'ai-knowledge' ? 'armory_ai_knowledge' : 'odyle_settings')
            : ' · on the Odyle pages'),
      ),
      t.div(
        { className: 'flex odyle-detail-actions m-t-xs' },
        e.actor
          ? t.button(
              {
                type: 'button',
                className: 'btn sm secondary',
                disabled: () => state.actor === e.actor,
                onclick: () => filter({ actor: e.actor }),
              },
              t.i({ className: 'ri-user-line', ariaHidden: true }),
              t.span({ className: 'txt' }, 'Only this superuser'),
            )
          : null,
        t.button(
          {
            type: 'button',
            className: 'btn sm transparent secondary',
            onclick: async () => {
              const { fresh, ...entry } = e;
              await app.utils.copyToClipboard(JSON.stringify(entry, null, 2));
              app.toasts.success('Entry copied as JSON.');
            },
          },
          t.i({ className: 'ri-file-copy-line', ariaHidden: true }),
          t.span({ className: 'txt' }, 'Copy JSON'),
        ),
      ),
    );
  }
  // A click opens what an entry changed, unless it selected text to copy.
  const expand = e => {
    if (!String(window.getSelection?.() || '')) state.open = state.open === e.id ? '' : e.id;
  };
  const entryRow = e =>
    t.div(
      {
        rid: e.id,
        className: () =>
          'odyle-packet odyle-audit-entry' + (e.fresh ? ' fresh' : '') + (state.open === e.id ? ' open' : ''),
        onclick: () => expand(e),
      },
      t.span({ className: 'txt-nowrap', title: when(e.created) }, moment(e.created)),
      t.button(
        {
          type: 'button',
          className: 'label sm odyle-kind ' + (auditClass[e.kind] || ''),
          title: 'Show only ' + (auditLabels[e.kind] || e.kind) + ' entries',
          onclick: ev => {
            ev.stopPropagation();
            filter({ kind: e.kind });
          },
        },
        auditLabels[e.kind] || e.kind,
      ),
      e.actor
        ? t.button(
            {
              type: 'button',
              className: 'odyle-link txt-bold txt-ellipsis',
              title: 'Show only what ' + (e.actorEmail || 'this superuser') + ' did',
              onclick: ev => {
                ev.stopPropagation();
                filter({ actor: e.actor });
              },
            },
            e.actorEmail || e.actor,
          )
        : t.span({ className: 'txt-hint' }, '—'),
      t.button(
        {
          type: 'button',
          className: 'odyle-packet-text',
          ariaExpanded: () => state.open === e.id,
          title: 'Show what it changed',
          onclick: ev => {
            ev.stopPropagation();
            expand(e);
          },
        },
        e.summary,
        e.via === 'collections' ? t.span({ className: 'txt-hint' }, ' · under Collections') : null,
      ),
      t.span({ className: 'odyle-packet-ms txt-hint txt-nowrap' }, () => ago(e.created, now())),
      () => (state.open === e.id ? detail(e) : null),
    );

  return layout(
    '#/odyle/audit',
    app.components.refreshButton({ onclick: load }),
    t.div(
      {
        className: 'odyle-audit',
        onmount: async () => {
          load();
          tick = setInterval(() => (state.now = Date.now()), 15000);
          try {
            const stop = await app.pb.collection('odyle_audit').subscribe('*', e => {
              if (e.action === 'create') arrive(e.record);
            });
            if (alive) {
              unsubscribe = stop;
              state.live = true;
            } else stop();
          } catch (error) {
            console.warn('Odyle audit log: new entries show after a refresh:', error);
          }
        },
        onunmount: () => {
          alive = false;
          clearInterval(tick);
          clearTimeout(typing);
          unsubscribe?.();
        },
      },
      () => (state.failed ? t.div({ className: 'alert danger m-b-sm' }, state.failed) : null),
      t.div(
        { className: 'flex m-b-sm odyle-feed-head' },
        t.div({ className: 'txt-lg' }, 'What superusers did'),
        () => (state.live ? t.span({ className: 'odyle-live' }, 'Live') : null),
        t.div(
          { className: 'odyle-filters' },
          auditKinds.map(k =>
            t.button(
              {
                type: 'button',
                className: () => 'btn sm ' + (state.kind === k.id ? 'secondary' : 'transparent'),
                onclick: () => filter({ kind: k.id }),
              },
              t.span({ className: 'txt' }, k.label),
            ),
          ),
        ),
      ),
      t.div(
        { className: 'flex m-b-sm odyle-feed-tools' },
        t.div(
          { className: 'odyle-search' },
          t.i({ className: 'ri-search-line txt-hint', ariaHidden: true }),
          t.input({
            type: 'search',
            id: 'odyle-audit-search',
            placeholder: 'Search: a setting, a dungeon, a job, an email…',
            ariaLabel: 'Search the audit log',
            value: () => state.search,
            oninput: e => {
              state.search = e.target.value;
              clearTimeout(typing);
              typing = setTimeout(() => filter({}), 300);
            },
          }),
        ),
        () => (state.actor ? chip('Superuser', actorName(), () => filter({ actor: '' })) : null),
        t.div({ className: 'm-r-auto' }),
        t.span(
          { className: 'txt-hint txt-sm txt-nowrap' },
          () =>
            number(state.entries.length) +
            (state.more ? '+' : '') +
            (state.entries.length === 1 ? ' entry' : ' entries') +
            (narrowed() ? ' match' + (state.entries.length === 1 && !state.more ? 'es' : '') : ''),
        ),
        t.button(
          {
            type: 'button',
            className: 'btn sm transparent secondary',
            disabled: () => !state.entries.length,
            title: 'The entries shown, as JSON',
            onclick: exportShown,
          },
          t.i({ className: 'ri-download-line', ariaHidden: true }),
          t.span({ className: 'txt' }, 'Export'),
        ),
      ),
      t.div({ className: 'odyle-feed odyle-audit-feed' }, () =>
        state.entries.length
          ? state.entries.map(entryRow)
          : t.div({ className: 'odyle-packet txt-hint' }, () =>
              state.loading
                ? 'Loading…'
                : narrowed()
                  ? 'No entry matches these filters.'
                  : 'Nothing recorded yet. Saving settings or server controls, running a job by hand, Update all apps now and vacuums show up here.',
            ),
      ),
      () =>
        state.more
          ? t.button(
              {
                type: 'button',
                className: () => 'btn sm secondary m-t-sm' + (state.loadingMore ? ' loading' : ''),
                disabled: () => state.loadingMore,
                onclick: older,
              },
              t.span({ className: 'txt' }, 'Show older entries'),
            )
          : null,
      t.p(
        { className: 'txt-hint txt-sm m-t-sm' },
        () =>
          'What superusers did to Odyle: the settings they saved, on these pages or under Collections → odyle_settings, with every value that changed and what it was before; the jobs they ran by hand; Update all apps now; database vacuums; who may use the armory AI; the entries of its knowledge base they added, changed or deleted; and the card readings they gave players. Entries are kept for ' +
          number(state.keptDays) +
          " days, and nobody can change or delete one, superusers included. Edits of other collections and PocketBase's own settings are not recorded here.",
      ),
    ),
  );
}
