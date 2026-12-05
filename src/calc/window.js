// The character window (the calculator's main input since 2.6.0): the values a player reads off the
// game's own character window, typed in. They are the base layer every section works from, in
// place of what PLAYNC's character pages add up, which do not always match the game. A character
// loaded from the armory starts from PLAYNC's values turned into what the window would show; each
// value typed replaces its PLAYNC value and stays when the profile is fetched again. Pure.
//
// The window's Attack is a total: the weapon's average roll, flat Attack and Attack Bonus, times
// (1 + Attack increase) (research panel-attack, KR and TW). The engine keeps the weapon's roll
// apart (its spread, perfect hits), so the layer takes the average roll and Attack increase back
// out: attack = Attack / (1 + Attack increase) − (minimum + maximum) / 2. Critical Hit and Accuracy
// are totals too, their increases already in them.
import { gameLayer } from './stats.js';

// The fields of the window form, by group, in the game's names (stats.js statLabel). total: the
// window shows the stat with its bonus and increase in it.
export const windowFields = [
  {
    group: 'attack',
    keys: ['attack', 'weaponMin', 'weaponMax', 'attackIncrease', 'weaponDamageBoost', 'pveAttack', 'bossAttack'],
  },
  { group: 'critical', keys: ['critical', 'pveCritical', 'criticalDamageBoost'] },
  { group: 'special', keys: ['perfectChance', 'doubleChance', 'multiHitChance'] },
  {
    group: 'modifiers',
    keys: ['damageBoost', 'pveDamageBoost', 'bossDamageBoost', 'frontDamageBoost', 'backDamageBoost'],
  },
  { group: 'accuracy', keys: ['accuracy', 'pveAccuracy', 'penetration'] },
  { group: 'speed', keys: ['combatSpeed', 'cooldownReduction'] },
  {
    group: 'more',
    keys: [
      'pvpAttack',
      'speciesAttack',
      'pvpCritical',
      'frontCritical',
      'backCritical',
      'pvpDamageBoost',
      'speciesDamageBoost',
      'pvpAccuracy',
      'powerShardDamage',
      'endurancePenetration',
    ],
  },
];
export const windowKeys = windowFields.flatMap(g => g.keys);
const windowSet = new Set(windowKeys);
export const isWindowKey = key => windowSet.has(key);
// Stats the window shows as totals: their bonus and increase are in them already.
export const totals = new Set(['attack', 'critical', 'accuracy']);

const round = n => Math.round(n * 1e6) / 1e6;
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

// A window as PLAYNC's profile would fill it: { key: value }, percents as decimals.
export function windowFromProfile(profile) {
  const g = gameLayer(profile).values;
  const v = k => num(g[k]);
  const out = {};
  const min = v('weaponMin'),
    max = Math.max(min, v('weaponMax')),
    increase = v('attackIncrease');
  if (min || max) Object.assign(out, { weaponMin: min, weaponMax: max });
  const attack = ((min + max) / 2 + v('attack') + v('attackBonus')) * (1 + increase);
  if (attack) out.attack = Math.round(attack);
  if (increase) out.attackIncrease = increase;
  const critical = v('critical') * (1 + v('criticalIncrease'));
  if (critical) out.critical = Math.round(critical);
  const accuracy = (v('accuracy') + v('accuracyBonus')) * (1 + v('accuracyIncrease'));
  if (accuracy) out.accuracy = Math.round(accuracy);
  for (const k of windowKeys)
    if (!(k in out) && !totals.has(k) && !['weaponMin', 'weaponMax', 'attackIncrease'].includes(k) && v(k))
      out[k] = round(v(k));
  return out;
}

// The window's values with PLAYNC's under them: typed values win, the others come from PLAYNC
// (values: the sheet's window values, typed: the keys the player typed).
export function windowUpdate(window, fromProfile) {
  const typed = new Set(window?.typed || []);
  const values = {};
  for (const [k, x] of Object.entries(window?.values || {})) if (typed.has(k)) values[k] = x;
  for (const [k, x] of Object.entries(fromProfile || {})) if (!typed.has(k)) values[k] = x;
  return { values, typed: [...typed].filter(k => k in values) };
}

// The window as the engine's base layer (stats.js gameLayer's shape): { values, entries, unmapped,
// split } with entries noted 'window' (typed) or 'plaync'. split: how the window's Attack divides
// ({ total, weapon, flat, increase, low }: low when the Attack typed is below the weapon's average
// roll with Attack increase, which the game would not show).
export function windowLayer(window) {
  const w = window?.values || {},
    typed = new Set(window?.typed || []);
  const values = {},
    entries = [];
  const from = k => (typed.has(k) ? 'window' : 'plaync');
  const put = (stat, value, note) => {
    if (!value) return;
    values[stat] = round(value);
    entries.push({ stat, value: round(value), source: 'game', note });
  };
  const min = num(w.weaponMin),
    max = Math.max(min, num(w.weaponMax)),
    increase = num(w.attackIncrease),
    total = num(w.attack);
  put('weaponMin', min, from('weaponMin'));
  put('weaponMax', max, from('weaponMax'));
  put('attackIncrease', increase, from('attackIncrease'));
  const flat = total ? total / (1 + increase) - (min + max) / 2 : 0;
  put('attack', Math.max(0, flat), from('attack'));
  for (const k of windowKeys)
    if (!['attack', 'weaponMin', 'weaponMax', 'attackIncrease'].includes(k)) put(k, num(w[k]), from(k));
  return {
    values,
    entries,
    unmapped: [],
    split: total ? { total, weapon: (min + max) / 2, flat: Math.max(0, flat), increase, low: flat < 0 } : null,
  };
}
