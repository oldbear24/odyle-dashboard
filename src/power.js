import { t, tn, locale } from './i18n.js';
import { age, escape as esc, timestamp } from './model.js';
// The combat power the game asks for to enter a dungeon (Season 2, from 16 December 2026): the
// modes of a catalog entry, { name, combatPower } each, kept by superusers, and the characters'
// combat power as the armory last read it from PLAYNC (the snapshot's `powers`; 0 or none: not
// known). It informs the party and stops nobody: PLAYNC's pages follow the game with a delay.

const number = n => n.toLocaleString(locale());
// 171,200 as "171k", rounded down so nobody looks stronger than a mode asks for.
export const shortPower = n => (n >= 1000 ? `${Math.floor(n / 1000)}k` : String(n));
export const modesOf = entry => (Array.isArray(entry?.modes) ? entry.modes.filter(m => m.combatPower > 0) : []);
// The armory reads a played character daily; a combat power older than two days says when it was read.
const old = at => Boolean(at) && Date.now() - timestamp(at) > 2 * 86400000;
const modeName = m => (m.name ? `${m.name} ${number(m.combatPower)}` : number(m.combatPower));

// "combat power Normal 180,000, Hard 220,000", or '' for a dungeon that asks for none.
export function modesText(entry) {
  const modes = modesOf(entry);
  return modes.length ? t('combat power {modes}', { modes: modes.map(modeName).join(', ') }) : '';
}

// What a character's combat power opens in a dungeon: the hardest mode it enters and the next one
// it does not, either null.
export function reach(entry, power) {
  const modes = [...modesOf(entry)].sort((a, b) => a.combatPower - b.combatPower);
  return {
    enters: modes.filter(m => power >= m.combatPower).at(-1) || null,
    next: modes.find(m => power < m.combatPower) || null,
  };
}

// A character's combat power beside its name in a run: "171k", with an arrow down when it is too
// low for every mode and "~171k" when it was read days ago (at), with the number and what it opens
// on hover and for screen readers. '' where the dungeon asks for none or the armory does not know
// the character.
export function powerBadge(entry, power, at = '') {
  if (!modesOf(entry).length || !power) return '';
  const { enters, next } = reach(entry, power),
    words = [
      t('Combat power {n}', { n: number(power) }),
      enters?.name ? t('enough for {mode}', { mode: enters.name }) : enters ? t('enough for this dungeon') : '',
      next ? t('{n} short of {mode}', { n: number(next.combatPower - power), mode: modeName(next) }) : '',
      old(at) ? t('read {age}', { age: age(at) }) : '',
    ].filter(Boolean);
  return ` <b class="power-badge ${enters ? 'is-met' : 'is-short'}" title="${esc(words.join(' · '))}"><span aria-hidden="true">${old(at) ? '~' : ''}${esc(shortPower(power))}${enters ? '' : ' ↓'}</span><span class="sr-only">${esc(words.join(', '))}</span></b>`;
}

// A run's line: each mode with how many of the party's characters meet it, "Combat power: Normal
// 180,000 4/5 · Hard 220,000 2/5 · 1 not known". Without any known the numbers stand alone.
export function powerLine(entry, characters) {
  const modes = modesOf(entry);
  if (!modes.length) return '';
  const known = characters.filter(c => c?.combatPower > 0),
    unknown = characters.length - known.length;
  const parts = modes.map(m => {
    if (!known.length) return `<span class="run-gate">${esc(modeName(m))}</span>`;
    const met = known.filter(c => c.combatPower >= m.combatPower),
      below = known.filter(c => c.combatPower < m.combatPower),
      title = below.length ? t('Below it: {names}', { names: below.map(withPower).join(', ') }) : '';
    return `<span class="run-gate ${met.length === characters.length ? 'is-met' : ''}"${title ? ` title="${esc(title)}"` : ''}>${esc(modeName(m))} <b>${met.length}/${characters.length}</b></span>`;
  });
  if (known.length && unknown) parts.push(esc(tn(unknown, '{n} not known', '{n} not known')));
  return `<small class="run-power">${esc(t('Combat power'))}: ${parts.join(' · ')}</small>`;
}
const withPower = c =>
  `${c.characterName} ${number(c.combatPower)}${old(c.combatPowerAt) ? ` (${age(c.combatPowerAt)})` : ''}`;

// Under the run form, for the dungeon picked: which of the room's characters meet each mode, the
// strongest first, so the planner sees whom it can take before it picks a time.
export function powerPlan(entry, characters) {
  const modes = modesOf(entry);
  if (!modes.length) return '';
  const known = characters.filter(c => c.combatPower > 0).sort((a, b) => b.combatPower - a.combatPower),
    unknown = characters.filter(c => !(c.combatPower > 0));
  const row = (title, count, names, cls = '') =>
    `<div class="power-row ${cls}"><dt>${esc(title)}${count ? ` <b>${esc(count)}</b>` : ''}</dt><dd>${names}</dd></div>`;
  const rows = modes.map(m => {
    const met = known.filter(c => c.combatPower >= m.combatPower);
    return row(
      modeName(m),
      `${met.length}/${characters.length}`,
      met.length ? esc(met.map(withPower).join(', ')) : esc(t('nobody in this room yet')),
      met.length ? 'is-met' : '',
    );
  });
  const below = known.filter(c => modes.every(m => c.combatPower < m.combatPower));
  if (below.length) rows.push(row(t('Too low'), '', esc(below.map(withPower).join(', '))));
  if (unknown.length) rows.push(row(t('Not known'), '', esc(unknown.map(c => c.characterName).join(', '))));
  return `<p class="power-title">${esc(t('Combat power the game asks for, and the characters here that have it'))}</p><dl class="power-rows">${rows.join('')}</dl>`;
}
