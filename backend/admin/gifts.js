// Gifts, at the top of the Card reading page (#/odyle/fortune): card readings for players, from
// superusers (backend/odyle/gifts.go). Pick accounts or everyone, say how many and why, confirm; the
// readings are on the accounts at once and their dashboards say so. Below it the last gifts, with
// who has seen theirs. It stands apart from the page's settings form and its Save changes.
const { number, when, ago, integer, timestamp, field, section, toggle } = await import(
  './odyle.js' + new URL(import.meta.url).search
);

// A gift's own id, kept until the server answered, so one sent twice (a lost answer) counts once.
// Not crypto.randomUUID, which a dashboard opened over plain http lacks.
const giftId = () =>
  [...crypto.getRandomValues(new Uint8Array(12))].map(byte => byte.toString(16).padStart(2, '0')).join('');
const readingsText = n => number(n) + (n === 1 ? ' card reading' : ' card readings');
const accountsText = n => number(n) + (n === 1 ? ' account' : ' accounts');

export function giftsPanel() {
  const state = store({
    data: null,
    query: '',
    found: null,
    picked: [],
    everyone: false,
    readings: 1,
    message: '',
    sending: false,
    // The gift whose players are listed, and they.
    open: '',
    players: null,
  });
  let id = giftId();
  const limits = () => state.data?.limits || { readings: 20, message: 200, accounts: 200 };
  const isPicked = account => state.picked.some(p => p.id === account.id);
  const ready = () =>
    (state.everyone ? state.data?.accounts > 0 : state.picked.length > 0) &&
    Number.isInteger(state.readings) &&
    state.readings >= 1 &&
    state.readings <= limits().readings;

  async function load() {
    try {
      state.data = await app.pb.send('/api/odyle/admin/gifts', { requestKey: null });
    } catch (error) {
      if (!error.isAbort) app.checkApiError(error);
    }
  }
  async function find() {
    const query = state.query.trim();
    if (!query) return (state.found = null);
    try {
      state.found = (
        await app.pb.send('/api/odyle/admin/gifts/accounts', { query: { q: query }, requestKey: null })
      ).accounts;
    } catch (error) {
      app.checkApiError(error);
    }
  }
  function pick(account) {
    if (isPicked(account)) state.picked = state.picked.filter(p => p.id !== account.id);
    else if (state.picked.length < limits().accounts)
      state.picked = [...state.picked, { id: account.id, displayName: account.displayName }];
    else app.toasts.error('One gift goes to ' + number(limits().accounts) + ' accounts at most, or to everyone.');
  }
  async function send() {
    if (state.sending) return;
    state.sending = true;
    const everyone = state.everyone,
      readings = state.readings;
    try {
      const data = await app.pb.send('/api/odyle/admin/gifts', {
        method: 'POST',
        body: {
          id,
          readings,
          message: state.message.trim(),
          ...(everyone ? { everyone } : { users: state.picked.map(p => p.id) }),
        },
        requestKey: null,
      });
      id = giftId();
      state.data = data;
      if (data.given) app.toasts.success('Gave ' + readingsText(readings) + ' to ' + accountsText(data.given) + '.');
      else app.toasts.info('This gift was already sent. Nobody got it twice.');
      Object.assign(state, { picked: [], everyone: false, readings: 1, message: '', query: '', found: null });
    } catch (error) {
      app.checkApiError(error);
    }
    state.sending = false;
  }
  function confirm() {
    if (!ready()) return;
    const names = state.picked.map(p => p.displayName),
      message = state.message.trim(),
      to = state.everyone
        ? 'every account (' + number(state.data.accounts) + ')'
        : names.slice(0, 10).join(', ') + (names.length > 10 ? ' and ' + number(names.length - 10) + ' more' : '');
    app.modals.confirm(
      'Give ' +
        readingsText(state.readings) +
        (state.everyone || names.length > 1 ? ' each' : '') +
        ' to ' +
        to +
        (message ? ', with the message “' + message + '”' : ', without a message') +
        '? They get it at once, and it cannot be taken back here.',
      send,
      null,
      { yesButton: 'Send the gift' },
    );
  }
  async function toggleGift(gift) {
    if (state.open === gift) return (state.open = '');
    state.players = null;
    state.open = gift;
    try {
      const { accounts } = await app.pb.send('/api/odyle/admin/gifts/' + encodeURIComponent(gift), {
        requestKey: null,
      });
      if (state.open === gift) state.players = accounts;
    } catch (error) {
      state.open = '';
      app.checkApiError(error);
    }
  }

  const foundRow = a =>
    t.tr(
      { rid: a.id },
      t.td(
        null,
        t.div({ className: 'txt-bold' }, a.displayName),
        t.div({ className: 'txt-hint txt-sm' }, a.characters.join(', ') || 'no characters'),
      ),
      t.td(
        { className: 'txt-hint' },
        readingsText(a.readings) + ' left',
        a.full
          ? t.div(
              { className: 'label sm warning', title: 'Every reading waits until there is something new to win' },
              'Owns every look',
            )
          : null,
      ),
      t.td(
        { className: 'txt-right' },
        t.button(
          {
            type: 'button',
            className: () => 'btn sm ' + (isPicked(a) ? 'transparent danger' : 'secondary'),
            onclick: () => pick(a),
          },
          t.span({ className: 'txt' }, () => (isPicked(a) ? 'Remove' : 'Add')),
        ),
      ),
    );
  const toWhom = g =>
    g.everyone
      ? 'Everyone (' + number(g.accounts) + ')'
      : g.names.join(', ') +
        (g.accounts > g.names.length ? ' and ' + number(g.accounts - g.names.length) + ' more' : '');
  const seenBy = g => (g.accounts === 1 ? (g.seen ? 'Seen' : 'Not yet') : number(g.seen) + ' of ' + number(g.accounts));
  // The row of a gift and, once opened, the players who got it.
  const giftRows = g => [
    t.tr(
      { rid: g.id + ':' + g.seen + ':' + g.accounts },
      t.td({ title: when(g.created) }, ago(g.created, timestamp(state.data.serverNow))),
      t.td(
        null,
        t.div(null, toWhom(g)),
        g.message ? t.div({ className: 'txt-hint txt-sm' }, '“' + g.message + '”') : null,
      ),
      t.td({ className: 'txt-right' }, number(g.readings)),
      t.td(
        { className: 'txt-right' },
        t.button(
          {
            type: 'button',
            className: 'btn sm transparent secondary',
            ariaExpanded: () => String(state.open === g.id),
            title: 'Who has seen it',
            onclick: () => toggleGift(g.id),
          },
          t.span({ className: 'txt' }, seenBy(g)),
        ),
      ),
    ),
    ...(state.open === g.id
      ? [
          t.tr(
            { rid: g.id + ':players' + (state.players ? state.players.length : '') },
            t.td(
              { colSpan: 4 },
              state.players
                ? t.div(
                    { className: 'flex odyle-chips' },
                    state.players.map(p =>
                      t.span(
                        {
                          className: 'label sm ' + (p.seenAt ? 'success' : ''),
                          title: p.seenAt ? 'Seen ' + when(p.seenAt) : 'Not seen yet',
                        },
                        p.displayName + (p.seenAt ? ' ✓' : ''),
                      ),
                    ),
                  )
                : t.span({ className: 'txt-hint' }, 'Loading…'),
            ),
          ),
        ]
      : []),
  ];

  load();
  return t.form(
    {
      className: 'grid odyle-gifts',
      inert: () => state.sending,
      onsubmit: e => {
        e.preventDefault();
        confirm();
      },
    },
    section(
      'Gifts',
      'Card readings for players, from you. They are on the account at once, nothing expires, and a note above every page tells the player until they put it away.',
    ),
    t.div(
      { className: 'col-lg-12' },
      toggle(
        'odyle-gift-everyone',
        'Everyone',
        () => state.everyone,
        checked => (state.everyone = checked),
      ),
      t.div({ className: 'field-help' }, () =>
        state.everyone
          ? 'All ' + accountsText(state.data?.accounts ?? 0) + ' get it. Accounts made later do not.'
          : 'Only the accounts you add below get it.',
      ),
    ),
    () =>
      state.everyone
        ? null
        : t.div(
            { rid: 'who', className: 'col-lg-12' },
            t.div(
              { className: 'flex' },
              t.div(
                { className: 'odyle-search' },
                t.i({ className: 'ri-search-line txt-hint', ariaHidden: true }),
                t.input({
                  type: 'search',
                  placeholder: 'Find a player by account or character name',
                  ariaLabel: 'Find a player by account or character name',
                  value: () => state.query,
                  oninput: e => (state.query = e.target.value),
                  onkeydown: e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      find();
                    }
                  },
                }),
              ),
              t.button(
                { type: 'button', className: 'btn sm secondary', onclick: find },
                t.span({ className: 'txt' }, 'Find'),
              ),
            ),
            () => {
              // Held here, not read again inside: a nested child would draw once more with the
              // search already put away (null).
              const found = state.found;
              return found
                ? found.length
                  ? t.div({ className: 'odyle-table m-t-sm' }, t.table(null, t.tbody(null, found.map(foundRow))))
                  : t.div({ className: 'txt-hint txt-sm m-t-sm' }, 'No account or character has a name holding that.')
                : null;
            },
            () =>
              state.picked.length
                ? t.div(
                    { className: 'flex odyle-chips odyle-gift-picked m-t-sm' },
                    t.span({ className: 'txt-hint' }, 'To'),
                    state.picked.map(p =>
                      t.button(
                        {
                          type: 'button',
                          className: 'label',
                          title: 'Remove ' + p.displayName,
                          onclick: () => pick(p),
                        },
                        p.displayName + ' ×',
                      ),
                    ),
                  )
                : null,
          ),
    field(
      'odyle-gift-readings',
      'Card readings each',
      t.input({
        id: 'odyle-gift-readings',
        type: 'number',
        min: 1,
        max: () => limits().readings,
        step: 1,
        required: true,
        value: () => state.readings ?? '',
        oninput: e => (state.readings = integer(e.target.value)),
      }),
      () => 'From 1 to ' + number(limits().readings) + '.',
    ),
    field(
      'odyle-gift-message',
      'Message (optional)',
      t.input({
        id: 'odyle-gift-message',
        type: 'text',
        maxLength: 200,
        placeholder: 'Merry Christmas!',
        value: () => state.message,
        oninput: e => (state.message = e.target.value),
      }),
      'Players read it as you write it; it is not translated.',
      8,
    ),
    t.div(
      { className: 'col-lg-12 flex' },
      t.div({ className: 'm-r-auto' }),
      t.button(
        {
          className: () => 'btn expanded-lg ' + (state.sending ? 'loading' : ''),
          disabled: () => state.sending || !ready(),
        },
        t.span({ className: 'txt' }, 'Send the gift'),
      ),
    ),
    () =>
      state.data?.gifts?.length
        ? t.div(
            { rid: 'sent', className: 'col-lg-12' },
            t.div(
              { className: 'odyle-table' },
              t.table(
                null,
                t.thead(
                  null,
                  t.tr(
                    null,
                    t.th(null, 'Sent'),
                    t.th(null, 'To'),
                    t.th({ className: 'txt-right' }, 'Readings'),
                    t.th({ className: 'txt-right' }, 'Seen'),
                  ),
                ),
                t.tbody(null, () => state.data.gifts.flatMap(giftRows)),
              ),
            ),
            t.div(
              { className: 'field-help' },
              'The last 50 gifts. Seen means the player put the note away or went to the cards from it. Every gift is in the ',
              t.a({ href: '#/odyle/audit?kind=card-gift' }, 'Audit log'),
              ' too.',
            ),
          )
        : null,
    t.div({ className: 'col-lg-12' }, t.hr()),
  );
}
