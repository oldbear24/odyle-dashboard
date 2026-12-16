// Announcement & switches (#/odyle/controls), Apps & adapters (#/odyle/adapters) and Data retention
// (#/odyle/retention).
const {
  pageLink,
  timestamp,
  number,
  clock,
  when,
  signature,
  integer,
  lines,
  minuteLabel,
  layout,
  toggle,
  field,
  section,
  settingsForm,
} = await import('./odyle.js' + new URL(import.meta.url).search);

// datetime-local inputs hold the browser's local time to the minute; the API takes and answers UTC.
const localInput = value => {
  const at = timestamp(value);
  return Number.isFinite(at) ? new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
};
const fromLocal = value => (value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : '');
export function controlsPage() {
  const { state, load, view, switchField } = settingsForm([
    'announcement',
    'announcementLevel',
    'announcementFrom',
    'announcementUntil',
    'portraitsPaused',
    'remindersPaused',
    'pairingPaused',
    'readerPaused',
  ]);
  // The announcement's schedule as the form holds it, saved or not: shown now, waiting for its
  // start, over, or impossible.
  const shortTime = ms =>
    new Date(ms).toLocaleString([], {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  function timing() {
    const from = timestamp(state.form.announcementFrom),
      until = timestamp(state.form.announcementUntil),
      at = Date.now();
    const end = Number.isFinite(until) ? ' until ' + shortTime(until) : '';
    if (Number.isFinite(from) && Number.isFinite(until) && until <= from)
      return { className: 'txt-danger', text: 'The end must come after the start.' };
    if (Number.isFinite(until) && until <= at)
      return {
        className: 'txt-bold',
        text:
          'Ended ' +
          shortTime(until) +
          ': players no longer see it. Clear the end to show it again, or the message to remove it.',
      };
    if (Number.isFinite(from) && from > at)
      return { className: 'txt-bold', text: 'Scheduled: players see it from ' + shortTime(from) + end + '.' };
    return { className: 'txt-hint', text: 'Players see it now' + end + '.' };
  }
  load();
  return layout(
    '#/odyle/controls',
    null,
    view('Saved the announcement and switches.', () => [
      section(
        'Announcement',
        'A message above every page of the dashboard and on the Windows app card, for example planned maintenance or an update to install. Players see it within about a minute; leave it empty to remove it, or give it a start and an end, and it shows and goes by itself.',
      ),
      field(
        'odyle-announcement',
        'Message',
        t.textarea({
          id: 'odyle-announcement',
          rows: 2,
          maxLength: 300,
          placeholder: 'For example: Server maintenance on Thursday 10:00–11:00 UTC.',
          value: () => state.form.announcement,
          oninput: e => (state.form.announcement = e.target.value),
        }),
        () =>
          'One line of plain text, ' +
          number(state.form.announcement.trim().length) +
          ' of 300 characters. Updated Windows apps show it on their card too.',
        8,
      ),
      field(
        'odyle-announcement-level',
        'Style',
        app.components.select({
          id: 'odyle-announcement-level',
          required: true,
          options: [
            { label: 'Information', value: 'info' },
            { label: 'Warning', value: 'warning' },
          ],
          value: () => state.form.announcementLevel,
          onchange: e => (state.form.announcementLevel = e?.[0]?.value || 'info'),
        }),
        'Warnings stand out in amber.',
      ),
      // The schedule in the browser's local time, to the minute; the server keeps UTC.
      field(
        'odyle-announcement-from',
        'Show from',
        t.input({
          id: 'odyle-announcement-from',
          type: 'datetime-local',
          value: () => localInput(state.form.announcementFrom),
          onchange: e => (state.form.announcementFrom = fromLocal(e.target.value)),
        }),
        'In your time zone. Empty: as soon as it is saved.',
        6,
      ),
      field(
        'odyle-announcement-until',
        'Show until',
        t.input({
          id: 'odyle-announcement-until',
          type: 'datetime-local',
          value: () => localInput(state.form.announcementUntil),
          onchange: e => (state.form.announcementUntil = fromLocal(e.target.value)),
        }),
        'In your time zone. Empty: until you remove it. It goes within a minute of this time.',
        6,
      ),
      t.div({ className: 'col-lg-12' }, () =>
        state.form.announcement.trim()
          ? [
              t.div(
                { className: () => 'alert ' + (state.form.announcementLevel === 'warning' ? 'warning' : 'info') },
                t.i({
                  className: state.form.announcementLevel === 'warning' ? 'ri-alert-line' : 'ri-information-line',
                  ariaHidden: true,
                }),
                t.span({ className: 'txt' }, state.form.announcement.trim().replace(/\s+/g, ' ')),
              ),
              t.div({ className: () => 'txt-sm odyle-timing ' + timing().className }, () => timing().text),
            ]
          : t.div({ className: 'txt-hint txt-sm' }, 'No announcement is shown.'),
      ),
      section(
        'Switches',
        'Pause a part of Odyle without a redeploy, for example while an outside service fails. Background jobs shows what each job did last. The armory and its AI have their switches on their own pages.',
      ),
      switchField(
        'portraitsPaused',
        'Pause portrait refresh',
        'Stops asking PLAYNC for character portraits. New characters get theirs once it runs again.',
        6,
      ),
      switchField(
        'remindersPaused',
        'Pause Discord reminders',
        'No planned run is posted to Discord. Runs that start while paused are not announced afterwards; saving a webhook still posts its test message.',
        6,
      ),
      switchField(
        'pairingPaused',
        'Pause new pairings',
        'The dashboard stops creating connection links and Windows apps cannot pair. PCs already paired keep signing in and reading.',
        6,
      ),
      switchField(
        'readerPaused',
        'Pause packet readers',
        'Paired Windows apps stop reading game packets and close Npcap within about 20 seconds, say so on their card and resume by themselves once this is off. Readings sent meanwhile are refused; apps from before this switch keep capturing, but their readings are refused too.',
        6,
      ),
    ]),
  );
}

export function adaptersPage() {
  // extra is the extra adapter list as typed; form.adapters.extra is the list it saves.
  const text = store({ extra: '', blocked: '' });
  const { state, load, view } = settingsForm(['adapters', 'windowsBlocked'], form => {
    text.extra = form.adapters.extra.join('\n');
    text.blocked = (form.windowsBlocked || []).join('\n');
  });
  const builtIn = () => state.data?.builtInAdapters || [];
  const adapters = next => (state.form.adapters = { ...state.form.adapters, ...next });
  // The adapters readings are stored from once these changes are saved.
  const accepted = () =>
    builtIn()
      .filter(name => !state.form.adapters.disabled.includes(name))
      .concat(state.form.adapters.extra);
  const acceptExtra = name => {
    const extra = [...state.form.adapters.extra, name];
    adapters({ extra });
    text.extra = extra.join('\n');
  };
  const seenRow = s =>
    t.tr(
      { rid: signature(s) + accepted().includes(s.name) },
      t.td({ className: 'txt-code' }, s.name),
      t.td({ className: 'txt-right' }, number(s.accepted)),
      t.td({ className: 'txt-right' }, number(s.rejected)),
      t.td({ className: 'txt-nowrap', title: when(s.lastAt) }, clock(s.lastAt)),
      t.td(
        { className: 'txt-right' },
        accepted().includes(s.name)
          ? t.span({ className: 'label sm success' }, 'Accepted')
          : t.button(
              { type: 'button', className: 'btn sm secondary', onclick: () => acceptExtra(s.name) },
              t.span({ className: 'txt' }, 'Accept'),
            ),
      ),
    );
  load();
  return layout(
    '#/odyle/adapters',
    null,
    view('Saved the adapters and held-back versions.', () => [
      section(
        'Packet adapters',
        'The Windows app names its decoder with every reading, and only readings from accepted adapters are stored. Built-in adapters come with the backend code; accept a new decoder here before the next deploy, or stop one that reads wrong values.',
      ),
      t.div(
        { className: 'col-lg-4' },
        t.div({ className: 'txt-bold m-b-xs' }, 'Built-in adapters'),
        builtIn().map(name =>
          toggle(
            'odyle-adapter-' + name,
            name,
            () => !state.form.adapters.disabled.includes(name),
            checked =>
              adapters({
                disabled: checked
                  ? state.form.adapters.disabled.filter(n => n !== name)
                  : [...state.form.adapters.disabled, name],
              }),
          ),
        ),
        t.div({ className: 'field-help' }, 'Switched off, its readings are refused.'),
        () =>
          (state.data?.locationAdapters || []).length
            ? [
                t.div({ className: 'txt-bold m-t-sm m-b-xs' }, 'Location adapters'),
                ...state.data.locationAdapters.map(name =>
                  toggle(
                    'odyle-adapter-' + name,
                    name,
                    () => !state.form.adapters.disabled.includes(name),
                    checked =>
                      adapters({
                        disabled: checked
                          ? state.form.adapters.disabled.filter(n => n !== name)
                          : [...state.form.adapters.disabled, name],
                      }),
                  ),
                ),
                t.div(
                  { className: 'field-help' },
                  'Switched off, the places apps send for players who share their location are refused.',
                ),
              ]
            : null,
        () =>
          (state.data?.groupAdapters || []).length
            ? [
                t.div({ className: 'txt-bold m-t-sm m-b-xs' }, 'Group adapters'),
                ...state.data.groupAdapters.map(name =>
                  toggle(
                    'odyle-adapter-' + name,
                    name,
                    () => !state.form.adapters.disabled.includes(name),
                    checked =>
                      adapters({
                        disabled: checked
                          ? state.form.adapters.disabled.filter(n => n !== name)
                          : [...state.form.adapters.disabled, name],
                      }),
                  ),
                ),
                t.div(
                  { className: 'field-help' },
                  'Switched off, the party and force ids apps send are refused, and rooms stop putting their players together.',
                ),
              ]
            : null,
        () =>
          (state.data?.pvpAdapters || []).length
            ? [
                t.div({ className: 'txt-bold m-t-sm m-b-xs' }, 'PvP adapters'),
                ...state.data.pvpAdapters.map(name =>
                  toggle(
                    'odyle-adapter-' + name,
                    name,
                    () => !state.form.adapters.disabled.includes(name),
                    checked =>
                      adapters({
                        disabled: checked
                          ? state.form.adapters.disabled.filter(n => n !== name)
                          : [...state.form.adapters.disabled, name],
                      }),
                  ),
                ),
                t.div(
                  { className: 'field-help' },
                  'Switched off, the kills, assists and deaths apps send for players with PvP stats on are refused, and those apps stop reading PvP.',
                ),
              ]
            : null,
        () =>
          (state.data?.teammateAdapters || []).length
            ? [
                t.div({ className: 'txt-bold m-t-sm m-b-xs' }, 'Teammate adapters'),
                ...state.data.teammateAdapters.map(name =>
                  toggle(
                    'odyle-adapter-' + name,
                    name,
                    () => !state.form.adapters.disabled.includes(name),
                    checked =>
                      adapters({
                        disabled: checked
                          ? state.form.adapters.disabled.filter(n => n !== name)
                          : [...state.form.adapters.disabled, name],
                      }),
                  ),
                ),
                t.div(
                  { className: 'field-help' },
                  'Switched off, the names of party and force members apps send for the Armory scout are refused, and those apps stop sending them until they restart.',
                ),
              ]
            : null,
      ),
      field(
        'odyle-adapters-extra',
        'Also accept',
        t.textarea({
          id: 'odyle-adapters-extra',
          rows: 3,
          placeholder: 'One adapter name per line',
          value: () => text.extra,
          oninput: e => {
            text.extra = e.target.value;
            adapters({ extra: lines(e.target.value) });
          },
        }),
        'Letters, digits, dots, dashes and underscores, up to 20 names.',
        8,
      ),
      t.div({ className: 'col-lg-12' }, () =>
        accepted().length
          ? t.p(null, 'Readings are stored from: ', t.span({ className: 'txt-code' }, accepted().join(', ')), '.')
          : t.div({ className: 'alert danger' }, 'Keep at least one adapter accepted, or no reading can be saved.'),
      ),
      t.div(
        { className: 'col-lg-12' },
        t.div({ className: 'txt-bold m-b-xs' }, 'Seen in the latest packets'),
        () =>
          (state.data?.seenAdapters || []).length
            ? t.div(
                { className: 'odyle-table' },
                t.table(
                  null,
                  t.thead(
                    null,
                    t.tr(
                      null,
                      t.th(null, 'Adapter'),
                      t.th({ className: 'txt-right' }, 'Saved'),
                      t.th({ className: 'txt-right' }, 'Rejected'),
                      t.th(null, 'Last'),
                      t.th({ className: 'txt-right' }, ''),
                    ),
                  ),
                  t.tbody(null, () => state.data.seenAdapters.map(seenRow)),
                ),
              )
            : t.div({ className: 'txt-hint txt-sm' }, 'No readings among the latest 200 packets.'),
        t.div(
          { className: 'field-help' },
          'Rejected counts readings refused for any reason, an outdated sequence included.',
        ),
      ),
      section(
        'Windows app updates',
        'Hold back a Windows release that misbehaves. Apps from 0.18.0 never install a held-back version, and an app running one installs the latest release instead, older or not, within a minute. To roll back, hold the bad version here and mark its GitHub release as a pre-release, so the previous one is the latest again (docs/runbook.md).',
      ),
      field(
        'odyle-windows-blocked',
        'Hold back versions',
        t.textarea({
          id: 'odyle-windows-blocked',
          rows: 2,
          placeholder: 'One version per line, for example 0.18.0',
          value: () => text.blocked,
          oninput: e => {
            text.blocked = e.target.value;
            state.form.windowsBlocked = lines(e.target.value);
          },
        }),
        [
          'Versions like 0.18.0, up to 20. Unpaired apps and apps from before 0.18.0 do not know this list. Update all apps now is under ',
          pageLink('#/odyle'),
          '.',
        ],
        8,
      ),
    ]),
  );
}

export function retentionPage() {
  // How many accounts the next clean-up would delete with the period in the form, saved or not.
  const retention = store({ days: null, data: null, failed: '' });
  let counting = 0;
  function countInactive(days) {
    clearTimeout(counting);
    Object.assign(retention, { days, data: null, failed: '' });
    if (!Number.isInteger(days) || days < 30 || days > 3650) return;
    counting = setTimeout(async () => {
      try {
        const data = await app.pb.send('/api/odyle/admin/retention', { query: { days }, requestKey: null });
        if (retention.days === days) retention.data = data;
      } catch (error) {
        if (!error.isAbort && retention.days === days)
          retention.failed = error.message || 'The inactive accounts could not be counted.';
      }
    }, 300);
  }
  const deletion = () => {
    const d = retention.data;
    if (retention.failed) return t.span({ className: 'txt-danger' }, retention.failed);
    if (!d) return null;
    const run = 'the next run at ' + String(d.runAt).slice(11, 16) + ' UTC (' + minuteLabel(d.runAt) + ' here)';
    return t.strong(
      null,
      !d.inactive
        ? 'With this period ' + run + ' would delete no account.'
        : 'With this period ' +
            run +
            ' would delete ' +
            number(d.deleted) +
            (d.deleted === 1 ? ' account' : ' accounts') +
            (d.inactive > d.deleted
              ? ', the first ' +
                number(d.deleted) +
                ' of ' +
                number(d.inactive) +
                ' unused that long; the rest follow on the next nights.'
              : '.'),
    );
  };
  const { state, load, view } = settingsForm(['inactiveAccountDays', 'historyDays', 'locationDays', 'pvpDays'], form =>
    countInactive(form.inactiveAccountDays),
  );
  // A kept period's help: what the expiry job keeps, or the allowed range.
  const kept = (days, before, after) =>
    Number.isInteger(days) && days >= 1 && days <= 3650
      ? before +
        number(days) +
        (days === 1 ? ' day' : ' days') +
        (days % 365 === 0 ? ' (' + number(days / 365) + (days === 365 ? ' year)' : ' years)') : '') +
        after +
        ' The expiry job deletes older ones every five minutes, so a shorter period applies at once.'
      : 'From 1 day to 3,650 days (ten years). 30 by default.';
  load();
  return layout(
    '#/odyle/retention',
    null,
    view('Saved how long data is kept.', () => [
      section('Data retention', 'How long Odyle keeps what it stores, for every player.'),
      field(
        'odyle-inactive',
        'Delete inactive accounts after (days)',
        t.input({
          id: 'odyle-inactive',
          type: 'number',
          min: 0,
          max: 3650,
          step: 1,
          required: true,
          value: () => state.form.inactiveAccountDays ?? '',
          oninput: e => {
            state.form.inactiveAccountDays = integer(e.target.value);
            countInactive(state.form.inactiveAccountDays);
          },
        }),
        () =>
          state.form.inactiveAccountDays
            ? [
                'Every night, accounts that have not used the dashboard or the Windows app for ' +
                  number(state.form.inactiveAccountDays) +
                  ' days are deleted with their characters; rooms they own pass to another player or close. ',
                deletion(),
              ]
            : '0 keeps every account. Set 30 days or more to delete accounts that stopped using Odyle.',
        6,
      ),
      // How long the Odyle history, the places of location sharing and PvP events are kept (1 day to ten years).
      field(
        'odyle-history-days',
        'Keep Odyle history (days)',
        t.input({
          id: 'odyle-history-days',
          type: 'number',
          min: 1,
          max: 3650,
          step: 1,
          required: true,
          value: () => state.form.historyDays ?? '',
          oninput: e => (state.form.historyDays = integer(e.target.value)),
        }),
        () =>
          kept(
            state.form.historyDays,
            "Each change of a character's Odyle is kept for ",
            ', and players can chart and page through all of it. Longer periods take more disk space.',
          ),
        6,
      ),
      field(
        'odyle-location-days',
        'Keep places (days)',
        t.input({
          id: 'odyle-location-days',
          type: 'number',
          min: 1,
          max: 3650,
          step: 1,
          required: true,
          value: () => state.form.locationDays ?? '',
          oninput: e => (state.form.locationDays = integer(e.target.value)),
        }),
        () =>
          kept(
            state.form.locationDays,
            'Each place a player shares with location sharing is kept for ',
            '. Players see the period on their account page; turning sharing off still deletes their places at once.',
          ),
        6,
      ),
      field(
        'odyle-pvp-days',
        'Keep PvP events (days)',
        t.input({
          id: 'odyle-pvp-days',
          type: 'number',
          min: 1,
          max: 3650,
          step: 1,
          required: true,
          value: () => state.form.pvpDays ?? '',
          oninput: e => (state.form.pvpDays = integer(e.target.value)),
        }),
        () =>
          kept(
            state.form.pvpDays,
            'Each kill, assist and death of a player with PvP stats on is kept for ',
            ', with the name of the other player. Players see the period on their account page; turning PvP stats off still deletes their events at once.',
          ),
        6,
      ),
    ]),
  );
}
