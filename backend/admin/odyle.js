// Odyle pages of the PocketBase superuser dashboard, imported by main.js: this file holds what
// the pages share (the sidebar and layout, formatting, the settings forms and the server status
// poll) and loads the pages themselves, by group:
//   packets.js    Apps & packets: the Windows apps connected right now and the requests
//                 ("packets") the apps and the dashboard send, as they arrive
//   status.js     Server status, Usage, Storage & backups
//   jobs.js       Background jobs, Audit log: what the server and superusers did
//   game.js       Game rules, Dungeons, Classes & maps, Task list, Card reading
//   gifts.js      the gifts of card readings on the Card reading page
//   armory.js     Armory, Armory AI
//   knowledge.js  AI knowledge
//   server.js     Announcement & switches, Apps & adapters, Data retention
// `app`, `t`, `store` and `watch` are globals of the PocketBase UI (extension API of
// PocketBase 0.37+, still marked experimental). Everything players control is rendered
// as text nodes, never as HTML.
// main.js imports this file under the content hash of all of them (?v=, admin.go), and every
// file it loads goes under the same hash: never import one without it, or browsers keep the old
// one for 14 days. Pages import this file back the same way, which gives them this very module.
const version = new URL(import.meta.url).search;
const stylesheet = new URL('odyle.css', import.meta.url);
stylesheet.search = version;
document.head.appendChild(t.link({ rel: 'stylesheet', href: stylesheet.href }));

// The sidebar: a page under its group. wide pages (tables) use PocketBase's wide wrapper; the forms
// keep the narrow one.
const groups = [
  {
    name: 'Overview',
    pages: [
      { href: '#/odyle', icon: 'ri-pulse-line', label: 'Apps & packets', wide: true },
      { href: '#/odyle/status', icon: 'ri-bar-chart-box-line', label: 'Server status', wide: true },
      { href: '#/odyle/usage', icon: 'ri-line-chart-line', label: 'Usage', wide: true },
      { href: '#/odyle/storage', icon: 'ri-hard-drive-2-line', label: 'Storage & backups', wide: true },
      { href: '#/odyle/jobs', icon: 'ri-timer-line', label: 'Background jobs', wide: true },
      { href: '#/odyle/audit', icon: 'ri-file-list-3-line', label: 'Audit log', wide: true },
    ],
  },
  {
    name: 'Game',
    pages: [
      { href: '#/odyle/settings', icon: 'ri-equalizer-line', label: 'Game rules' },
      { href: '#/odyle/dungeons', icon: 'ri-door-open-line', label: 'Dungeons', wide: true },
      { href: '#/odyle/classes', icon: 'ri-map-2-line', label: 'Classes & maps' },
      { href: '#/odyle/tasks', icon: 'ri-list-check-2', label: 'Task list' },
      { href: '#/odyle/fortune', icon: 'ri-magic-line', label: 'Card reading' },
    ],
  },
  {
    name: 'Armory',
    pages: [
      { href: '#/odyle/armory', icon: 'ri-sword-line', label: 'Armory', wide: true },
      { href: '#/odyle/ai', icon: 'ri-robot-2-line', label: 'Armory AI' },
      { href: '#/odyle/knowledge', icon: 'ri-book-open-line', label: 'AI knowledge', wide: true },
    ],
  },
  {
    name: 'Server',
    pages: [
      { href: '#/odyle/controls', icon: 'ri-toggle-line', label: 'Announcement & switches' },
      { href: '#/odyle/adapters', icon: 'ri-plug-line', label: 'Apps & adapters' },
      { href: '#/odyle/retention', icon: 'ri-history-line', label: 'Data retention' },
    ],
  },
];
const pages = groups.flatMap(group => group.pages);
// A link to another Odyle page, under the name the sidebar gives it.
export const pageLink = href => t.a({ href }, pages.find(p => p.href === href).label);

export const timestamp = value => Date.parse(String(value || '').replace(' ', 'T'));
export const number = value => (typeof value === 'number' ? value.toLocaleString() : '?');
// PLAYNC's search regions (the armory's) by the Odyle region they belong to.
const searchRegions = { nae: 'NA', naw: 'NAW', eu: 'EU', la: 'SA', as: 'Asia' };
export const region = value =>
  searchRegions[value] ||
  String(value || '')
    .replace('GLOBAL_', '')
    .replace('ASIA', 'Asia');
export const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
export function ago(at, now) {
  const seconds = Math.max(0, Math.floor((now - timestamp(at)) / 1000));
  if (!Number.isFinite(seconds)) return '—';
  return seconds < 60
    ? seconds + 's ago'
    : seconds < 3600
      ? Math.floor(seconds / 60) + 'm ago'
      : seconds < 86400
        ? Math.floor(seconds / 3600) + 'h ago'
        : Math.floor(seconds / 86400) + 'd ago';
}
export const clock = at => (Number.isFinite(timestamp(at)) ? new Date(timestamp(at)).toLocaleTimeString() : '');
export const when = at => (Number.isFinite(timestamp(at)) ? new Date(timestamp(at)).toLocaleString() : '');
// Today's date, so the local time follows summer and winter time.
export const localHour = (hour, minute = 0) =>
  new Date(new Date().setUTCHours(hour, minute, 0, 0)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const copy = value => JSON.parse(JSON.stringify(value));
// Row keys: the backend writes Go maps with sorted keys and its own objects in the order
// it built them, so rows are compared by sorted keys and key order never counts as a change.
export const signature = value =>
  value && typeof value === 'object'
    ? '{' +
      Object.keys(value)
        .sort()
        .map(key => key + ':' + signature(value[key]))
        .join(',') +
      '}'
    : String(value);
export const integer = value => {
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? null : parsed;
};
export const lines = value =>
  value
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
export const millis = ms =>
  typeof ms !== 'number'
    ? '—'
    : ms < 1000
      ? number(ms) + ' ms'
      : (ms / 1000).toLocaleString([], { maximumFractionDigits: 1 }) + ' s';
export const minuteLabel = at =>
  Number.isFinite(timestamp(at))
    ? new Date(timestamp(at)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';
// What a Windows app's reader reports with its heartbeat (backend/odyle/health.go).
export const readerLabels = {
  waiting: 'no game connection',
  listening: 'listening, nothing to save yet',
  midstream: 'started after login',
  reading: 'reading Odyle',
  problem: 'capture problem',
  npcap: 'Npcap missing',
  'two-clients': 'two game clients',
  paused: 'paused by the server',
  stopped: 'stopped by hand',
};
// Windows app versions are numbers like 0.6.0.12; a development build ends in .0.
export function older(version, latest) {
  if (!version || !latest) return false;
  const a = version.split('.').map(Number),
    b = latest.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0);
  return false;
}
// Newest first; a version the app did not send ('') last.
export const byVersion = (a, b) => (!a ? 1 : !b ? -1 : older(a, b) ? 1 : older(b, a) ? -1 : 0);

export function layout(active, actions, ...content) {
  const page = pages.find(p => p.href === active);
  app.store.title = page.label;
  return t.div(
    { className: 'page odyle-page' },
    app.components.pageSidebar(
      { className: 'odyle-sidebar' },
      t.nav(
        { className: 'sidebar-content scrollable', ariaLabel: 'Odyle' },
        groups.map(group =>
          t.details(
            { className: 'nav-group', 'html-data-group': group.name, open: true },
            t.summary(
              { tabIndex: -1, onfocusout: () => false, onclick: () => false, onkeyup: () => false },
              group.name,
            ),
            group.pages.map(p =>
              t.a(
                {
                  href: p.href,
                  className: 'nav-item' + (p === page ? ' active' : ''),
                  ariaCurrent: p === page ? 'page' : null,
                  onmount: p === page ? reveal : undefined,
                },
                t.i({ className: p.icon, ariaHidden: true }),
                t.span({ className: 'txt' }, p.label),
              ),
            ),
          ),
        ),
      ),
    ),
    t.div(
      { className: 'page-content full-height' },
      t.header(
        { className: 'page-header' },
        t.nav(
          { className: 'breadcrumbs' },
          t.div({ className: 'breadcrumb-item' }, 'Odyle'),
          t.div({ className: 'breadcrumb-item' }, () => app.store.title),
        ),
        actions,
      ),
      t.div({ className: 'wrapper m-b-base' + (page.wide ? ' lg' : '') }, ...content),
      t.footer({ className: 'page-footer' }, app.components.credits()),
    ),
  );
}
// Every page draws the sidebar anew: in a window too short for all of it, it starts where the open
// page's item is in sight. Only the sidebar scrolls, not the page around it.
function reveal(item) {
  const list = item.closest('.sidebar-content');
  const below = item.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
  if (below > 0) list.scrollTop += below + list.clientHeight / 3;
}
export const stat = (label, value, hint) =>
  t.div(
    { className: 'odyle-stat' },
    t.span({ className: 'txt-hint txt-sm' }, label),
    t.strong(null, value),
    t.span({ className: 'txt-hint txt-sm' }, hint),
  );
export const toggle = (id, label, checked, onchange) =>
  t.div(
    { className: 'field odyle-toggle' },
    t.input({ id, type: 'checkbox', className: 'switch', checked, onchange: e => onchange(e.target.checked) }),
    t.label({ htmlFor: id }, label),
  );
export const field = (id, label, input, help, width = 4) =>
  t.div(
    { className: 'col-lg-' + width },
    t.div({ className: 'field' }, t.label({ htmlFor: id }, label), input),
    t.div({ className: 'field-help' }, help),
  );
export const section = (title, hint) =>
  t.div(
    { className: 'col-lg-12 odyle-section' },
    t.div({ className: 'txt-lg' }, title),
    hint ? t.p({ className: 'txt-hint' }, hint) : null,
  );

// The server's status comes in one answer (GET /api/odyle/admin/status, backend/odyle/monitor.go);
// each page that shows a part of it polls it while it is open, every 10 seconds. extra is what the
// page itself keeps in the store. now ticks every second, for the ages.
export function statusFeed(extra = {}) {
  const state = store({
    loading: true,
    failed: '',
    offset: 0,
    now: Date.now(),
    data: {
      serverNow: '',
      startedAt: '',
      build: {},
      runtime: {},
      database: {},
      counts: {},
      release: {},
      versions: [],
      traffic: { minutes: [], total: { count: 0, rejected: 0 }, routes: [], errors: [], private: 0 },
      activation: { now: {}, days: [] },
      backups: {},
      storage: {},
      proxy: { headers: [] },
    },
    ...extra,
  });
  const now = () => state.now + state.offset;
  let poll = 0,
    tick = 0;
  async function load() {
    try {
      const data = await app.pb.send('/api/odyle/admin/status', { requestKey: null });
      if (Array.isArray(data?.traffic?.minutes)) {
        state.offset = timestamp(data.serverNow) - Date.now();
        state.data = data;
        state.failed = '';
      }
    } catch (error) {
      if (!error.isAbort) state.failed = error.message || 'The server status could not be loaded.';
    }
    state.loading = false;
  }
  const polling = {
    onmount: () => {
      load();
      poll = setInterval(load, 10000);
      tick = setInterval(() => (state.now = Date.now()), 1000);
    },
    onunmount: () => {
      clearInterval(poll);
      clearInterval(tick);
    },
  };
  const failure = () => (state.failed ? t.div({ className: 'alert danger m-b-sm' }, state.failed) : null);
  return { state, now, load, polling, failure };
}

// Every settings page loads the shared settings and saves only its own fields (keys), so one
// page never overwrites what another changed. sync() refreshes text kept beside the form.
// view() draws the page's form: the last change, its fields and its buttons.
export function settingsForm(keys, sync = () => {}) {
  const state = store({
    loading: true,
    saving: false,
    form: null,
    initial: 'null',
    data: null,
    get changed() {
      return state.initial !== JSON.stringify(state.form);
    },
  });
  const accept = data => {
    state.data = data;
    state.form = copy(Object.fromEntries(keys.map(key => [key, data.settings[key]])));
    state.initial = JSON.stringify(state.form);
    sync(state.form);
  };
  async function load() {
    try {
      accept(await app.pb.send('/api/odyle/admin/settings', { requestKey: null }));
      state.loading = false;
    } catch (error) {
      if (!error.isAbort) app.checkApiError(error);
    }
  }
  async function save(message) {
    if (state.saving || !state.changed) return false;
    let saved = false;
    state.saving = true;
    try {
      accept(await app.pb.send('/api/odyle/admin/settings', { method: 'POST', body: state.form, requestKey: null }));
      app.toasts.success(message);
      saved = true;
    } catch (error) {
      app.checkApiError(error);
    }
    state.saving = false;
    return saved;
  }
  const cancel = () => {
    state.form = JSON.parse(state.initial);
    sync(state.form);
  };
  // The newest change of the settings in the audit log, on whichever page.
  const changed = () => {
    const last = state.data?.lastChange;
    return last
      ? t.div(
          { className: 'col-lg-12 txt-hint txt-sm odyle-last-change' },
          'Last change ',
          t.span({ title: when(last.created) }, ago(last.created, timestamp(state.data.serverNow))),
          ' by ',
          last.actorEmail || 'a superuser',
          last.via === 'collections' ? ' under Collections' : '',
          ': ',
          last.summary,
          ' · ',
          t.a({ href: '#/odyle/audit?kind=settings' }, 'Audit log'),
        )
      : null;
  };
  const buttons = (...left) =>
    t.div(
      { className: 'col-lg-12' },
      t.div({ className: 'flex' }, ...left, t.div({ className: 'm-r-auto' }), () =>
        state.changed
          ? [
              t.button(
                { rid: 'cancel', type: 'button', className: 'btn transparent secondary', onclick: cancel },
                t.span({ className: 'txt' }, 'Cancel'),
              ),
              t.button(
                {
                  rid: 'save',
                  className: () => 'btn expanded-lg ' + (state.saving ? 'loading' : ''),
                  disabled: () => state.saving,
                },
                t.span({ className: 'txt' }, 'Save changes'),
              ),
            ]
          : null,
      ),
    );
  const switchField = (key, label, help, width = 4) =>
    t.div(
      { className: 'col-lg-' + width },
      toggle(
        'odyle-' + key,
        label,
        () => state.form[key],
        checked => (state.form[key] = checked),
      ),
      t.div({ className: 'field-help' }, help),
    );
  // message says what was saved; left are more buttons beside Cancel and Save changes; after runs
  // once the form was saved.
  const view =
    (message, fields, { left = () => [], after = () => {} } = {}) =>
    () =>
      state.loading
        ? t.div({ className: 'block txt-center' }, t.span({ className: 'loader lg' }))
        : t.form(
            {
              className: 'grid',
              inert: () => state.saving,
              onsubmit: async e => {
                e.preventDefault();
                if (await save(message)) after();
              },
            },
            changed,
            ...fields(),
            t.div({ className: 'col-lg-12' }, t.hr()),
            buttons(...left()),
          );
  return { state, load, view, switchField };
}

// The pages, each loaded with its group's file. All files are fetched with the first page, so a
// dashboard left open over a deploy never mixes the pages of two versions; one that failed to
// load is tried again on the next visit.
const files = {};
function load(file) {
  files[file] ||= import('./' + file + '.js' + version);
  files[file].catch(() => {
    delete files[file];
  });
  return files[file];
}
const lazy = (file, name) => async route => (await load(file))[name](route);
export const monitorPage = lazy('packets', 'monitorPage');
export const statusPage = lazy('status', 'statusPage');
export const usagePage = lazy('status', 'usagePage');
export const storagePage = lazy('status', 'storagePage');
export const jobsPage = lazy('jobs', 'jobsPage');
export const auditPage = lazy('jobs', 'auditPage');
export const rulesPage = lazy('game', 'rulesPage');
export const dungeonsPage = lazy('game', 'dungeonsPage');
export const classesPage = lazy('game', 'classesPage');
export const tasksPage = lazy('game', 'tasksPage');
export const fortunePage = lazy('game', 'fortunePage');
export const armoryPage = lazy('armory', 'armoryPage');
export const aiPage = lazy('armory', 'aiPage');
export const knowledgePage = lazy('knowledge', 'knowledgePage');
export const controlsPage = lazy('server', 'controlsPage');
export const adaptersPage = lazy('server', 'adaptersPage');
export const retentionPage = lazy('server', 'retentionPage');
for (const file of ['packets', 'status', 'jobs', 'game', 'gifts', 'armory', 'knowledge', 'server']) load(file);
