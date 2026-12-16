// Apps & packets (#/odyle): the Windows apps connected right now and the requests ("packets") the
// apps and the dashboard send, as they arrive.
const { timestamp, number, region, ago, clock, when, signature, readerLabels, older, layout, stat, toggle } =
  await import('./odyle.js' + new URL(import.meta.url).search);

// The companion sends a heartbeat every 20 seconds. As on the dashboard (src/model.js),
// 45 seconds without contact is late and 90 seconds is offline.
function contact(at, now) {
  const age = now - timestamp(at);
  return !(age < 90000) ? 'offline' : age >= 45000 ? 'late' : 'online';
}
const contactLabels = { online: 'Online', late: 'Late', offline: 'Offline' };
function reading(c, now) {
  if (!c) return { state: 'waiting', label: 'Waiting for the game' };
  if (!c.confirmed) return { state: 'waiting', label: 'Named, no reading yet' };
  return c.valid && now - timestamp(c.lastSeenAt) < 45000
    ? { state: 'live', label: 'Live reading' }
    : { state: 'stale', label: 'Stale' };
}
const place = p =>
  [p.characterName, p.server ? p.server + (p.region ? ' (' + region(p.region) + ')' : '') : '']
    .filter(Boolean)
    .join(' · ');
const room = p => p.roomName || (p.roomId ? 'room ' + p.roomId : 'a room');
const named = (text, name) => (name ? text + ': ' + name : text);
function describe(p) {
  switch (p.kind) {
    case 'report':
      return (
        (place(p) || 'Character') +
        ' → ' +
        number(p.value) +
        ' Odyle · #' +
        (p.sequence ?? '?') +
        ' · ' +
        (p.parserVersion || 'no adapter')
      );
    case 'heartbeat':
      return p.characterId ? (p.characterName || p.characterId) + ' still in game' : 'App alive, no character in game';
    case 'session':
      return (
        (p.previousSessionId ? 'Reader session renewed, replaces ' + p.previousSessionId : 'New reader session') +
        (p.appVersion ? ' · app ' + p.appVersion : '')
      );
    case 'invalidate':
      return (p.characterName || p.characterId || 'Character') + ' marked stale';
    case 'character':
      return (place(p) || 'Character') + ' saved';
    case 'pair':
      return named('PC paired', p.name);
    case 'desktop-sign-in':
      return named('Paired PC signed in', p.name);
    case 'unpair':
      return 'PC disconnected its pairing';
    case 'create':
      return named('Room created', p.name);
    case 'join':
      return 'Joined a room with an invite';
    case 'rename':
      return named('Room renamed', p.name);
    case 'leave':
      return 'Left ' + room(p);
    case 'close':
      return 'Closed ' + room(p);
    case 'invite-create':
      return 'New ' + (p.role === 'viewer' ? 'viewer' : 'player') + ' invite link for ' + room(p);
    case 'invite-revoke':
      return 'Revoked an invite link of ' + room(p);
    case 'invite-preview':
      return 'Invite link opened';
    case 'revoke':
      return 'Removed a member from ' + room(p);
    case 'role':
      return 'Made a member ' + (p.role === 'viewer' ? 'viewer' : 'player') + ' in ' + room(p);
    case 'transfer':
      return 'Handed ' + room(p) + ' to another member';
    case 'sharing':
      return (p.characterName || 'All characters') + (p.enabled ? ' shared with ' : ' unshared from ') + room(p);
    case 'wishlist':
      return (
        (p.everyone ? 'Cleared ' : p.wanted ? 'Wished for ' : 'Unwished ') +
        (p.dungeon || 'a dungeon') +
        ' in ' +
        room(p)
      );
    case 'plan':
      return (
        (!p.runId
          ? named('Run planned', p.dungeon)
          : p.remove
            ? 'Run removed'
            : typeof p.going === 'boolean'
              ? p.going
                ? 'Going to a run'
                : 'Not going to a run'
              : 'Run changed') +
        ' in ' +
        room(p)
      );
    case 'discord-webhook':
      return 'Discord reminders set for ' + room(p);
    case 'task':
      return !p.taskId
        ? 'Task added'
        : p.remove
          ? 'Task removed'
          : typeof p.done === 'boolean'
            ? p.done
              ? 'Task ticked'
              : 'Task unticked'
            : p.move
              ? 'Task moved ' + p.move
              : 'Task renamed';
    case 'profile':
      return named('Display name changed', p.displayName);
    case 'desktop-code':
      return 'Connection link for a new PC';
    case 'forget-device':
      return 'Paired PC removed';
    case 'sign-out-everywhere':
      return 'Signed out everywhere';
    case 'delete-account':
      return 'Account deleted';
    case 'delete-character':
      return (p.characterName || 'Character') + ' deleted';
    default:
      return p.kind;
  }
}
const kindClass = {
  report: 'success',
  session: 'info',
  character: 'info',
  pair: 'info',
  create: 'info',
  invalidate: 'warning',
  unpair: 'warning',
  close: 'warning',
  'forget-device': 'warning',
  'sign-out-everywhere': 'warning',
  'delete-account': 'warning',
  'delete-character': 'warning',
};
// The server names each packet's source: the Windows app ('app') or the dashboard ('web').
const filters = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'app', label: 'Windows app', test: p => p.source === 'app' },
  { id: 'web', label: 'Dashboard', test: p => p.source === 'web' },
  { id: 'rejected', label: 'Rejected', test: p => !p.ok },
];
// A packet's fields in a fixed order, whatever order the backend added them in: its own
// first, then the request's safe fields by name.
const first = ['id', 'at', 'kind', 'source', 'ok', 'ms', 'error', 'account', 'user'];
const fields = p =>
  first
    .filter(key => key in p)
    .concat(
      Object.keys(p)
        .filter(key => !first.includes(key) && key !== 'fresh')
        .sort(),
    )
    .map(key => [key, p[key]]);
const plain = p => Object.fromEntries(fields(p));

// Links from the Server status page open this page filtered: #/odyle?kind=report&filter=rejected
// (and account=<user id>).
export function monitorPage(route) {
  const query = name => route?.query?.[name]?.[0] || '';
  // feed is always current; frozen holds what is shown while the list is paused. open is
  // the packet whose fields are shown.
  // updated is the server's answer to the last Update all apps now, updateFailed why it failed.
  const state = store({
    loading: true,
    failed: '',
    apps: [],
    latestVersion: '',
    feed: [],
    frozen: null,
    heartbeats: true,
    offset: 0,
    now: Date.now(),
    open: 0,
    filter: filters.some(f => f.id === query('filter')) ? query('filter') : 'all',
    kind: query('kind'),
    account: query('account'),
    search: '',
    updating: false,
    updated: null,
    updateFailed: '',
  });
  const now = () => state.now + state.offset;
  let alive = true,
    poll = 0,
    tick = 0,
    unsubscribe = null;
  async function load() {
    try {
      const data = await app.pb.send('/api/odyle/admin/monitor', { requestKey: null });
      // A signed-out dashboard can hand back an error body; only a full answer replaces the lists.
      if (Array.isArray(data?.apps) && Array.isArray(data.packets)) {
        state.offset = timestamp(data.serverNow) - Date.now();
        state.apps = data.apps;
        state.latestVersion = data.latestVersion || '';
        // The server keeps the newest 200; its list replaces whatever realtime added since.
        state.feed = data.packets.slice().reverse();
        state.failed = '';
      }
    } catch (error) {
      if (!error.isAbort) state.failed = error.message || 'The monitor could not be loaded.';
    }
    state.loading = false;
  }
  function arrive(packet) {
    if (!packet || state.feed.some(p => p.id === packet.id)) return;
    state.feed = [{ ...packet, fresh: true }, ...state.feed].slice(0, 200);
  }
  const chosen = () => filters.find(f => f.id === state.filter) || filters[0];
  // The search matches the shown text and every field's value, ids and adapter names included.
  const words = () => state.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = p =>
    [describe(p), ...Object.values(p).filter(v => typeof v === 'string' || typeof v === 'number')]
      .join(' ')
      .toLowerCase();
  const matches = p =>
    (state.heartbeats || p.kind !== 'heartbeat' || !p.ok || state.kind === 'heartbeat') &&
    chosen().test(p) &&
    (!state.kind || p.kind === state.kind) &&
    (!state.account || p.user === state.account) &&
    words().every(word => text(p).includes(word));
  const shown = () => (state.frozen || state.feed).filter(matches);
  const narrowed = () => state.kind || state.account || words().length || state.filter !== 'all' || !state.heartbeats;
  const waiting = () => (state.frozen ? state.feed.filter(p => p.id > (state.frozen[0]?.id || 0)).length : 0);
  const recent = () => state.feed.filter(p => now() - timestamp(p.at) < 60000);
  const outdated = () =>
    state.apps.filter(a => contact(a.lastContactAt, now()) !== 'offline' && older(a.appVersion, state.latestVersion));
  const accountName = () =>
    state.feed.find(p => p.user === state.account)?.account ||
    state.apps.find(a => a.user === state.account)?.account ||
    state.account;
  const feed = () => document.querySelector('.odyle-feed-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const onlyAccount = user => {
    state.account = user;
    feed();
  };
  // The shown packets, oldest first like the API, with the filters that chose them.
  function exportShown() {
    const packets = shown().slice().reverse().map(plain);
    app.utils.downloadJSON(
      {
        exportedAt: new Date().toISOString(),
        server: location.origin,
        filters: {
          source: state.filter,
          kind: state.kind,
          account: state.account,
          search: state.search.trim(),
          heartbeats: state.heartbeats,
        },
        packets,
      },
      'odyle-packets-' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-'),
    );
  }
  // Update all apps now (backend/odyle/releases.go): every connected Windows app older than the
  // newest release the server knows downloads it, installs it and restarts; the others do
  // nothing. The server counts the Windows apps it told (one per paired PC) and, apart, every
  // realtime connection, dashboards in browsers included.
  const updateHint = () =>
    (state.latestVersion
      ? 'Every connected Windows app older than ' + state.latestVersion + ' downloads it and restarts.'
      : 'Every connected Windows app looks up the newest release and, if it is newer, downloads it and restarts.') +
    ' The reader hands the live character over.';
  const connections = n => number(n) + (n === 1 ? ' connection' : ' connections');
  const windowsApps = n => number(n) + (n === 1 ? ' Windows app' : ' Windows apps');
  function updateApps() {
    app.modals.confirm(
      'Update all Windows apps now? ' +
        updateHint() +
        ' Apps not running now install new releases at their next start anyway.',
      async () => {
        state.updating = true;
        state.updateFailed = '';
        try {
          state.updated = await app.pb.send('/api/odyle/admin/update-apps', { method: 'POST', requestKey: null });
        } catch (error) {
          state.updated = null;
          if (!error.isAbort) state.updateFailed = error.message || 'The apps could not be asked to update.';
        }
        state.updating = false;
      },
      null,
      { yesButton: 'Update all apps' },
    );
  }
  const updated = () =>
    'Sent to ' +
    windowsApps(state.updated.apps) +
    ' (' +
    connections(state.updated.told) +
    ' in all, web dashboards included) · ' +
    (state.updated.version
      ? 'apps older than ' + state.updated.version + ' update now'
      : 'apps look up the newest release and update if it is newer');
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

  const version = a =>
    !a.appVersion
      ? t.span({ className: 'txt-hint', title: 'Older Windows apps do not send their version' }, '—')
      : [
          t.div({ className: 'txt-code' }, a.appVersion),
          older(a.appVersion, state.latestVersion)
            ? t.span(
                { className: 'label sm warning', title: 'Newest release: ' + state.latestVersion },
                'update available',
              )
            : state.latestVersion
              ? t.span({ className: 'txt-hint txt-sm' }, 'newest')
              : null,
        ];
  // Rows are keyed by session and content: an unchanged row is kept as it is, a changed one
  // is redrawn in its place. Only the status and ages tick every second.
  const readerLine = a =>
    a.reader
      ? t.div(
          { className: 'txt-hint txt-sm', title: 'since ' + when(a.reader.since) },
          (readerLabels[a.reader.status] || a.reader.status) + (a.reader.game ? ' · ' + a.reader.game : ''),
        )
      : null;
  const appRow = a =>
    t.tr(
      { rid: signature(a) + '@' + state.latestVersion },
      t.td(
        null,
        t.span(
          { className: () => 'odyle-status ' + contact(a.lastContactAt, now()) },
          () => contactLabels[contact(a.lastContactAt, now())],
        ),
      ),
      t.td(
        null,
        t.button(
          {
            type: 'button',
            className: 'odyle-link txt-bold',
            title: "Show only this account's packets",
            onclick: () => onlyAccount(a.user),
          },
          a.account || '—',
        ),
        a.device ? t.div({ className: 'txt-sm' }, a.device) : null,
        t.div({ className: 'txt-hint txt-sm txt-code' }, a.sessionId),
      ),
      t.td({ className: 'txt-nowrap' }, version(a), readerLine(a)),
      // A character belongs to the session that read it last, so older sessions lose it.
      t.td(
        null,
        a.character
          ? [
              t.div(null, place(a.character)),
              t.span(
                { className: () => 'odyle-reading ' + reading(a.character, now()).state },
                () => reading(a.character, now()).label,
              ),
            ]
          : () =>
              contact(a.lastContactAt, now()) === 'offline'
                ? t.span({ className: 'txt-hint' }, '—')
                : t.span({ className: 'odyle-reading waiting' }, 'Waiting for the game'),
      ),
      t.td(
        { className: 'txt-right' },
        a.character?.confirmed
          ? [
              t.div({ className: 'txt-bold' }, number(a.character.value)),
              t.div({ className: 'txt-hint txt-sm' }, () => 'changed ' + ago(a.character.lastReadingAt, now())),
            ]
          : '—',
      ),
      t.td(
        { className: 'txt-nowrap odyle-age' },
        t.div(null, () => ago(a.lastContactAt, now())),
        t.div(
          { className: 'txt-hint txt-sm', title: when(a.connectedAt) },
          () => 'connected ' + ago(a.connectedAt, now()),
        ),
      ),
      t.td({ className: 'txt-right' }, number(a.readings)),
    );
  // Every field of one packet, with shortcuts to the packets like it.
  const value = (key, v) => (key === 'at' ? when(v) + ' · ' + v : key === 'ms' ? v + ' ms' : String(v));
  const detail = p =>
    t.div(
      { className: 'odyle-packet-detail', onclick: e => e.stopPropagation() },
      t.dl(
        { className: 'odyle-fields' },
        fields(p).flatMap(([key, v]) => [
          t.dt({ className: 'txt-hint' }, key),
          t.dd({ className: key === 'error' ? 'txt-danger' : '' }, value(key, v)),
        ]),
      ),
      t.div(
        { className: 'flex odyle-detail-actions' },
        p.user
          ? t.button(
              {
                type: 'button',
                className: 'btn sm secondary',
                disabled: () => state.account === p.user,
                onclick: () => (state.account = p.user),
              },
              t.i({ className: 'ri-user-line', ariaHidden: true }),
              t.span({ className: 'txt' }, 'Only this account'),
            )
          : null,
        t.button(
          {
            type: 'button',
            className: 'btn sm secondary',
            disabled: () => state.kind === p.kind,
            onclick: () => (state.kind = p.kind),
          },
          t.i({ className: 'ri-filter-line', ariaHidden: true }),
          t.span({ className: 'txt' }, 'Only ' + p.kind),
        ),
        t.button(
          {
            type: 'button',
            className: 'btn sm transparent secondary',
            onclick: async () => {
              await app.utils.copyToClipboard(JSON.stringify(plain(p), null, 2));
              app.toasts.success('Packet ' + p.id + ' copied as JSON.');
            },
          },
          t.i({ className: 'ri-file-copy-line', ariaHidden: true }),
          t.span({ className: 'txt' }, 'Copy JSON'),
        ),
      ),
    );
  // Packets never change, so rows are keyed and kept: only new ones are drawn (and flash).
  // A click opens the packet's fields, unless it selected text to copy.
  const expand = p => {
    if (!String(window.getSelection?.() || '')) state.open = state.open === p.id ? 0 : p.id;
  };
  const packetRow = p =>
    t.div(
      {
        rid: p.id + '@' + p.at,
        className: () =>
          'odyle-packet' + (p.ok ? '' : ' rejected') + (p.fresh ? ' fresh' : '') + (state.open === p.id ? ' open' : ''),
        onclick: () => expand(p),
      },
      t.span({ className: 'txt-hint', title: when(p.at) }, clock(p.at)),
      t.button(
        {
          type: 'button',
          className: 'label sm odyle-kind ' + (p.ok ? kindClass[p.kind] || '' : 'danger'),
          title: 'Show only ' + p.kind + ' packets',
          onclick: e => {
            e.stopPropagation();
            state.kind = p.kind;
          },
        },
        p.ok ? p.kind : p.kind + ' rejected',
      ),
      p.user
        ? t.button(
            {
              type: 'button',
              className: 'odyle-link txt-bold txt-ellipsis',
              title: 'Show only ' + (p.account || 'this account') + "'s packets",
              onclick: e => {
                e.stopPropagation();
                state.account = p.user;
              },
            },
            p.account || '—',
          )
        : t.span({ className: 'txt-hint' }, '—'),
      t.button(
        {
          type: 'button',
          className: 'odyle-packet-text',
          ariaExpanded: () => state.open === p.id,
          title: 'Show every field',
          onclick: e => {
            e.stopPropagation();
            expand(p);
          },
        },
        describe(p),
        p.ok ? null : t.span({ className: 'txt-danger' }, ' — ' + p.error),
      ),
      t.span({ className: 'odyle-packet-ms txt-hint txt-nowrap' }, number(p.ms) + ' ms'),
      () => (state.open === p.id ? detail(p) : null),
    );
  const heads = ['Status', 'Account', 'App', 'Game', 'Odyle', 'Last contact', 'Readings'];

  return layout(
    '#/odyle',
    app.components.refreshButton({ onclick: load }),
    t.div(
      {
        className: 'odyle-monitor',
        onmount: async () => {
          load();
          poll = setInterval(load, 5000);
          tick = setInterval(() => (state.now = Date.now()), 1000);
          try {
            const stop = await app.pb.realtime.subscribe('odyle.admin.packets', e => arrive(e.packet));
            if (alive) unsubscribe = stop;
            else stop();
          } catch (error) {
            console.warn('Odyle live packets unavailable, the list refreshes every 5 seconds:', error);
          }
        },
        onunmount: () => {
          alive = false;
          clearInterval(poll);
          clearInterval(tick);
          unsubscribe?.();
        },
      },
      () => (state.failed ? t.div({ className: 'alert danger m-b-sm' }, state.failed) : null),
      t.div(
        { className: 'odyle-stats m-b-base' },
        stat(
          'Apps online',
          () => number(state.apps.filter(a => contact(a.lastContactAt, now()) === 'online').length),
          () =>
            number(state.apps.length) + (state.apps.length === 1 ? ' reader session open' : ' reader sessions open'),
        ),
        stat(
          'Reading the game',
          () =>
            number(
              state.apps.filter(
                a => contact(a.lastContactAt, now()) === 'online' && reading(a.character, now()).state === 'live',
              ).length,
            ),
          'live Odyle readings',
        ),
        stat(
          'Newest Windows app',
          () => state.latestVersion || '—',
          () =>
            outdated().length
              ? number(outdated().length) +
                (outdated().length === 1 ? ' connected app is older' : ' connected apps are older')
              : 'no connected app is older',
        ),
        stat(
          'Packets last minute',
          () => number(recent().length),
          () => number(recent().filter(p => p.kind === 'report' && p.ok).length) + ' readings saved',
        ),
        stat(
          'Rejected',
          () => number(state.feed.filter(p => !p.ok).length),
          () => 'of the last ' + number(state.feed.length) + ' packets',
        ),
      ),
      t.div(
        { className: 'flex m-b-sm odyle-apps-head' },
        t.div({ className: 'txt-lg' }, 'Connected apps'),
        t.span({ className: 'txt-hint txt-sm' }, 'one row per running Windows app (reader session), by account'),
        t.div({ className: 'm-r-auto' }),
        t.button(
          {
            type: 'button',
            className: () => 'btn sm secondary' + (state.updating ? ' loading' : ''),
            disabled: () => state.updating,
            title: 'Ask every connected Windows app to update to the newest release and restart',
            onclick: updateApps,
          },
          t.i({ className: 'ri-download-cloud-2-line', ariaHidden: true }),
          t.span({ className: 'txt' }, 'Update all apps now'),
        ),
      ),
      t.div(
        { className: 'flex m-b-sm odyle-update' },
        t.span({ className: 'txt-hint txt-sm' }, () => updateHint()),
        () =>
          state.updateFailed
            ? t.span({ className: 'txt-sm txt-danger odyle-update-result' }, state.updateFailed)
            : state.updated
              ? t.span({ className: 'txt-sm txt-bold odyle-update-result' }, updated())
              : null,
      ),
      t.div(
        { className: 'odyle-table m-b-base' },
        t.table(
          null,
          t.thead(
            null,
            t.tr(null, ...heads.map(h => t.th({ className: h === 'Odyle' || h === 'Readings' ? 'txt-right' : '' }, h))),
          ),
          t.tbody(null, () =>
            state.apps.length
              ? state.apps.map(appRow)
              : t.tr(
                  null,
                  t.td({ colSpan: heads.length, className: 'txt-hint txt-center' }, () =>
                    state.loading ? 'Loading…' : 'No Windows app is connected.',
                  ),
                ),
          ),
        ),
      ),
      t.div(
        { className: 'flex m-b-sm odyle-feed-head' },
        t.div({ className: 'txt-lg' }, 'Packet flow'),
        t.span({ className: () => 'odyle-live ' + (state.frozen ? 'paused' : '') }, () =>
          state.frozen ? 'Paused' : 'Live',
        ),
        t.div(
          { className: 'odyle-filters' },
          filters.map(f =>
            t.button(
              {
                type: 'button',
                className: () => 'btn sm ' + (state.filter === f.id ? 'secondary' : 'transparent'),
                onclick: () => (state.filter = f.id),
              },
              t.span({ className: 'txt' }, f.label),
            ),
          ),
        ),
        t.div({ className: 'm-r-auto' }),
        toggle(
          'odyle-heartbeats',
          'Heartbeats',
          () => state.heartbeats,
          checked => (state.heartbeats = checked),
        ),
        t.button(
          {
            type: 'button',
            className: 'btn sm secondary',
            onclick: () => (state.frozen = state.frozen ? null : state.feed.slice()),
          },
          t.i({ className: () => (state.frozen ? 'ri-play-line' : 'ri-pause-line'), ariaHidden: true }),
          t.span({ className: 'txt' }, () =>
            state.frozen ? 'Resume' + (waiting() ? ' (' + number(waiting()) + ' new)' : '') : 'Pause',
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
            id: 'odyle-search',
            placeholder: 'Search packets: account, character, room, error, id…',
            ariaLabel: 'Search packets',
            value: () => state.search,
            oninput: e => (state.search = e.target.value),
          }),
        ),
        () => (state.kind ? chip('Kind', state.kind, () => (state.kind = '')) : null),
        () => (state.account ? chip('Account', accountName(), () => (state.account = '')) : null),
        t.div({ className: 'm-r-auto' }),
        t.span({ className: 'txt-hint txt-sm txt-nowrap' }, () =>
          narrowed()
            ? number(shown().length) + ' of ' + number((state.frozen || state.feed).length) + ' packets'
            : number(shown().length) + ' packets',
        ),
        t.button(
          {
            type: 'button',
            className: 'btn sm transparent secondary',
            disabled: () => !shown().length,
            title: 'The packets shown, as JSON',
            onclick: exportShown,
          },
          t.i({ className: 'ri-download-line', ariaHidden: true }),
          t.span({ className: 'txt' }, 'Export'),
        ),
      ),
      t.div({ className: 'odyle-feed' }, () =>
        shown().length
          ? shown().map(packetRow)
          : t.div({ className: 'odyle-packet txt-hint' }, () =>
              state.loading
                ? 'Loading…'
                : state.feed.length
                  ? 'No packets match these filters.'
                  : 'No packets since the server started.',
            ),
      ),
      t.p(
        { className: 'txt-hint txt-sm m-t-sm' },
        "Packets are Odyle's own requests: from the Windows app reader sessions, Odyle readings, heartbeats every 20 seconds, stale marks, character saves and pairings; from the dashboard every room, sharing, wishlist, run, task and account change. Click a packet for all its fields, its kind or account to show only those. Only safe fields are kept (never tokens, codes, keys, webhooks, notes or task titles). The newest 200 are kept in server memory only and a restart clears them; game traffic itself never reaches the server.",
      ),
    ),
  );
}
