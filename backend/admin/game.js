// The game's rules and lists: Game rules (#/odyle/settings), Dungeons (#/odyle/dungeons), Classes &
// maps (#/odyle/classes), Task list (#/odyle/tasks) and Card reading (#/odyle/fortune). Each page is
// a form over its own settings (settingsForm); Card reading starts with the gifts (gifts.js).
const { number, capital, when, localHour, copy, integer, lines, layout, field, section, settingsForm } = await import(
  './odyle.js' + new URL(import.meta.url).search
);
const { giftsPanel } = await import('./gifts.js' + new URL(import.meta.url).search);

const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
// Names match regardless of case and spacing, as the server matches them.
const key = name => String(name).trim().replace(/\s+/g, ' ').toLowerCase();
// A field in a list's row.
const cell = (className, ...content) => t.td({ className }, t.div({ className: 'field' }, ...content));
const defaultsButton = (text, onclick) =>
  t.button({ type: 'button', className: 'btn transparent secondary', onclick }, t.span({ className: 'txt' }, text));

export function rulesPage() {
  const { state, load, view } = settingsForm([
    'odylePerCube',
    'dailyResetHour',
    'weeklyResetDay',
    'maintenance',
    'clock',
  ]);
  const defaults = () => state.data?.defaults;
  // The Odyle clock: lists of whole numbers typed as "1, 4, 7".
  const clock = () => state.form.clock || {};
  const numbers = value =>
    String(value)
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map(part => integer(part))
      .filter(n => n !== null);
  const listed = list => (list || []).join(', ');
  load();
  return layout(
    '#/odyle/settings',
    null,
    view(
      'Saved the game rules.',
      () => [
        section('Odyle and resets', 'Server-wide rules for every room, the dashboard and the Windows app.'),
        field(
          'odyle-per-cube',
          'Odyle per cube',
          t.input({
            id: 'odyle-per-cube',
            type: 'number',
            min: 1,
            max: 1000,
            step: 1,
            required: true,
            value: () => state.form.odylePerCube ?? '',
            oninput: e => (state.form.odylePerCube = integer(e.target.value)),
          }),
          'What one dungeon cube costs. Every room reports it as its cost and counts cubes with it; open dashboards follow within 15 seconds.',
        ),
        field(
          'odyle-daily-reset',
          'Daily reset (hour, UTC)',
          t.input({
            id: 'odyle-daily-reset',
            type: 'number',
            min: 0,
            max: 23,
            step: 1,
            required: true,
            value: () => state.form.dailyResetHour ?? '',
            oninput: e => (state.form.dailyResetHour = integer(e.target.value)),
          }),
          () =>
            Number.isInteger(state.form.dailyResetHour) &&
            state.form.dailyResetHour >= 0 &&
            state.form.dailyResetHour < 24
              ? 'Daily tasks uncheck at ' +
                String(state.form.dailyResetHour).padStart(2, '0') +
                ':00 UTC, ' +
                localHour(state.form.dailyResetHour) +
                ' in your time zone.'
              : 'An hour from 0 to 23.',
        ),
        field(
          'odyle-weekly-reset',
          'Weekly reset day',
          app.components.select({
            id: 'odyle-weekly-reset',
            required: true,
            options: days.map(d => ({ label: capital(d), value: d })),
            value: () => state.form.weeklyResetDay,
            onchange: e => (state.form.weeklyResetDay = e?.[0]?.value),
          }),
          'Weekly tasks uncheck on this day at the daily reset hour.',
        ),
        field(
          'odyle-maintenance-day',
          'Weekly maintenance',
          app.components.select({
            id: 'odyle-maintenance-day',
            options: [{ label: 'None', value: '' }, ...days.map(d => ({ label: capital(d), value: d }))],
            value: () => state.form.maintenance?.day || '',
            onchange: e => {
              // Without a window saved yet, its hours are 0: start from 06:00 UTC for 3 hours.
              const kept = state.form.maintenance?.hours ? state.form.maintenance : { hour: 6, hours: 3 };
              state.form.maintenance = { ...kept, day: e?.[0]?.value || '' };
            },
          }),
          "The game's regular maintenance. Planned runs that fall into it say so in every room.",
        ),
        field(
          'odyle-maintenance-hour',
          'Maintenance starts (hour, UTC)',
          t.input({
            id: 'odyle-maintenance-hour',
            type: 'number',
            min: 0,
            max: 23,
            step: 1,
            disabled: () => !state.form.maintenance?.day,
            value: () => (state.form.maintenance?.day ? state.form.maintenance.hour : ''),
            oninput: e => (state.form.maintenance = { ...state.form.maintenance, hour: integer(e.target.value) }),
          }),
          () =>
            state.form.maintenance?.day
              ? 'Starts at ' +
                String(state.form.maintenance.hour).padStart(2, '0') +
                ':00 UTC, ' +
                localHour(state.form.maintenance.hour) +
                ' in your time zone.'
              : 'Set a day first.',
        ),
        field(
          'odyle-maintenance-hours',
          'Maintenance lasts (hours)',
          t.input({
            id: 'odyle-maintenance-hours',
            type: 'number',
            min: 1,
            max: 12,
            step: 1,
            disabled: () => !state.form.maintenance?.day,
            value: () => (state.form.maintenance?.day ? state.form.maintenance.hours : ''),
            oninput: e => (state.form.maintenance = { ...state.form.maintenance, hours: integer(e.target.value) }),
          }),
          'From 1 to 12 hours.',
        ),
        section(
          'Odyle clock',
          "The natural pool regenerates at fixed UTC hours up to a cap. Dashboards and the Windows app show from these rules when the next tick comes, when the pool is full and an estimate for characters not read right now; they never store it. Each character's own readings refine it: the size of its last regeneration tick, and the cap its fullest natural pool of the last 30 days fits under.",
        ),
        field(
          'odyle-clock-hours',
          'Regeneration hours (UTC)',
          t.input({
            id: 'odyle-clock-hours',
            type: 'text',
            required: true,
            value: () => listed(clock().tickHours),
            onchange: e => (state.form.clock = { ...clock(), tickHours: numbers(e.target.value) }),
          }),
          () =>
            (clock().tickHours || []).length
              ? 'Ticks at ' +
                clock()
                  .tickHours.map(h => String(h).padStart(2, '0') + ':00')
                  .join(', ') +
                ' UTC; the first is ' +
                localHour(clock().tickHours[0]) +
                ' in your time zone.'
              : 'Whole UTC hours, separated by commas.',
        ),
        field(
          'odyle-clock-tick',
          'Odyle per tick',
          t.input({
            id: 'odyle-clock-tick',
            type: 'number',
            min: 1,
            max: 1000,
            step: 1,
            required: true,
            value: () => clock().tick ?? '',
            oninput: e => (state.form.clock = { ...clock(), tick: integer(e.target.value) }),
          }),
          "Used until a character's own regeneration ticks show another size.",
        ),
        field(
          'odyle-clock-caps',
          'Natural pool caps',
          t.input({
            id: 'odyle-clock-caps',
            type: 'text',
            required: true,
            value: () => listed(clock().caps),
            onchange: e => (state.form.clock = { ...clock(), caps: numbers(e.target.value) }),
          }),
          'Smallest first, for example 560 without the membership and 840 with it. A character counts under the smallest cap its fullest natural pool fits under.',
        ),
        field(
          'odyle-clock-bonus-cap',
          "Items' Odyle limit",
          t.input({
            id: 'odyle-clock-bonus-cap',
            type: 'number',
            min: 1,
            max: 1000000,
            step: 1,
            required: true,
            value: () => clock().bonusCap ?? '',
            oninput: e => (state.form.clock = { ...clock(), bonusCap: integer(e.target.value) }),
          }),
          "The most Odyle a character's items add; it does not regenerate. The Windows app's blue ring around the natural pool's ring fills towards it. 2000 by default.",
        ),
        t.div(
          { className: 'col-lg-12' },
          t.div(
            { className: 'field form-field-toggle' },
            t.input({
              id: 'odyle-clock-paused',
              type: 'checkbox',
              checked: () => Boolean(clock().paused),
              onchange: e => (state.form.clock = { ...clock(), paused: e.target.checked }),
            }),
            t.label({ htmlFor: 'odyle-clock-paused' }, 'Hide the Odyle clock'),
          ),
          t.div(
            { className: 'field-help' },
            'Turns off every estimate (next tick, full at, projected values) on dashboards and in the Windows app, for example after a game patch moved the schedule.',
          ),
        ),
      ],
      {
        // Resets every rule on this page; nothing is saved before Save changes.
        left: () => [
          defaultsButton(
            () =>
              'Use defaults (' +
              number(defaults()?.odylePerCube) +
              ' · ' +
              String(defaults()?.dailyResetHour ?? '').padStart(2, '0') +
              ':00 UTC · ' +
              capital(defaults()?.weeklyResetDay || '') +
              ')',
            () => {
              const { odylePerCube, dailyResetHour, weeklyResetDay, maintenance, clock: rules } = copy(defaults());
              state.form = { odylePerCube, dailyResetHour, weeklyResetDay, maintenance, clock: rules };
            },
          ),
        ],
      },
    ),
  );
}

export function dungeonsPage() {
  // Lines to add to the dungeon catalog at once (pasted or typed), and whether that box is open.
  const paste = store({ open: false, text: '' });
  const { state, load, view } = settingsForm(['catalog']);
  // The dungeon catalog, one row per dungeon: cost 0 means Odyle per cube, party size 0 not set.
  const sizes = [0, 4, 5, 10, 20];
  const dungeons = () => state.form.catalog;
  // The combat power a dungeon's modes ask for, typed as "Normal 180000, Hard 220000" (a lone
  // number for a dungeon with one mode): the number ends each part, and 180,000, 180.000, 180 000
  // and 180k count as 180000. null when a part does not read that way: no number, one too small to
  // be a combat power ("Stage 1"), or two in one part.
  const modesText = modes => (modes || []).map(m => (m.name + ' ' + m.combatPower).trim()).join(', ');
  const modesOf = text => {
    const modes = String(text)
      .replace(/\s/g, ' ')
      .replace(/(?<![\d.,])\d{1,3}(?:[.,]\d{3})+(?!\d| ?k)/gi, n => n.replace(/[.,]/g, ''))
      .replace(/(?<![\d.,])(\d{1,3}) (\d{3})(?!\d| \d{3}(?!\d)| ?k)/gi, '$1$2')
      .split(/[,;]/)
      .map(part => part.trim())
      .filter(Boolean)
      .map(part => {
        const [, name, power, k] = part.match(/^(.*?)\s*(\d+(?:\.\d+)?)\s*(k?)$/i) || [];
        return { name: (name || '').trim(), combatPower: Math.round((power || 0) * (k ? 1000 : 1)) };
      });
    return modes.some(m => m.combatPower < 1000 || /\d{4}/.test(m.name)) ? null : modes;
  };
  function addDungeon() {
    dungeons().push({ name: '', cost: 0, partySize: 0, category: '', unconfirmed: false, modes: [] });
    const at = dungeons().length - 1;
    setTimeout(() => document.getElementById('odyle-dungeon-' + at + '-name')?.focus());
  }
  // A line of a list: name | Odyle per cube | party size | category | unconfirmed | combat power,
  // split at | or tabs (columns copied from a spreadsheet); only the name is needed.
  function fromLine(line) {
    const [name = '', cost = '', size = '', category = '', mark = '', power = ''] = line
      .split(/\t|\|/)
      .map(part => part.trim());
    return {
      name,
      cost: integer(cost) ?? 0,
      partySize: sizes.includes(integer(size)) ? integer(size) : 0,
      category,
      unconfirmed: /^(unconfirmed|yes|true|x|\?)$/i.test(mark),
      modes: modesOf(power),
    };
  }
  // A dungeon the table already lists takes the values of its line and keeps its spelling, and its
  // combat power when the line names none.
  function addLines() {
    const entries = lines(paste.text).map(fromLine),
      odd = entries.find(entry => !entry.modes);
    if (odd) {
      app.toasts.error('The combat power of ' + odd.name + ' is not written as “Normal 180000, Hard 220000”.');
      return;
    }
    for (const entry of entries) {
      const at = dungeons().findIndex(d => key(d.name) === key(entry.name));
      if (at < 0) dungeons().push(entry);
      else
        dungeons()[at] = {
          ...entry,
          name: dungeons()[at].name,
          modes: entry.modes.length ? entry.modes : dungeons()[at].modes || [],
        };
    }
    Object.assign(paste, { open: false, text: '' });
  }
  const dungeonRow = (d, i) =>
    t.tr(
      { className: 'rate-limit-row' },
      cell(
        'col-label',
        t.input({
          id: 'odyle-dungeon-' + i + '-name',
          type: 'text',
          required: true,
          maxLength: 60,
          placeholder: 'Dungeon name',
          ariaLabel: 'Dungeon name',
          value: () => d.name,
          oninput: e => (d.name = e.target.value),
        }),
      ),
      cell(
        'odyle-col-cost',
        t.input({
          id: 'odyle-dungeon-' + i + '-cost',
          type: 'number',
          min: 0,
          max: 1000,
          step: 1,
          ariaLabel: 'Odyle per cube',
          placeholder: () => 'Default ' + (state.data.settings.odylePerCube ?? ''),
          value: () => d.cost || '',
          oninput: e => (d.cost = integer(e.target.value) ?? 0),
        }),
      ),
      cell(
        'odyle-col-party',
        t.select(
          {
            id: 'odyle-dungeon-' + i + '-party',
            ariaLabel: 'Party size',
            onchange: e => (d.partySize = Number(e.target.value)),
          },
          sizes.map(n => t.option({ value: String(n), selected: () => d.partySize === n }, n ? String(n) : '–')),
        ),
      ),
      cell(
        'odyle-col-category',
        t.input({
          id: 'odyle-dungeon-' + i + '-category',
          type: 'text',
          maxLength: 30,
          placeholder: 'Category',
          ariaLabel: 'Category',
          'html-list': 'odyle-categories',
          value: () => d.category,
          oninput: e => (d.category = e.target.value),
        }),
      ),
      cell(
        'odyle-col-power',
        t.input({
          id: 'odyle-dungeon-' + i + '-power',
          type: 'text',
          placeholder: 'None',
          title: 'The combat power each mode asks for, as "Normal 180000, Hard 220000"',
          ariaLabel: 'Combat power by mode',
          value: () => modesText(d.modes),
          onchange: e => {
            // What does not read as modes stays typed, marked, and the form is not saved with it.
            const modes = modesOf(e.target.value);
            e.target.setCustomValidity(
              modes ? '' : 'Write each mode with its combat power, as Normal 180000, Hard 220000.',
            );
            e.target.reportValidity();
            if (!modes) return;
            d.modes = modes;
            e.target.value = modesText(modes);
          },
        }),
      ),
      cell(
        'odyle-col-mark',
        t.input({
          id: 'odyle-dungeon-' + i + '-unconfirmed',
          type: 'checkbox',
          checked: () => d.unconfirmed,
          onchange: e => (d.unconfirmed = e.target.checked),
        }),
        t.label({ htmlFor: 'odyle-dungeon-' + i + '-unconfirmed' }, 'Unconfirmed'),
      ),
      t.td(
        { className: 'col-action' },
        t.button(
          {
            type: 'button',
            className: 'btn sm secondary transparent circle',
            title: 'Remove',
            ariaLabel: () => 'Remove ' + (d.name.trim() || 'this dungeon'),
            onclick: () => dungeons().splice(i, 1),
          },
          t.i({ className: 'ri-close-line', ariaHidden: true }),
        ),
      ),
    );
  load();
  return layout(
    '#/odyle/dungeons',
    null,
    view('Saved the dungeon catalog.', () => [
      section(
        'Dungeon catalog',
        'The dungeons rooms choose from for wishlists and planned runs, with what opening one cube of each costs. Rooms show the cost and how many cubes the party can open.',
      ),
      t.div(
        { className: 'col-lg-12' },
        t.div(
          { className: 'rate-limit-table-wrapper' },
          t.table(
            { className: 'rate-limit-table odyle-catalog' },
            t.thead(
              { hidden: () => !dungeons().length },
              t.tr(
                null,
                t.th({ className: 'col-label' }, 'Dungeon'),
                t.th(null, 'Odyle per cube'),
                t.th(null, 'Party'),
                t.th(null, 'Category'),
                t.th(null, 'Combat power'),
                t.th(null),
                t.th({ className: 'col-action' }),
              ),
            ),
            t.tbody(
              null,
              () => dungeons().map(dungeonRow),
              t.tr(
                { className: 'rate-limit-row' },
                t.td(
                  { colSpan: 99, className: 'col-new-btn' },
                  t.button(
                    {
                      type: 'button',
                      className: 'btn secondary sm full-width',
                      disabled: () => dungeons().length >= 200,
                      onclick: addDungeon,
                    },
                    t.i({ className: 'ri-add-line', ariaHidden: true }),
                    t.span({ className: 'txt' }, 'Add dungeon'),
                  ),
                ),
              ),
            ),
          ),
        ),
        t.datalist({ id: 'odyle-categories' }, () =>
          [
            ...new Set(
              dungeons()
                .map(d => d.category.trim())
                .filter(Boolean),
            ),
          ].map(category => t.option({ value: category })),
        ),
        t.div({ className: 'field-help' }, () =>
          dungeons().length
            ? number(dungeons().length) +
              (dungeons().length === 1 ? ' dungeon' : ' dungeons') +
              '. New wishlist entries and planned runs must be one of them and take this spelling; existing entries stay. An empty cost uses Odyle per cube (Game rules); mark a cost you have not checked in game as unconfirmed, and rooms say so. Combat power is what each mode asks for to enter it, as “Normal 180000, Hard 220000”: rooms show which characters meet it.'
            : 'Empty: wishlists and planned runs take any dungeon name. Up to 200 dungeons.',
        ),
        t.button(
          {
            type: 'button',
            className: () => 'btn sm secondary m-t-sm ' + (paste.open ? '' : 'transparent'),
            onclick: () => (paste.open = !paste.open),
          },
          t.span({ className: 'txt' }, 'Add several from a list'),
          t.i({ ariaHidden: true, className: () => (paste.open ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line') }),
        ),
        () =>
          paste.open
            ? t.div(
                { className: 'm-t-sm' },
                t.div(
                  { className: 'field' },
                  t.label({ htmlFor: 'odyle-dungeons' }, 'One dungeon per line'),
                  t.textarea({
                    id: 'odyle-dungeons',
                    rows: 6,
                    placeholder: 'Krao Cave | 20 | 5 | Exploration | unconfirmed | Normal 40000, Hard 120000',
                    value: () => paste.text,
                    oninput: e => (paste.text = e.target.value),
                  }),
                ),
                t.div(
                  { className: 'field-help' },
                  'Name | Odyle per cube | party size | category | unconfirmed | combat power by mode; only the name is needed, and columns copied from a spreadsheet work too. A dungeon already in the table takes the values of its line. docs/deployment.md suggests a list for Global.',
                ),
                t.button(
                  {
                    type: 'button',
                    className: 'btn sm m-t-sm',
                    disabled: () => !lines(paste.text).length,
                    onclick: addLines,
                  },
                  t.span({ className: 'txt' }, 'Add to the catalog'),
                ),
              )
            : null,
      ),
    ]),
  );
}

export function classesPage() {
  const { state, load, view } = settingsForm(['classRoles', 'maps']);
  const defaults = () => state.data?.defaults;
  // Class roles (#45): each class's role in a party, for the make-up of planned runs. Classes are
  // named as PLAYNC names them; the armory learns new ones (the answer's `classes`).
  const partyRoles = ['tank', 'healer', 'support', 'damage'];
  const roles = () => state.form.classRoles || (state.form.classRoles = []);
  const unmapped = () => (state.data?.classes || []).filter(name => !roles().some(r => key(r.class) === key(name)));
  function addRole(name) {
    roles().push({ class: name, role: 'damage' });
    const at = roles().length - 1;
    setTimeout(() => document.getElementById('odyle-role-' + at + (name ? '-role' : '-class'))?.focus());
  }
  const roleRow = (r, i) =>
    t.tr(
      { className: 'rate-limit-row' },
      cell(
        'col-label',
        t.input({
          id: 'odyle-role-' + i + '-class',
          type: 'text',
          required: true,
          maxLength: 40,
          placeholder: 'Class',
          ariaLabel: 'Class',
          'html-list': 'odyle-classes',
          value: () => r.class,
          oninput: e => (r.class = e.target.value),
        }),
      ),
      cell(
        'odyle-col-role',
        t.select(
          { id: 'odyle-role-' + i + '-role', ariaLabel: 'Role', onchange: e => (r.role = e.target.value) },
          partyRoles.map(role => t.option({ value: role, selected: () => r.role === role }, capital(role))),
        ),
      ),
      t.td(
        { className: 'col-action' },
        t.button(
          {
            type: 'button',
            className: 'btn sm secondary transparent circle',
            title: 'Remove',
            ariaLabel: () => 'Remove ' + (r.class.trim() || 'this class'),
            onclick: () => roles().splice(i, 1),
          },
          t.i({ className: 'ri-close-line', ariaHidden: true }),
        ),
      ),
    );
  // Game maps (location sharing): the game names maps by id only. Superusers name them and link each
  // to a map of TH.GL's AION 2 site, which the dashboard embeds; ids seen without a name are listed.
  // TH.GL's maps come with the places each lists (the answer's thglMaps, thgl.go).
  const thglMaps = () => state.data?.thglMaps || [];
  const placeKey = name => key(String(name).replace(/’/g, "'"));
  const thglNamed = name => thglMaps().find(m => placeKey(m.name) === placeKey(name));
  function thglOf(place) {
    const listing = thglMaps().filter(m => m.places.some(p => placeKey(p) === placeKey(place)));
    return thglNamed(place)?.name || (listing.length === 1 ? listing[0].name : '');
  }
  // What the server fills in when it saves (linkMap), filled in as soon as a field is left: a name
  // TH.GL lists links its map, and a TH.GL map of one place names the row.
  function linkLeftOut(m) {
    if (!m.thgl.trim() && m.name.trim()) m.thgl = thglOf(m.name);
    const known = thglNamed(m.thgl);
    if (!known) return;
    m.thgl = known.name;
    if (!m.name.trim() && known.places.length === 1) m.name = known.places[0];
  }
  const maps = () => state.form.maps || (state.form.maps = []);
  // A row keeps its elements while others are added or removed (rid), under ids of its own, so
  // adding a map draws one row instead of all of them, and a field being typed in stays.
  const rowKeys = new WeakMap();
  let rows = 0;
  const rowKey = m => rowKeys.get(m) ?? rowKeys.set(m, rows++).get(m);
  // Ids already in the table are not offered again; the list follows the ids typed, not the names.
  const unnamed = () => {
    const listed = new Set(maps().map(m => m.id));
    return (state.data?.unnamedMaps || []).filter(seen => !listed.has(seen.id));
  };
  function addMap(id) {
    let m = maps().find(row => id && row.id === id);
    if (!m) {
      maps().push({ id: id || null, name: '', thgl: '' });
      m = maps()[maps().length - 1];
    }
    setTimeout(() => document.getElementById('odyle-map-' + rowKey(m) + (id ? '-name' : '-id'))?.focus());
  }
  const mapRow = m => {
    const at = 'odyle-map-' + rowKey(m);
    return t.tr(
      { rid: m, className: 'rate-limit-row' },
      cell(
        'odyle-col-map',
        t.input({
          id: at + '-id',
          type: 'number',
          min: 1,
          max: 9999999,
          step: 1,
          required: true,
          placeholder: 'Map id',
          ariaLabel: 'Map id',
          value: () => m.id ?? '',
          oninput: e => (m.id = integer(e.target.value)),
        }),
      ),
      cell(
        'col-label',
        t.input({
          id: at + '-name',
          type: 'text',
          maxLength: 60,
          placeholder: 'Name',
          ariaLabel: 'Name',
          'html-list': 'odyle-thgl-places',
          value: () => m.name,
          oninput: e => (m.name = e.target.value),
          onchange: () => linkLeftOut(m),
        }),
      ),
      cell(
        'odyle-col-thgl',
        t.input({
          id: at + '-thgl',
          type: 'text',
          maxLength: 120,
          placeholder: 'TH.GL map',
          ariaLabel: 'TH.GL map',
          'html-list': 'odyle-thgl-maps',
          title: () => m.thgl,
          value: () => m.thgl,
          oninput: e => (m.thgl = e.target.value),
          onchange: () => linkLeftOut(m),
        }),
      ),
      t.td(
        { className: 'col-action' },
        t.button(
          {
            type: 'button',
            className: 'btn sm secondary transparent circle',
            title: 'Remove',
            ariaLabel: () => 'Remove ' + (m.name.trim() || 'map ' + (m.id ?? '')),
            onclick: () => maps().includes(m) && maps().splice(maps().indexOf(m), 1),
          },
          t.i({ className: 'ri-close-line', ariaHidden: true }),
        ),
      ),
    );
  };
  load();
  return layout(
    '#/odyle/classes',
    null,
    view('Saved the class roles and maps.', () => [
      section(
        'Class roles',
        "Each class's role in a party. Planned runs show their party's make-up by class and say when three or more going have no tank or no healer. Classes come from PLAYNC only; players never choose them.",
      ),
      t.div(
        { className: 'col-lg-12' },
        t.div(
          { className: 'rate-limit-table-wrapper' },
          t.table(
            { className: 'rate-limit-table odyle-roles' },
            t.thead(
              { hidden: () => !roles().length },
              t.tr(
                null,
                t.th({ className: 'col-label' }, 'Class'),
                t.th(null, 'Role'),
                t.th({ className: 'col-action' }),
              ),
            ),
            t.tbody(
              null,
              () => roles().map(roleRow),
              t.tr(
                { className: 'rate-limit-row' },
                t.td(
                  { colSpan: 99, className: 'col-new-btn' },
                  t.button(
                    {
                      type: 'button',
                      className: 'btn secondary sm full-width',
                      disabled: () => roles().length >= 40,
                      onclick: () => addRole(''),
                    },
                    t.i({ className: 'ri-add-line', ariaHidden: true }),
                    t.span({ className: 'txt' }, 'Add class'),
                  ),
                ),
              ),
            ),
          ),
        ),
        t.datalist({ id: 'odyle-classes' }, () => (state.data?.classes || []).map(name => t.option({ value: name }))),
        t.div({ className: 'field-help' }, () =>
          roles().length
            ? number(roles().length) +
              (roles().length === 1 ? ' class' : ' classes') +
              ' with a role. A class missing here shows in the make-up without one.'
            : 'Empty: runs show their classes without roles and never miss a tank or a healer.',
        ),
        () =>
          unmapped().length
            ? t.div(
                { className: 'field-help' },
                'Learned from PLAYNC without a role: ',
                ...unmapped().map(name =>
                  t.button(
                    {
                      type: 'button',
                      className: 'btn sm secondary transparent',
                      disabled: () => roles().length >= 40,
                      onclick: () => addRole(name),
                    },
                    t.span({ className: 'txt' }, name),
                  ),
                ),
              )
            : null,
        t.button(
          {
            type: 'button',
            className: 'btn sm secondary transparent m-t-sm',
            onclick: () => (state.form.classRoles = copy(defaults().classRoles)),
          },
          t.span({ className: 'txt' }, 'Use the default roles'),
        ),
      ),
      section(
        'Maps',
        "Location sharing shows where players who turned it on were last seen. The game names its maps by id only: name each one after its place, and the TH.GL map that shows it links by itself when TH.GL lists the place (Altgard, Valka's Nest). Or pick one of TH.GL's maps: one that shows a single place also names the row. A map TH.GL adds later is its name in the address (aion2.th.gl/maps/<name>). Never copy names from other projects' tables.",
      ),
      t.div(
        { className: 'col-lg-12' },
        t.div(
          { className: 'rate-limit-table-wrapper' },
          t.table(
            { className: 'rate-limit-table odyle-maps' },
            t.thead(
              { hidden: () => !maps().length },
              t.tr(
                null,
                t.th(null, 'Map id'),
                t.th({ className: 'col-label' }, 'Name'),
                t.th(null, 'TH.GL map'),
                t.th({ className: 'col-action' }),
              ),
            ),
            t.tbody(
              null,
              () => maps().map(mapRow),
              t.tr(
                { className: 'rate-limit-row' },
                t.td(
                  { colSpan: 99, className: 'col-new-btn' },
                  t.button(
                    {
                      type: 'button',
                      className: 'btn secondary sm full-width',
                      disabled: () => maps().length >= 500,
                      onclick: () => addMap(null),
                    },
                    t.i({ className: 'ri-add-line', ariaHidden: true }),
                    t.span({ className: 'txt' }, 'Add a map'),
                  ),
                ),
              ),
            ),
          ),
        ),
        t.datalist({ id: 'odyle-thgl-maps' }, () => thglMaps().map(m => t.option({ value: m.name }))),
        t.datalist({ id: 'odyle-thgl-places' }, () =>
          [...new Set(thglMaps().flatMap(m => m.places))].map(place => t.option({ value: place })),
        ),
        t.div({ className: 'field-help' }, () =>
          maps().length
            ? number(maps().length) +
              (maps().length === 1 ? ' map' : ' maps') +
              '. Players see a map without a name as its id; one without a TH.GL map has no map to open.'
            : 'Empty: players see map ids instead of names.',
        ),
        // The buttons stay while the list changes (rid), so a click is never lost to a redraw.
        t.div(
          { className: 'field-help', hidden: () => !unnamed().length },
          'Seen in the last 30 days without a name: ',
          () =>
            unnamed().map(seen =>
              t.button(
                {
                  rid: seen,
                  type: 'button',
                  className: 'btn sm secondary transparent',
                  title: () =>
                    number(seen.characters) +
                    (seen.characters === 1 ? ' character, last ' : ' characters, last ') +
                    when(seen.lastAt),
                  onclick: () => addMap(seen.id),
                },
                t.span({ className: 'txt' }, String(seen.id)),
              ),
            ),
        ),
      ),
    ]),
  );
}

export function tasksPage() {
  const { state, load, view } = settingsForm(['taskTemplates']);
  // The Global task list (#38): daily and weekly tasks players add to their checklists in one go.
  const templates = () => state.form.taskTemplates || (state.form.taskTemplates = []);
  function addTemplate() {
    templates().push({ title: '', cadence: 'daily' });
    const at = templates().length - 1;
    setTimeout(() => document.getElementById('odyle-template-' + at + '-title')?.focus());
  }
  const templateRow = (task, i) =>
    t.tr(
      { className: 'rate-limit-row' },
      cell(
        'col-label',
        t.input({
          id: 'odyle-template-' + i + '-title',
          type: 'text',
          required: true,
          maxLength: 60,
          placeholder: 'Task',
          ariaLabel: 'Task',
          value: () => task.title,
          oninput: e => (task.title = e.target.value),
        }),
      ),
      cell(
        'odyle-col-cadence',
        t.select(
          {
            id: 'odyle-template-' + i + '-cadence',
            ariaLabel: 'Cadence',
            onchange: e => (task.cadence = e.target.value),
          },
          ['daily', 'weekly'].map(c => t.option({ value: c, selected: () => task.cadence === c }, capital(c))),
        ),
      ),
      t.td(
        { className: 'col-action' },
        t.button(
          {
            type: 'button',
            className: 'btn sm secondary transparent circle',
            title: 'Remove',
            ariaLabel: () => 'Remove ' + (task.title.trim() || 'this task'),
            onclick: () => templates().splice(i, 1),
          },
          t.i({ className: 'ri-close-line', ariaHidden: true }),
        ),
      ),
    );
  load();
  return layout(
    '#/odyle/tasks',
    null,
    view('Saved the Global task list.', () => [
      section(
        'Global task list',
        'Daily and weekly tasks of the game that players add to their checklists in one go, for their account or one of their characters. Players can still add their own.',
      ),
      t.div(
        { className: 'col-lg-12' },
        t.div(
          { className: 'rate-limit-table-wrapper' },
          t.table(
            { className: 'rate-limit-table odyle-templates' },
            t.thead(
              { hidden: () => !templates().length },
              t.tr(
                null,
                t.th({ className: 'col-label' }, 'Task'),
                t.th(null, 'Cadence'),
                t.th({ className: 'col-action' }),
              ),
            ),
            t.tbody(
              null,
              () => templates().map(templateRow),
              t.tr(
                { className: 'rate-limit-row' },
                t.td(
                  { colSpan: 99, className: 'col-new-btn' },
                  t.button(
                    {
                      type: 'button',
                      className: 'btn secondary sm full-width',
                      disabled: () => templates().length >= 100,
                      onclick: addTemplate,
                    },
                    t.i({ className: 'ri-add-line', ariaHidden: true }),
                    t.span({ className: 'txt' }, 'Add task'),
                  ),
                ),
              ),
            ),
          ),
        ),
        t.div({ className: 'field-help' }, () =>
          templates().length
            ? number(templates().length) +
              (templates().length === 1 ? ' task' : ' tasks') +
              ' on the Global list. It applies to tasks added from now on; tasks players added stay as they are.'
            : 'Empty: players add their own tasks only. Up to 100 tasks, each title once.',
        ),
      ),
    ]),
  );
}

export function fortunePage() {
  const { state, load, view } = settingsForm(['fortune']);
  // The card reading (backend/odyle/fortune.go): the weights of a reading's five positions make 1,
  // and each rarity's loot weight is its share of the wins with nothing owned yet.
  const fortune = () => state.form.fortune || {};
  const decimal = value => {
    const parsed = parseFloat(value);
    return Number.isNaN(parsed) ? null : parsed;
  };
  const positions = [
    ['past', 'Past'],
    ['present', 'Present'],
    ['challenge', 'Challenge'],
    ['advice', 'Advice'],
    ['future', 'Future'],
  ];
  const lootRarities = [
    ['common', 'Common'],
    ['uncommon', 'Uncommon'],
    ['rare', 'Rare'],
    ['epic', 'Epic'],
    ['legendary', 'Legendary'],
  ];
  const weightSum = () => positions.reduce((sum, [key]) => sum + (Number(fortune().weights?.[key]) || 0), 0);
  const lootShare = key => {
    const loot = fortune().loot || {};
    const total = lootRarities.reduce((sum, [k]) => sum + (Number(loot[k]) || 0), 0);
    const weight = Number(loot[key]) || 0;
    return total > 0 && weight > 0 ? Math.round((weight / total) * 1000) / 10 + ' % of the wins' : 'Off';
  };
  load();
  return layout(
    '#/odyle/fortune',
    null,
    giftsPanel(),
    view(
      'Saved the card reading rules.',
      () => [
        section(
          'Card reading',
          'The Wheel of Fortune, the easter egg of the dashboard: a reading lays 5 of the 78 tarot cards, their scores give a chance, and a fate roll decides whether it wins a deck colour the player does not own yet. Readings are earned, never bought; nothing touches Odyle or characters.',
        ),
        field(
          'odyle-fortune-character',
          'Readings a day',
          t.input({
            id: 'odyle-fortune-character',
            type: 'number',
            min: 0,
            max: 10,
            step: 1,
            required: true,
            value: () => fortune().perCharacter ?? '',
            oninput: e => (state.form.fortune = { ...fortune(), perCharacter: integer(e.target.value) }),
          }),
          "Earned once a day by the account's first character the reader reads, not by each one; they carry over. 0 turns them off. Achievements give more.",
        ),
        field(
          'odyle-fortune-multiplier',
          'Chance multiplier',
          t.input({
            id: 'odyle-fortune-multiplier',
            type: 'number',
            min: 0.5,
            max: 2.5,
            step: 0.05,
            required: true,
            value: () => fortune().multiplier ?? '',
            oninput: e => (state.form.fortune = { ...fortune(), multiplier: decimal(e.target.value) }),
          }),
          () =>
            'From 0.5 to 2.5. The chance curve runs from 0 % for the worst cards through 5 % to 40 % for the best; this multiplies it (at most 100 %), so ' +
            (Number(fortune().multiplier) || 0) +
            ' gives 0 % to ' +
            Math.min(100, Math.round((Number(fortune().multiplier) || 0) * 4000) / 100) +
            ' %. 2 by default.',
        ),
        section(
          'Position weights',
          'How much each card of a reading counts, from 0 to 1. Together they make 1 (0.10, 0.20, 0.15, 0.25 and 0.30 by default).',
        ),
        ...positions.map(([key, label]) =>
          field(
            'odyle-fortune-' + key,
            label,
            t.input({
              id: 'odyle-fortune-' + key,
              type: 'number',
              min: 0,
              max: 1,
              step: 0.01,
              required: true,
              value: () => fortune().weights?.[key] ?? '',
              oninput: e =>
                (state.form.fortune = {
                  ...fortune(),
                  weights: { ...fortune().weights, [key]: decimal(e.target.value) },
                }),
            }),
            key === 'future' ? () => 'Together ' + Math.round(weightSum() * 1000) / 1000 + '.' : '',
            2,
          ),
        ),
        section(
          'Loot weights',
          "Each rarity's share of the wins, from 0 to 1000 (0 turns it off), split evenly between its colours. A colour the player owns is never won again: the others share its weight. 50, 30, 15, 4 and 1 by default.",
        ),
        ...lootRarities.map(([key, label]) =>
          field(
            'odyle-fortune-loot-' + key,
            label,
            t.input({
              id: 'odyle-fortune-loot-' + key,
              type: 'number',
              min: 0,
              max: 1000,
              step: 1,
              required: true,
              value: () => fortune().loot?.[key] ?? '',
              oninput: e =>
                (state.form.fortune = { ...fortune(), loot: { ...fortune().loot, [key]: integer(e.target.value) } }),
            }),
            () => lootShare(key),
            2,
          ),
        ),
      ],
      {
        left: () => [
          defaultsButton('Use defaults', () => (state.form = { fortune: copy(state.data.defaults.fortune) })),
        ],
      },
    ),
  );
}
