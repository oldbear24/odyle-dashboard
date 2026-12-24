// A character's entry counts on its row (keysLine), next to its Odyle: the six counts the game
// shows on its character selection, in the same order, each as base + bonus (tickets and keys
// from items). The Windows app reads them from the game (backend/odyle/keys.go). Some belong to
// the server and are the same on every character of the account there: Rooms & characters shows
// those once above the characters (serverCounts), a room on each card. The dialog the line opens
// (countsBody) lists every count with when it last changed, since a character not played keeps
// old counts.
import { t, tn } from './i18n.js';
import { escape as esc, age, regionLabel } from './model.js';
import { icon } from './icons.js';

// The counts the dashboard shows; any other count the server keeps is left out.
const kinds = [
  { name: 'nightmare', icon: 'gate', short: () => t('Nightmare'), long: () => t('Nightmare entries') },
  { name: 'ludra', icon: 'horns', short: () => t('Ludra'), long: () => t('Abyssal Forge: Ludra rewards') },
  { name: 'shugo', icon: 'paw', short: () => t('Shugo'), long: () => t('Shugo Festival keys'), server: true },
  {
    name: 'invasion',
    icon: 'claw',
    short: () => t('Invasion'),
    long: () => t('Dimensional Invasion keys'),
    server: true,
  },
  {
    name: 'daily',
    icon: 'swirl',
    short: () => t('Daily Dungeon'),
    long: () => t('Daily Dungeon entries'),
    server: true,
  },
  {
    name: 'ascension',
    icon: 'eye',
    short: () => t('Ascension'),
    long: () => t('Ascension Trial entries'),
    server: true,
  },
];

const whole = value => Math.max(0, Math.trunc(Number(value) || 0));

// A count as the game shows it: "3+3", or "3" without a bonus.
export function keyText(count) {
  const base = whole(count?.base),
    bonus = whole(count?.bonus);
  return bonus ? `${base}+${bonus}` : `${base}`;
}
const longText = count =>
  whole(count.bonus)
    ? t('{base} + {bonus} from items', { base: whole(count.base), bonus: whole(count.bonus) })
    : String(whole(count.base));

// The counts a character has, in the order shown: [{ name, icon, short, long, server, count }].
export function keysOf(c) {
  const keys = c?.keys;
  if (!keys || typeof keys !== 'object') return [];
  return kinds
    .filter(k => keys[k.name] && typeof keys[k.name] === 'object')
    .map(k => ({ ...k, short: k.short(), long: k.long(), server: Boolean(k.server), count: keys[k.name] }));
}

// One count: its icon and its numbers, the bonus set apart as in the game; with its name when it
// is `named`. The name is there for screen readers either way.
function chip(k, named) {
  const base = whole(k.count.base),
    bonus = whole(k.count.bonus);
  return `<span class="entry-count${base || bonus ? '' : ' is-empty'}">${icon(k.icon)}<span class="${named ? 'entry-name' : 'sr-only'}">${esc(k.short)}</span> <span class="entry-numbers">${base}${bonus ? `<span class="entry-bonus">+${bonus}</span>` : ''}</span></span>`;
}
const hint = (k, now) =>
  t('{label}: {count} · changed {age}', { label: k.long, count: longText(k.count), age: age(k.count.at, now) });

// The line on a character's row, or nothing without counts. own: only the counts of the
// character itself, where its server's stand above the list; named: with the counts' names.
export function keysLine(c, now = Date.now(), { own = false, named = false } = {}) {
  const list = keysOf(c).filter(k => !own || !k.server);
  if (!list.length) return '';
  const name = c.characterName || '',
    title = [t('Entries of {name} as the game last showed them', { name }), ...list.map(k => hint(k, now))].join('\n');
  return `<button class="place-line entries-line" type="button" data-entries="${esc(c.id || '')}" title="${esc(title)}">${list.map(k => chip(k, named)).join('')}</button>`;
}

const serverName = c => [c.server, regionLabel(c.region)].filter(Boolean).join(' ');

// The counts that belong to a server, once for the account's characters there: a line per server
// above the characters. Of characters that differ (none do since the server keeps them once), the
// count shown last wins.
export function serverCounts(characters, now = Date.now()) {
  const servers = new Map();
  for (const c of characters) {
    const shared = keysOf(c).filter(k => k.server);
    if (!c.server || !shared.length) continue;
    const key = c.region + '|' + c.server,
      entry = servers.get(key) || { name: serverName(c), counts: new Map() };
    for (const k of shared) {
      const had = entry.counts.get(k.name);
      if (!had || String(k.count.at) > String(had.count.at)) entry.counts.set(k.name, k);
    }
    servers.set(key, entry);
  }
  const rows = [...servers].map(([key, entry]) => {
    const list = kinds.map(k => entry.counts.get(k.name)).filter(Boolean),
      there = characters.filter(c => c.region + '|' + c.server === key).length;
    return `<div class="server-counts" title="${esc(list.map(k => hint(k, now)).join('\n'))}"><span class="server-counts-name"><strong>${esc(entry.name)}</strong><small>${esc(tn(there, 'shared by your {n} character', 'shared by your {n} characters'))}</small></span><span class="server-counts-list">${list.map(k => chip(k, true)).join('')}</span></div>`;
  });
  return rows.join('');
}

// The dialog's body: every count with its full name and when it changed, the character's own
// apart from its server's.
export function countsBody(c, now = Date.now()) {
  const list = keysOf(c),
    group = (title, counts) =>
      counts.length
        ? `<h3>${esc(title)}</h3><ul class="entry-list">${counts
            .map(
              k =>
                `<li>${icon(k.icon)}<span class="entry-what"><strong>${esc(k.long)}</strong><small>${esc(t('changed {age}', { age: age(k.count.at, now) }))}</small></span><span class="entry-numbers">${whole(k.count.base)}${whole(k.count.bonus) ? `<span class="entry-bonus">+${whole(k.count.bonus)}</span>` : ''}</span></li>`,
            )
            .join('')}</ul>`
        : '';
  return (
    group(
      t('Only {name}', { name: c.characterName || '' }),
      list.filter(k => !k.server),
    ) +
    group(
      t('Shared by every character on {server}', { server: serverName(c) }),
      list.filter(k => k.server),
    ) +
    `<p class="place-note">${esc(t('As the game showed them last. The number after + comes from tickets and keys in items. A character you do not play keeps its last counts.'))}</p>`
  );
}
