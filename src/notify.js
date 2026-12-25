import { t, locale } from './i18n.js';
import { timestamp } from './model.js';
import { membershipWhen } from './membership.js';

// The account's notification settings (backend notifications.go): which notifications,
// where, and quiet hours in the account's time zone. Every browser and Windows app follows
// them; only the permission to show notifications belongs to each browser.
export const defaultNotifications = {
  channels: { tray: true, browser: true, push: true, discord: false },
  leadMinutes: [15],
  kinds: { runs: true, cap: false, tasks: true, ready: true, membership: true, short: false, entries: false },
  capTicks: 1,
  quiet: { from: '', to: '', timeZone: '' },
  // The alerts a player chooses (backend playeralerts.go): characters and the dungeons they are
  // watched for, and how many hours before the weekly reset unused entries are told of.
  affordable: [],
  entryHours: 24,
  saved: false,
};
export const entryHourChoices = [3, 12, 24, 48];
// How many regeneration ticks before the cap a cap alert comes (0: when the pool is full).
export const capTickChoices = [
  [0, 'when it is full'],
  [1, 'one tick before'],
  [2, 'two ticks before'],
  [4, 'four ticks before'],
];
// Reminder times offered on the account page; a saved time outside them is offered too.
export const leadChoices = [5, 15, 30, 60, 120, 1440];
export const leadLabel = minutes => (minutes % 60 ? t('{n} min', { n: minutes }) : t('{n} h', { n: minutes / 60 }));
export const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

// Whether a moment falls in the quiet hours (a span over midnight wraps).
export function quietAt(settings, at) {
  const { from, to, timeZone } = settings?.quiet || {};
  if (!from || !to) return false;
  let clock;
  try {
    clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
      new Date(at),
    );
  } catch {
    return false;
  }
  const minutes = text => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
  const now = minutes(clock),
    start = minutes(from),
    end = minutes(to);
  return start < end ? now >= start && now < end : now >= start || now < end;
}

// A cap alert of the odyle-cap-alerts job (backend capalerts.go) as a notification: soon (with
// when the natural pool is full) or full, for a settled cap or one that may be larger.
export function capAlertText(alert) {
  const when = alert.at
    ? new Date(alert.at).toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' })
    : '';
  const values = { name: alert.characterName, when, tick: alert.tick, cap: Number(alert.cap).toLocaleString(locale()) };
  // The membership ends first: the pool is full at the cap after it.
  if (alert.state === 'soon' && alert.membershipUntil)
    return {
      title: t('{name} caps soon', values),
      body: t(
        'Its natural pool is full ≈ {when}: by then your membership ends and the cap is {cap}. Each tick of {tick} after that is lost.',
        values,
      ),
    };
  if (alert.state === 'soon')
    return {
      title: t('{name} caps soon', values),
      body: alert.settled
        ? t('Its natural pool is full ≈ {when}; each tick of {tick} after that is lost.', values)
        : t('Its natural pool reaches {cap} ≈ {when}, full if that is its cap.', values),
    };
  return {
    title: t('{name} is losing Odyle', values),
    body: alert.settled
      ? t('Its natural pool is full: each tick of {tick} is lost until you spend some.', values)
      : t('Its natural pool is at {cap}: if that is its cap, each tick of {tick} is lost.', values),
  };
}
// The alerts a player chooses (backend playeralerts.go), worded as its pushes are (pushsend.go) but
// with local times. A character has enough for dungeons, read from the game or estimated.
export function affordAlertText(alert) {
  const values = {
    name: alert.characterName,
    value: Number(alert.value).toLocaleString(locale()),
    dungeons: alert.dungeons.map(d => `${d.name} (${d.cost})`).join(', '),
  };
  return {
    title: t('{name} has enough Odyle', values),
    body: alert.estimate
      ? t('An estimate: about {value} Odyle now, enough for: {dungeons}.', values)
      : t('{value} Odyle now, enough for: {dungeons}.', values),
  };
}
// The player's character for a run is forecast to be short at its start.
export function shortAlertText(alert) {
  const values = { ...alert, name: alert.characterName, when: membershipWhen(timestamp(alert.startsAt)) };
  return {
    title: t('{name} may be short for {dungeon}', values),
    body: [
      t('An estimate for the start {when}: about {missing} Odyle missing ({expected} of {cost}) · {room}.', values),
      alert.membershipUntil &&
        t('Your membership ends before it, so this counts with the cap of {cap} from then on.', values),
    ]
      .filter(Boolean)
      .join(' '),
  };
}
// Weekly entries left on a server before the reset; beyond six counts only how many more.
// The entries go by the game's names, in Czech too, as on the server (data/locales.json).
const entriesNamed = 6,
  entryNames = { daily: 'Daily Dungeon', ascension: 'Ascension Trial', ludra: 'Ludra' };
export function entryAlertText(alert) {
  const named = alert.entries
      .slice(0, entriesNamed)
      .map(e => `${entryNames[e.name] ?? e.name} ${e.left}${e.characterName ? ` (${e.characterName})` : ''}`),
    more = alert.entries.length - named.length;
  if (more > 0) named.push('+' + more);
  return {
    title: t('{server}: unused entries, reset {when}', {
      server: alert.server,
      when: membershipWhen(timestamp(alert.resetAt)),
    }),
    body: t(
      'Left as the game last showed them: {entries}. They are lost at the weekly reset; tickets from items stay.',
      { entries: named.join(', ') },
    ),
  };
}
// The run reminders due now: for each run not started yet, the smallest reminder time it is
// within, unless that one was shown. `marks` are the keys to remember, every time it is
// within, so opening the page 10 minutes before a run reminds once, not for 2 h and 15 min.
export function dueReminders(runs, now, leads, done) {
  const out = [];
  for (const r of runs) {
    const at = timestamp(r.startsAt),
      left = at - now,
      within = leads.filter(lead => left <= lead * 60000);
    if (!(left > 0) || !within.length) continue;
    const key = lead => r.id + '@' + r.startsAt + '@' + lead,
      lead = Math.min(...within);
    if (!done[key(lead)]) out.push({ run: r, at, lead, key: key(lead), marks: within.map(key) });
  }
  return out;
}
// "Edge on Windows", "Chrome on Android": how the account page names a device by its browser's user agent.
export function deviceName(ua) {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Chrome\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : 'Browser';
  const system = /Android/.test(ua)
    ? 'Android'
    : /iPhone/.test(ua)
      ? 'iPhone'
      : /iPad/.test(ua)
        ? 'iPad'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X/.test(ua)
            ? 'macOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : '';
  return system ? browser + ' on ' + system : browser;
}
