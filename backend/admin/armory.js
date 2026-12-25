// Armory (#/odyle/armory): what the armory and its scout do at PLAYNC, with the controls that pause
// it and set its lanes; and Armory AI (#/odyle/ai): its switch, key, model, limits and accounts.
const {
  pageLink,
  timestamp,
  number,
  region,
  ago,
  when,
  signature,
  integer,
  layout,
  stat,
  field,
  section,
  statusFeed,
  settingsForm,
} = await import('./odyle.js' + new URL(import.meta.url).search);

export function armoryPage() {
  const { state, now, load, polling, failure } = statusFeed({ refreshing: false });
  const controls = settingsForm(['armoryPaused', 'armoryLanes', 'scoutLanes']);
  const armory = () =>
    state.data.armory || {
      profiles: 0,
      hidden: 0,
      waiting: 0,
      fetching: false,
      done: 0,
      failed: 0,
      lastAt: '',
      lastError: '',
      lastErrorAt: '',
      blockedUntil: '',
      paused: false,
      images: 0,
      imageBytes: 0,
    };
  // The armory's queue: the lookups running (with how far they got) and waiting, readers' and the scout's.
  const lanes = () => armory().lanes || { readers: 1, scouts: 0 };
  const queue = () => armory().queue || [];
  const queueRow = q =>
    t.tr(
      { rid: q.state + q.serverId + '/' + q.characterId },
      t.td(
        null,
        q.state === 'fetching'
          ? t.span({ className: 'label sm success' }, 'running' + (q.progress ? ' · ' + q.progress.percent + '%' : ''))
          : t.span({ className: 'label sm' }, 'waiting #' + number(q.position)),
      ),
      t.td(null, q.name || t.span({ className: 'txt-hint txt-code' }, q.characterId)),
      t.td(null, (q.server || q.serverId) + ' · ' + q.region),
      t.td(null, q.scout ? 'Armory scout' : 'a reader'),
      t.td({ className: 'txt-nowrap' }, () => ago(q.since, now())),
    );
  // What the Armory scout still reads of PLAYNC: the top players' gear, the strongest first, and
  // the characters its searches found, for their combat power (the first 20 of each).
  const scout = () =>
    armory().scout || {
      builds: 0,
      neverBuilt: 0,
      buildQueue: [],
      checks: 0,
      checkQueue: [],
      own: 0,
      names: 0,
      nameQueue: [],
      level: 0,
      buildEvery: 0,
      lastBuildAt: '',
    };
  const span = seconds =>
    seconds < 5400
      ? Math.max(1, Math.round(seconds / 60)) + ' minutes'
      : seconds < 172800
        ? Math.round(seconds / 3600) + ' hours'
        : Math.round(seconds / 86400) + ' days';
  // PLAYNC's ids begin alike for every character of a server: an id is told apart by its end.
  const pendingName = c =>
    c.name ||
    t.span(
      { className: 'txt-hint odyle-id', title: c.characterId },
      c.characterId.length > 12 ? '…' + c.characterId.slice(-12) : c.characterId,
    );
  const pendingServer = c => (c.server || c.serverId) + ' · ' + region(c.region);
  const buildRow = (c, i) =>
    t.tr(
      { rid: i + '@' + signature(c) },
      t.td({ className: 'txt-right txt-hint' }, number(i + 1)),
      t.td(null, pendingName(c)),
      t.td(null, c.class),
      t.td({ className: 'txt-nowrap' }, pendingServer(c)),
      t.td({ className: 'txt-right' }, number(c.combatPower)),
      t.td(
        { className: 'txt-nowrap' },
        c.builtAt ? () => 'read ' + ago(c.builtAt, now()) : t.span({ className: 'label sm' }, 'never read'),
      ),
    );
  const checkRow = (c, i) =>
    t.tr(
      { rid: i + '@' + signature(c) },
      t.td({ className: 'txt-right txt-hint' }, number(i + 1)),
      t.td({ className: 'txt-nowrap' }, pendingName(c)),
      t.td({ className: 'txt-nowrap' }, pendingServer(c)),
      t.td(
        { className: 'txt-nowrap' },
        c.combatPower ? number(c.combatPower) + ' · 30+ days old' : t.span({ className: 'txt-hint' }, 'not yet'),
      ),
    );
  const nameRow = (n, i) =>
    t.tr(
      { rid: i + '@' + signature(n) },
      t.td({ className: 'txt-right txt-hint' }, number(i + 1)),
      t.td({ className: 'txt-nowrap' }, n.name),
      t.td({ className: 'txt-nowrap' }, n.server + ' · ' + region(n.region)),
    );
  const buildPace = () =>
    armory().paused
      ? 'paused with the armory'
      : !scout().buildEvery
        ? 'no scout lanes set above, so none is read'
        : (lanes().scouts > 1
            ? number(lanes().scouts) + ' at once, each lane one every 3 minutes'
            : 'one every 3 minutes') +
          ' while no reader waits' +
          (scout().builds ? ', all in about ' + span(scout().builds * scout().buildEvery) : '');
  // The top players re-read for their age, and the refresh of every character the armory knows
  // (backend/odyle/rankrefresh.go): started by hand here, or by the server when the level cap rose
  // or most top players' combat power changed a lot.
  const recheck = () => armory().recheck || { rechecks: 0, recheckDays: 3, refresh: null };
  const refresh = () => recheck().refresh;
  const refreshing = () => Boolean(refresh() && !refresh().done);
  const refreshCause = r =>
    r.by === 'level'
      ? 'started by the server: the level cap rose to ' + number(r.level)
      : r.by === 'power'
        ? 'started by the server: ' +
          number(r.share) +
          '% of the top players re-read changed combat power by 5% or more'
        : 'started by hand';
  const refreshText = () => {
    const r = refresh();
    if (!r)
      return 'No refresh yet. After a game patch, Refresh every character has the scout read every character it knows again, the top players first. The server starts one itself when the level cap rises or most top players’ combat power changes by 5% or more, at most once a week.';
    const started = 'Refresh of every character ' + refreshCause(r) + ' ' + when(r.at);
    return r.done
      ? started + ' · done: every character read again'
      : started +
          ' · still to read: ' +
          number(r.top) +
          ' top players, ' +
          number(r.rows) +
          ' characters in all, the gear of ' +
          number(r.gear) +
          ' top players';
  };
  function refreshAll(stop) {
    app.modals.confirm(
      stop
        ? 'Stop the refresh? The characters not read again yet wait for their usual turn.'
        : 'Refresh every character the armory knows? The scout reads the combat power of every one again, the top players of every class first (within a day, some 7,000 characters a day) and nothing else until it is done, and the top players’ gear as its lanes allow.',
      async () => {
        state.refreshing = true;
        try {
          await app.pb.send('/api/odyle/admin/armory-refresh', { method: stop ? 'DELETE' : 'POST', requestKey: null });
          await load();
        } catch (error) {
          app.checkApiError(error);
        }
        state.refreshing = false;
      },
      null,
      { yesButton: stop ? 'Stop the refresh' : 'Refresh every character' },
    );
  }
  const lanesField = (key, id, label, min, max, help) =>
    field(
      id,
      label,
      t.input({
        id,
        type: 'number',
        min,
        max,
        step: 1,
        required: true,
        value: () => controls.state.form[key] ?? '',
        oninput: e => (controls.state.form[key] = integer(e.target.value)),
      }),
      help,
    );
  controls.load();
  return layout(
    '#/odyle/armory',
    app.components.refreshButton({ onclick: load }),
    t.div(
      polling,
      failure,
      () =>
        armory().blockedUntil
          ? t.div(
              { className: 'alert warning m-b-sm' },
              'PLAYNC refused the armory lookups; the queue waits until ' +
                new Date(armory().blockedUntil).toLocaleTimeString() +
                '. Pausing the armory below and resuming it ends the wait; if it keeps happening, leave it paused for a while.',
            )
          : null,
      () =>
        armory().blockedUntil
          ? null
          : (state.data.readers?.serverProblems || [])
              .filter(p => p.key === 'armory')
              .map(p => t.div({ className: 'alert warning m-b-sm odyle-error' }, p.message)),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Armory'),
        t.span(
          { className: 'txt-hint txt-sm' },
          () =>
            'public character profiles from PLAYNC, up to ' +
            number(lanes().readers) +
            " readers' lookups and " +
            number(lanes().scouts) +
            " of the scout's at once; counts since the server started",
        ),
      ),
      t.div(
        { className: 'odyle-stats m-b-base' },
        stat(
          'Kept profiles',
          () => number(armory().profiles),
          () => number(armory().hidden) + ' hidden · kept 30 days after they were last opened',
        ),
        stat(
          'Queue',
          () =>
            armory().paused ? 'paused' : number(armory().waiting + (armory().running ?? (armory().fetching ? 1 : 0))),
          () =>
            armory().paused
              ? 'switched off below'
              : number(armory().running ?? 0) + ' running · ' + number(armory().waiting) + ' waiting',
        ),
        stat(
          'Top players',
          () => number(armory().ranked ?? 0),
          () => number(armory().built ?? 0) + ' with their gear read · Armory scout',
        ),
        stat(
          'Lookups',
          () => number(armory().done),
          () =>
            (armory().failed ? number(armory().failed) + ' failed · ' : '') +
            (armory().lastAt ? 'last ' + new Date(armory().lastAt).toLocaleString() : 'none yet'),
        ),
        stat(
          'Last error',
          () => (armory().lastError ? new Date(armory().lastErrorAt).toLocaleString() : 'none'),
          () => armory().lastError || 'PLAYNC answered every lookup',
        ),
        stat(
          'Images',
          () => number(armory().images || 0),
          () =>
            app.utils.formattedFileSize(armory().imageBytes || 0) +
            ' of icons and portraits, their files ' +
            (armory().imagesOffHost ? 'in S3 storage' : 'on the data volume'),
        ),
      ),
      // The form is apart from the status above and below it, so a poll never redraws it.
      t.div(
        { className: 'm-b-base' },
        controls.view(
          'Saved the armory controls.',
          () => [
            section(
              'Controls',
              "How many lookups of PLAYNC's character pages run at once. Each lookup reads some 25 pages a quarter of a second apart, and each lane rests 5 seconds between lookups, so more lanes ask PLAYNC more at once.",
            ),
            controls.switchField(
              'armoryPaused',
              'Pause the armory',
              'Stops every armory lookup and search at PLAYNC and empties its queue; resuming it ends a wait PLAYNC asked for. Kept profiles stay readable, marked with their age. To keep one character out for good, set hidden on its row under Collections → armory_profiles.',
            ),
            lanesField(
              'armoryLanes',
              'odyle-armory-lanes',
              "Readers' lookups at once",
              1,
              10,
              'Profiles players open or refresh, 1 to 10 at once (3 by default). More lanes shorten the wait when many look characters up.',
            ),
            lanesField(
              'scoutLanes',
              'odyle-scout-lanes',
              'Scout lookups at once',
              0,
              5,
              "The Armory scout's reads of top players' gear, 0 to 5 (1 by default), beside the readers' and only while none of theirs waits; it reads one every 3 minutes divided among them. 0 reads no gear, while the scout still finds characters and their combat power.",
            ),
          ],
          { after: load },
        ),
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Queue'),
        t.span({ className: 'txt-hint txt-sm' }, "the lookups running and waiting, readers' and the scout's"),
      ),
      t.div(
        { className: 'odyle-table m-b-sm' },
        t.table(
          null,
          t.thead(
            null,
            t.tr(
              null,
              t.th(null, 'Lookup'),
              t.th(null, 'Character'),
              t.th(null, 'Server'),
              t.th(null, 'For'),
              t.th(null, 'Since'),
            ),
          ),
          t.tbody(null, () =>
            queue().length
              ? queue().map(queueRow)
              : t.tr(
                  null,
                  t.td({ colSpan: 5, className: 'txt-hint txt-center' }, () =>
                    state.loading ? 'Loading…' : 'Nothing waits for PLAYNC.',
                  ),
                ),
          ),
        ),
      ),
      t.p(
        { className: 'txt-hint txt-sm m-b-base' },
        'Browse, search and delete the kept images under ',
        t.a({ href: '#/collections?collection=armory_images' }, 'Collections → armory_images'),
        '; a profile that names a deleted image fetches it again when it is opened. The queue names no address that asked.',
      ),
      t.div(
        { className: 'flex m-b-sm' },
        t.div({ className: 'txt-lg' }, 'Armory scout'),
        t.span(
          { className: 'txt-hint txt-sm' },
          'what the scout still reads of PLAYNC for the top players, in the order it reads it',
        ),
        t.div({ className: 'm-r-auto' }),
        t.button(
          {
            type: 'button',
            className: () => 'btn sm secondary' + (state.refreshing ? ' loading' : ''),
            disabled: () => state.refreshing,
            title: () =>
              refreshing()
                ? 'Stop the refresh: the characters not read again yet wait for their usual turn'
                : 'Have the scout read every character the armory knows again, the top players first (after a game patch)',
            onclick: () => refreshAll(refreshing()),
          },
          t.i({ className: () => (refreshing() ? 'ri-stop-circle-line' : 'ri-refresh-line'), ariaHidden: true }),
          t.span({ className: 'txt' }, () => (refreshing() ? 'Stop the refresh' : 'Refresh every character')),
        ),
      ),
      t.p({ className: () => 'txt-sm m-b-sm' + (refreshing() ? ' txt-bold' : ' txt-hint') }, () => refreshText()),
      t.div(
        { className: 'odyle-stats m-b-sm' },
        stat(
          'Gear to read',
          () => number(scout().builds),
          () =>
            (scout().builds
              ? number(scout().neverBuilt) +
                ' never read, ' +
                number(scout().builds - scout().neverBuilt) +
                (refreshing() ? ' read 14 or more days ago or before the refresh · ' : ' read 14 or more days ago · ')
              : '') + buildPace(),
        ),
        stat(
          'Top players to re-read',
          () => number(recheck().rechecks),
          () =>
            "combat power of each class's top 500 and the 250 below them, read again every " +
            number(recheck().recheckDays) +
            ' days or since the refresh, before names and searches',
        ),
        stat(
          'Combat power to read',
          () => number(scout().checks),
          () =>
            scout().level
              ? 'characters of level ' +
                number(scout().level) +
                ' its searches found, read between searches · in server memory'
              : 'characters its searches find, read between searches · in server memory',
        ),
        stat(
          'Odyle characters to check',
          () => number(scout().own ?? 0),
          () =>
            "of Odyle's accounts and the highest level, not checked for 30 days, or for a day while played; read before the top players",
        ),
        stat(
          'Names to find',
          () => number(scout().names ?? 0),
          () =>
            "party and force members the apps sent, searched for on the sending character's server · in server memory; then players met in PvP",
        ),
        stat(
          'Last gear read',
          () => (scout().lastBuildAt ? ago(scout().lastBuildAt, now()) : 'none yet'),
          () => (scout().lastBuildAt ? 'queued ' + when(scout().lastBuildAt) : 'since the server started'),
        ),
      ),
      t.div(
        { className: 'grid m-b-sm' },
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
                  t.th({ className: 'txt-right' }, '#'),
                  t.th(null, 'Character'),
                  t.th(null, 'Class'),
                  t.th(null, 'Server'),
                  t.th({ className: 'txt-right' }, 'Combat power'),
                  t.th(null, 'Gear'),
                ),
              ),
              t.tbody(null, () =>
                scout().buildQueue.length
                  ? scout().buildQueue.map(buildRow)
                  : t.tr(
                      null,
                      t.td({ colSpan: 6, className: 'txt-hint txt-center' }, () =>
                        state.loading ? 'Loading…' : 'The gear of every top player is read.',
                      ),
                    ),
              ),
            ),
          ),
          t.div({ className: 'field-help' }, () =>
            scout().builds > scout().buildQueue.length
              ? 'The first ' +
                number(scout().buildQueue.length) +
                ' of ' +
                number(scout().builds) +
                ', strongest first.'
              : 'Strongest first.',
          ),
        ),
        t.div(
          { className: 'col-lg-5' },
          t.div(
            { className: 'odyle-table' },
            t.table(
              null,
              t.thead(
                null,
                t.tr(
                  null,
                  t.th({ className: 'txt-right' }, '#'),
                  t.th(null, 'Character'),
                  t.th(null, 'Server'),
                  t.th(null, 'Combat power'),
                ),
              ),
              t.tbody(null, () =>
                scout().checkQueue.length
                  ? scout().checkQueue.map(checkRow)
                  : t.tr(
                      null,
                      t.td({ colSpan: 4, className: 'txt-hint txt-center' }, () =>
                        state.loading ? 'Loading…' : 'Nothing waits; the next step searches.',
                      ),
                    ),
              ),
            ),
          ),
          t.div({ className: 'field-help m-b-sm' }, () =>
            scout().checks > scout().checkQueue.length
              ? 'The first ' +
                number(scout().checkQueue.length) +
                ' of ' +
                number(scout().checks) +
                ', in the order it reads them.'
              : 'In the order it reads them.',
          ),
          t.div(
            { className: 'odyle-table' },
            t.table(
              null,
              t.thead(
                null,
                t.tr(null, t.th({ className: 'txt-right' }, '#'), t.th(null, 'Name to find'), t.th(null, 'Server')),
              ),
              t.tbody(null, () =>
                (scout().nameQueue || []).length
                  ? scout().nameQueue.map(nameRow)
                  : t.tr(
                      null,
                      t.td({ colSpan: 3, className: 'txt-hint txt-center' }, () =>
                        state.loading ? 'Loading…' : 'No party or force member waits.',
                      ),
                    ),
              ),
            ),
          ),
          t.div({ className: 'field-help' }, () =>
            scout().names > (scout().nameQueue || []).length
              ? 'The first ' +
                number(scout().nameQueue.length) +
                ' of ' +
                number(scout().names) +
                ', in the order it searches for them.'
              : 'In the order it searches for them.',
          ),
        ),
      ),
      t.p(
        { className: 'txt-hint txt-sm m-b-base' },
        "The search pages list a character's id and name; its combat power comes with its info page. A restart forgets the characters waiting for their combat power and the names waiting to be found, not the top players. Names are never kept with who sent them.",
      ),
    ),
  );
}

export function aiPage() {
  // The armory AI (backend/odyle/armoryai.go, aiaccess.go): the API key typed (sent with the other
  // changes, never shown again), the accounts that may use it with what they asked, and the search
  // for accounts to let use it. Access changes at once, apart from Save changes.
  const ai = store({ key: '', data: null, query: '', found: null, busy: '' });
  const { state, load, view, switchField } = settingsForm(
    ['aiPaused', 'aiModel', 'aiQuestions', 'aiWeb'],
    () => (ai.key = ''),
  );
  const keyHint = () => state.data?.settings?.aiKeyHint || '';
  const typedKey = value => {
    ai.key = value;
    if (value.trim()) state.form.aiKey = value.trim();
    else delete state.form.aiKey;
  };
  async function loadAi() {
    try {
      ai.data = await app.pb.send('/api/odyle/admin/ai', { requestKey: null });
    } catch (error) {
      if (!error.isAbort) app.checkApiError(error);
    }
  }
  async function findAccounts() {
    const query = ai.query.trim();
    if (!query) return (ai.found = null);
    try {
      ai.found = (
        await app.pb.send('/api/odyle/admin/ai/accounts', { query: { q: query }, requestKey: null })
      ).accounts;
    } catch (error) {
      app.checkApiError(error);
    }
  }
  async function setAccess(account, allowed) {
    if (ai.busy) return;
    ai.busy = account.id;
    try {
      ai.data = await app.pb.send('/api/odyle/admin/ai/access', {
        method: 'POST',
        body: { user: account.id, allowed },
        requestKey: null,
      });
      if (ai.found) ai.found = ai.found.map(a => (a.id === account.id ? { ...a, allowed } : a));
      app.toasts.success(
        allowed
          ? account.displayName + ' may use the armory AI.'
          : account.displayName + ' may no longer use the armory AI.',
      );
    } catch (error) {
      app.checkApiError(error);
    }
    ai.busy = '';
  }
  const tokens = n => (typeof n === 'number' ? (n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : number(n)) : '—');
  const accessButton = a =>
    t.button(
      {
        type: 'button',
        className: () =>
          'btn sm ' + (a.allowed ? 'transparent danger' : 'secondary') + (ai.busy === a.id ? ' loading' : ''),
        disabled: () => Boolean(ai.busy),
        onclick: () => setAccess(a, !a.allowed),
      },
      t.span({ className: 'txt' }, a.allowed ? 'Remove access' : 'Let use the AI'),
    );
  const accountRow = a =>
    t.tr(
      { rid: a.id + a.allowed + a.asked30d },
      t.td(null, a.displayName, ...(a.allowed ? [] : [' ', t.span({ className: 'label sm' }, 'no access')])),
      t.td({ className: 'txt-right' }, number(a.asked24h)),
      t.td({ className: 'txt-right' }, number(a.asked30d)),
      t.td({ className: 'txt-right txt-nowrap' }, tokens(a.inputTokens30d) + ' / ' + tokens(a.outputTokens30d)),
      t.td(
        { className: 'txt-nowrap', title: when(a.lastAt) },
        a.lastAt ? ago(a.lastAt, timestamp(state.data?.serverNow)) : '—',
      ),
      t.td({ className: 'txt-right' }, accessButton(a)),
    );
  load();
  loadAi();
  return layout(
    '#/odyle/ai',
    null,
    view('Saved the armory AI settings.', () => [
      section(
        'Armory AI',
        "Signed-in players you let use it ask about AION 2 characters in their own words on the armory's AI page, and Anthropic's Claude answers with the armory's data and, if you allow it, the web. Anthropic bills the API key below for every question, so let only players you trust use it and keep the questions per account low.",
      ),
      switchField(
        'aiPaused',
        'Pause the armory AI',
        'Players with access see that it is paused; nothing is sent to Anthropic meanwhile.',
        6,
      ),
      switchField(
        'aiWeb',
        'Let the AI search the web',
        'For game knowledge the armory does not hold (patch notes, guides, where items drop). Anthropic bills each web search on top of the tokens.',
        6,
      ),
      field(
        'odyle-ai-key',
        'Anthropic API key',
        t.input({
          id: 'odyle-ai-key',
          type: 'password',
          autocomplete: 'off',
          spellcheck: false,
          placeholder: () => (keyHint() ? 'Saved: ' + keyHint() + ' · paste a new key to replace it' : 'sk-ant-…'),
          value: () => ai.key,
          oninput: e => typedKey(e.target.value),
        }),
        () =>
          state.form.aiKey === ''
            ? 'The saved key is removed when you save the changes.'
            : keyHint()
              ? 'A key is saved (' +
                keyHint() +
                '). It is never shown again, only its end. Create keys in the Anthropic Console (console.anthropic.com) under API keys; a key of its own for Odyle, with a spend limit on its workspace, keeps the costs in view.'
              : 'No key is saved, so the AI cannot answer. Create one in the Anthropic Console (console.anthropic.com) under API keys and paste it here.',
        9,
      ),
      t.div({ className: 'col-lg-3' }, () =>
        keyHint() && state.form.aiKey !== ''
          ? t.button(
              {
                type: 'button',
                className: 'btn sm transparent danger m-t-base',
                onclick: () => {
                  ai.key = '';
                  state.form.aiKey = '';
                },
              },
              t.span({ className: 'txt txt-nowrap' }, 'Remove key'),
            )
          : null,
      ),
      field(
        'odyle-ai-model',
        'Model',
        app.components.select({
          id: 'odyle-ai-model',
          required: true,
          options: [
            { label: 'Claude Opus 5.6 (best answers)', value: 'claude-opus-5-6' },
            { label: 'Claude Sonnet 5.6 (half the price)', value: 'claude-sonnet-5-6' },
            { label: 'Claude Haiku 5.5 (cheapest, simpler answers)', value: 'claude-haiku-5-5' },
          ],
          value: () => state.form.aiModel,
          onchange: e => (state.form.aiModel = e?.[0]?.value || 'claude-opus-5-6'),
        }),
        'Opus answers comparisons best. A question takes some 20,000 to 150,000 tokens, most of them read from the cache, depending on how much it looks up.',
        6,
      ),
      field(
        'odyle-ai-questions',
        'Questions per account in 24 hours',
        t.input({
          id: 'odyle-ai-questions',
          type: 'number',
          min: 1,
          max: 500,
          step: 1,
          required: true,
          value: () => state.form.aiQuestions ?? '',
          oninput: e => {
            const n = parseInt(e.target.value, 10);
            state.form.aiQuestions = Number.isNaN(n) ? null : n;
          },
        }),
        'Each account that may use the AI asks up to this many questions in any 24 hours, 1 to 500 (20 by default). Questions that took no tokens do not count.',
        6,
      ),
    ]),
    () =>
      state.loading
        ? null
        : t.div(
            { className: 'grid' },
            section('Use', 'What the AI took, from every account.'),
            t.div({ className: 'col-lg-12' }, () => {
              const totals = ai.data?.totals;
              return totals
                ? t.div(
                    { className: 'odyle-stats' },
                    stat('Questions', number(totals.asked24h), 'in 24 hours'),
                    stat(
                      'Questions',
                      number(totals.asked30d),
                      totals.failed30d ? 'in 30 days, ' + number(totals.failed30d) + ' failed' : 'in 30 days',
                    ),
                    stat(
                      'Input tokens',
                      tokens(totals.inputTokens30d),
                      tokens(totals.cachedTokens30d) + ' from the cache, 30 days',
                    ),
                    stat('Output tokens', tokens(totals.outputTokens30d), 'in 30 days'),
                    stat('Web searches', number(totals.webSearches30d), 'in 30 days'),
                  )
                : t.div({ className: 'txt-hint txt-sm' }, 'Loading what the AI took…');
            }),
            section('Knowledge base'),
            t.div(
              { className: 'col-lg-12' },
              t.p({ className: 'txt-hint txt-sm' }, () => {
                const k = ai.data?.knowledge;
                const many = (n, one, more) => number(n) + ' ' + (n === 1 ? one : more);
                return [
                  k
                    ? 'The AI follows ' +
                      many(k.rules, 'best practice', 'best practices') +
                      ' in every answer and reads ' +
                      (k.guides ? 'the ' + many(k.guides, 'guide', 'guides') : 'guides') +
                      ' on the mechanics a question touches' +
                      (k.disabled ? '; ' + many(k.disabled, 'entry is', 'entries are') + ' switched off' : '') +
                      (k.updated ? '; last changed ' + when(k.updated) : '') +
                      '. '
                    : 'Loading the knowledge base… ',
                  'Read and correct them as patches change the game, add your own or switch one off on the ',
                  pageLink('#/odyle/knowledge'),
                  ' page. The next question reads the change, and it is written to the audit log.',
                ];
              }),
            ),
            section('Accounts', 'The accounts that may use the AI, with what they asked. Access changes at once.'),
            t.div(
              { className: 'col-lg-12' },
              t.div(
                { className: 'odyle-table m-b-sm' },
                t.table(
                  null,
                  t.thead(
                    null,
                    t.tr(
                      null,
                      t.th(null, 'Account'),
                      t.th({ className: 'txt-right' }, 'Questions, 24 h'),
                      t.th({ className: 'txt-right' }, '30 days'),
                      t.th({ className: 'txt-right' }, 'Tokens in / out, 30 days'),
                      t.th(null, 'Last asked'),
                      t.th(null, ''),
                    ),
                  ),
                  t.tbody(null, () =>
                    ai.data?.accounts?.length
                      ? ai.data.accounts.map(accountRow)
                      : t.tr(
                          null,
                          t.td({ colSpan: 6, className: 'txt-hint txt-center' }, () =>
                            ai.data ? 'No account may use the AI yet. Find one below.' : 'Loading…',
                          ),
                        ),
                  ),
                ),
              ),
              t.div(
                { className: 'flex' },
                t.div(
                  { className: 'odyle-search' },
                  t.i({ className: 'ri-search-line txt-hint', ariaHidden: true }),
                  t.input({
                    type: 'search',
                    placeholder: 'Find an account by its display name',
                    value: () => ai.query,
                    oninput: e => (ai.query = e.target.value),
                    onkeydown: e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        findAccounts();
                      }
                    },
                  }),
                ),
                t.button(
                  { type: 'button', className: 'btn sm secondary', onclick: findAccounts },
                  t.span({ className: 'txt' }, 'Find'),
                ),
              ),
              () =>
                ai.found
                  ? ai.found.length
                    ? t.div(
                        { className: 'odyle-table m-t-sm' },
                        t.table(
                          null,
                          t.tbody(
                            null,
                            ai.found.map(a =>
                              t.tr(
                                { rid: a.id + a.allowed },
                                t.td(null, a.displayName),
                                t.td({ className: 'txt-hint' }, a.allowed ? 'may use the AI' : 'no access'),
                                t.td({ className: 'txt-right' }, accessButton(a)),
                              ),
                            ),
                          ),
                        ),
                      )
                    : t.div({ className: 'txt-hint txt-sm m-t-sm' }, 'No account has a display name holding that.')
                  : null,
              t.div(
                { className: 'field-help' },
                'Letting an account use the AI, or no longer, takes effect at once and is written to the audit log. You can also switch armoryAi on an account under Collections → users. Odyle keeps who asked, when and the tokens it took for 30 days, never the questions or the answers.',
              ),
            ),
          ),
  );
}
