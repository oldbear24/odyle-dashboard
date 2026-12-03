// A character's game keys on its row (keysLine), next to its Odyle: the Shugo Festival keys as
// the game shows them (base + bonus, the bonus being keys from items) and the Dimensional
// Invasion keys. The Windows app reads them from the game (backend/odyle/keys.go); the
// tooltip says when each count last changed, since a character not played keeps old counts.
import { t } from './i18n.js';
import { escape as esc, age } from './model.js';
import { icon } from './icons.js';

// The counts the dashboard shows, in this order; any other count the server keeps is left out.
const kinds = [
  { name: 'shugo', short: () => t('Shugo'), long: () => t('Shugo Festival keys') },
  { name: 'invasion', short: () => t('Invasion'), long: () => t('Dimensional Invasion keys') },
];

const whole = value => Math.max(0, Math.trunc(Number(value) || 0));

// A count as the game shows it: "3+3", or "3" without a bonus.
export function keyText(count) {
  const base = whole(count?.base),
    bonus = whole(count?.bonus);
  return bonus ? `${base}+${bonus}` : `${base}`;
}

// The counts a character has, in the order shown: [{ name, short, long, count }].
export function keysOf(c) {
  const keys = c?.keys;
  if (!keys || typeof keys !== 'object') return [];
  return kinds
    .filter(k => keys[k.name] && typeof keys[k.name] === 'object')
    .map(k => ({ name: k.name, short: k.short(), long: k.long(), count: keys[k.name] }));
}

// The line on a character's row, "Shugo 3+3 · Invasion 6", or nothing without counts.
export function keysLine(c, now = Date.now()) {
  const list = keysOf(c);
  if (!list.length) return '';
  const text = list.map(k => `${k.short} ${keyText(k.count)}`).join(' · ');
  const title = [
    t('Keys of {name} as the game last showed them', { name: c.characterName || '' }),
    ...list.map(k =>
      t('{label}: {count} · changed {age}', {
        label: k.long,
        count: whole(k.count.bonus)
          ? t('{base} + {bonus} from items', { base: whole(k.count.base), bonus: whole(k.count.bonus) })
          : String(whole(k.count.base)),
        age: age(k.count.at, now),
      }),
    ),
  ].join('\n');
  return `<span class="place-line keys-line" title="${esc(title)}">${icon('key')}<span class="keys-counts">${esc(text)}</span></span>`;
}
