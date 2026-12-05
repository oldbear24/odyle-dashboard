// The damage calculator's stats (armory profile tab "Damage", src/calc/view.js): what each stat is,
// how PLAYNC's character pages name it, and a character's stats in layers, each value with where it
// came from. Pure functions, no texts of their own (the view names stats through statLabel).
//
// Percent stats are kept as decimals (Damage Boost 12.5% is 0.125, spec 4): the game layer turns
// PLAYNC's percents into decimals, the view shows and reads them as percents (shown, internal).
//
// Layers (spec 20): game (what the armory's sources add up to: gear, soul binding, stones, sets,
// boards, titles, primary and deity stats; armorystats.js statBreakdown), equipment (the sandbox's
// changes to the gear: a loadout), party (buffs of the party's skills), consumables, temporary
// (self buffs and windows of the rotation) and final. Every layer is a list of entries { stat, value,
// source, note }, so the final value of a stat can name each point's source.
import { statBreakdown } from '../armorystats.js';

// kind: rating (a number compared with the enemy's), flat (added), percent (shown as %, used as a
// decimal). side: player (offence and defence of the character) or enemy (only enemies have it).
// names: PLAYNC's names of the stat (flat lines), percent: PLAYNC's names of its percent lines.
export const statDefs = [
  // Attack
  { key: 'weaponMin', kind: 'flat', group: 'attack' },
  { key: 'weaponMax', kind: 'flat', group: 'attack' },
  { key: 'attack', kind: 'flat', group: 'attack', names: ['Attack'] },
  { key: 'attackIncrease', kind: 'percent', group: 'attack', percent: ['Attack increase', 'Attack'] },
  { key: 'attackBonus', kind: 'flat', group: 'attack', names: ['Attack Bonus'] },
  { key: 'pveAttack', kind: 'flat', group: 'attack', names: ['PvE Attack'] },
  { key: 'bossAttack', kind: 'flat', group: 'attack', names: ['Boss Attack'] },
  { key: 'pvpAttack', kind: 'flat', group: 'attack', names: ['PvP Attack'] },
  { key: 'speciesAttack', kind: 'flat', group: 'attack', names: ['Species Attack'] },
  { key: 'weaponDamageBoost', kind: 'percent', group: 'attack', percent: ['Weapon Damage Boost'] },
  { key: 'powerShardDamage', kind: 'flat', group: 'attack', names: ['Power Shard Damage Bonus'] },
  // Critical
  { key: 'critical', kind: 'rating', group: 'critical', names: ['Critical Hit'] },
  { key: 'criticalIncrease', kind: 'percent', group: 'critical', percent: ['Critical Hit increase'] },
  { key: 'pveCritical', kind: 'rating', group: 'critical', names: ['PvE Critical Hit'] },
  { key: 'pvpCritical', kind: 'rating', group: 'critical', names: ['PvP Critical Hit'] },
  { key: 'frontCritical', kind: 'rating', group: 'critical', names: ['Front Attack Critical Hit'] },
  { key: 'backCritical', kind: 'rating', group: 'critical', names: ['Back Attack Critical Hit'] },
  { key: 'criticalDamageBoost', kind: 'percent', group: 'critical', percent: ['Critical Damage Boost'] },
  // Special hits
  { key: 'perfectChance', kind: 'percent', group: 'special', percent: ['Perfect Chance'] },
  { key: 'doubleChance', kind: 'percent', group: 'special', percent: ['Double Chance'] },
  { key: 'multiHitChance', kind: 'percent', group: 'special', percent: ['Multi-hit Chance', 'Multi-Hit Chance'] },
  // Damage modifiers
  { key: 'damageBoost', kind: 'percent', group: 'modifiers', percent: ['Damage Boost'] },
  { key: 'pveDamageBoost', kind: 'percent', group: 'modifiers', percent: ['PvE Damage Boost'] },
  { key: 'bossDamageBoost', kind: 'percent', group: 'modifiers', percent: ['Boss Damage Boost'] },
  { key: 'pvpDamageBoost', kind: 'percent', group: 'modifiers', percent: ['PvP Damage Boost'] },
  { key: 'speciesDamageBoost', kind: 'percent', group: 'modifiers', percent: ['Species Damage Boost'] },
  { key: 'frontDamageBoost', kind: 'percent', group: 'modifiers', percent: ['Front Attack Damage Boost'] },
  { key: 'backDamageBoost', kind: 'percent', group: 'modifiers', percent: ['Back Attack Damage Boost'] },
  // Accuracy and penetration
  { key: 'accuracy', kind: 'rating', group: 'accuracy', names: ['Accuracy'] },
  { key: 'accuracyBonus', kind: 'rating', group: 'accuracy', names: ['Accuracy Bonus'] },
  { key: 'accuracyIncrease', kind: 'percent', group: 'accuracy', percent: ['Accuracy increase'] },
  { key: 'pveAccuracy', kind: 'rating', group: 'accuracy', names: ['PvE Accuracy'] },
  { key: 'pvpAccuracy', kind: 'rating', group: 'accuracy', names: ['PvP Accuracy'] },
  { key: 'penetration', kind: 'rating', group: 'accuracy', names: ['Penetration'] },
  { key: 'endurancePenetration', kind: 'percent', group: 'accuracy', percent: ['Endurance Penetration'] },
  { key: 'regenerationPenetration', kind: 'percent', group: 'accuracy', percent: ['Regeneration Penetration'] },
  // Speed
  { key: 'combatSpeed', kind: 'percent', group: 'speed', percent: ['Combat Speed'] },
  { key: 'cooldownReduction', kind: 'percent', group: 'speed', percent: ['Cooldown Reduction'] },
  // Defence (the character's, and the same names on enemies)
  { key: 'defense', kind: 'rating', group: 'defence', names: ['Defense'] },
  { key: 'defenseBonus', kind: 'rating', group: 'defence', names: ['Defense Bonus'] },
  { key: 'defenseIncrease', kind: 'percent', group: 'defence', percent: ['Defense increase'] },
  { key: 'pveDefense', kind: 'rating', group: 'defence', names: ['PvE Defense'] },
  { key: 'bossDefense', kind: 'rating', group: 'defence', names: ['Boss Defense'] },
  { key: 'block', kind: 'rating', group: 'defence', names: ['Block'] },
  { key: 'blockIncrease', kind: 'percent', group: 'defence', percent: ['Block increase'] },
  { key: 'evasion', kind: 'rating', group: 'defence', names: ['Evasion'] },
  { key: 'evasionBonus', kind: 'rating', group: 'defence', names: ['Evasion Bonus'] },
  { key: 'evasionIncrease', kind: 'percent', group: 'defence', percent: ['Evasion increase'] },
  { key: 'pveEvasion', kind: 'rating', group: 'defence', names: ['PvE Evasion'] },
  { key: 'criticalResist', kind: 'rating', group: 'defence', names: ['Critical Hit Resist'] },
  { key: 'criticalResistIncrease', kind: 'percent', group: 'defence', percent: ['Critical Hit Resist increase'] },
  { key: 'criticalDamageDefense', kind: 'rating', group: 'defence', names: ['Critical Damage Defense'] },
  { key: 'criticalDamageTolerance', kind: 'percent', group: 'defence', percent: ['Critical Damage Tolerance'] },
  { key: 'perfectResist', kind: 'percent', group: 'defence', percent: ['Perfect Resist'] },
  { key: 'doubleResist', kind: 'percent', group: 'defence', percent: ['Double Resist'] },
  { key: 'multiHitResist', kind: 'percent', group: 'defence', percent: ['Multi-hit Resist', 'Multi-Hit Resist'] },
  { key: 'damageTolerance', kind: 'percent', group: 'defence', percent: ['Damage Tolerance'] },
  { key: 'pveDamageTolerance', kind: 'percent', group: 'defence', percent: ['PvE Damage Tolerance'] },
  { key: 'weaponDamageTolerance', kind: 'percent', group: 'defence', percent: ['Weapon Damage Tolerance'] },
  { key: 'endurance', kind: 'percent', group: 'defence', percent: ['Endurance'] },
  { key: 'hp', kind: 'flat', group: 'defence', names: ['HP'] },
  { key: 'hpIncrease', kind: 'percent', group: 'defence', percent: ['HP increase'] },
];
export const statKeys = statDefs.map(d => d.key);
const defOf = new Map(statDefs.map(d => [d.key, d]));
export const statDef = key => defOf.get(key) || null;
export const isPercent = key => defOf.get(key)?.kind === 'percent';
// The groups in the order the view lists them.
export const statGroupOrder = ['attack', 'critical', 'special', 'modifiers', 'accuracy', 'speed', 'defence'];

// PLAYNC's name of a line (and whether it is a percent) → the calculator's key, or null.
const byName = new Map();
for (const d of statDefs) {
  for (const n of d.names || []) byName.set(`${n.toLowerCase()}|flat`, d.key);
  for (const n of d.percent || []) byName.set(`${n.toLowerCase()}|percent`, d.key);
}
export function statKeyOf(name, percent) {
  return byName.get(`${String(name || '').toLowerCase()}|${percent ? 'percent' : 'flat'}`) || null;
}

const round = n => Math.round(n * 1e6) / 1e6;

// The weapon's attack roll from the main hand's Attack line ("Attack 376 ~ 508 (+146)"): minimum and
// maximum with the enchantment's extra, or null when the profile does not list it.
export function weaponRange(profile) {
  const weapon = (profile?.gear || []).find(g => g.slot === 'MainHand');
  const line = weapon?.detail?.main?.find(l => !l.exceed && l.name === 'Attack' && l.min);
  if (!line) return null;
  const num = text => Number(String(text ?? '').replace(/[,+\s]/g, '')) || 0;
  const extra = num(line.extra);
  return { min: num(line.min) + extra, max: num(line.value) + extra, item: weapon.name };
}

// What the armory's sources give the character, as the game layer: { values: { key: number },
// entries: [{ stat, value, source, note }], unmapped: [{ name, percent, value }] }. Attack leaves
// the weapon's roll out (weaponMin and weaponMax hold it). Lines PLAYNC lists that the calculator has
// no stat for are kept in unmapped, so the view can show them as not used.
export function gameLayer(profile) {
  const { rows } = statBreakdown(profile);
  const values = {},
    entries = [],
    unmapped = [];
  const weapon = weaponRange(profile);
  if (weapon) {
    values.weaponMin = weapon.min;
    values.weaponMax = weapon.max;
    entries.push({ stat: 'weaponMin', value: weapon.min, source: 'game', note: weapon.item });
    entries.push({ stat: 'weaponMax', value: weapon.max, source: 'game', note: weapon.item });
  }
  for (const row of rows) {
    const key = statKeyOf(row.name, row.percent);
    if (!key) {
      unmapped.push({ name: row.name, percent: row.percent, value: row.total.high });
      continue;
    }
    let value = row.total.low;
    if (key === 'attack' && weapon) value = row.total.low - weapon.min;
    else if (row.total.low !== row.total.high && key !== 'attack') value = (row.total.low + row.total.high) / 2;
    const scale = row.percent ? 100 : 1;
    value = round(value / scale);
    values[key] = round((values[key] || 0) + value);
    for (const [source, share] of Object.entries(row.by))
      entries.push({
        stat: key,
        value: round((key === 'attack' && weapon && source === 'gear' ? share.low - weapon.min : share.low) / scale),
        source: 'game',
        note: source,
      });
  }
  return { values, entries, unmapped };
}

// A layer from a list of changes [{ stat, value }] (a loadout's, the party's buffs, …), summed by stat.
export function layerOf(changes, source) {
  const values = {},
    entries = [];
  for (const c of changes || []) {
    if (!defOf.has(c.stat) || !Number.isFinite(Number(c.value))) continue;
    values[c.stat] = round((values[c.stat] || 0) + Number(c.value));
    entries.push({ stat: c.stat, value: Number(c.value), source, note: c.note || '' });
  }
  return { values, entries };
}

export const layerNames = ['game', 'equipment', 'party', 'consumables', 'temporary'];

// The final stats of layers by name ({ game, equipment, … }): { values, by: { key: { layer: value } },
// entries }. A loadout may set a stat outright (overrides: { key: value }, an in-game value the
// reader typed): the override replaces the game layer's value, and the difference shows as the
// equipment layer's "override" entry.
export function combine(layers, overrides = {}) {
  const values = {},
    by = {},
    entries = [];
  for (const name of layerNames) {
    const layer = layers[name];
    if (!layer) continue;
    for (const [key, v] of Object.entries(layer.values || {})) {
      values[key] = round((values[key] || 0) + v);
      (by[key] ||= {})[name] = round((by[key]?.[name] || 0) + v);
    }
    entries.push(...(layer.entries || []));
  }
  for (const [key, v] of Object.entries(overrides || {})) {
    if (!defOf.has(key) || !Number.isFinite(Number(v))) continue;
    const before = by[key]?.game || 0,
      delta = round(Number(v) - before);
    if (!delta) continue;
    values[key] = round((values[key] || 0) + delta);
    (by[key] ||= {}).equipment = round((by[key].equipment || 0) + delta);
    entries.push({ stat: key, value: delta, source: 'equipment', note: 'override' });
  }
  return { values, by, entries };
}

// A stat's value as the view shows it (0.125 → 12.5 for a percent) and as the engine keeps what the
// view read (12.5 → 0.125).
export const shown = (key, value) => round((Number(value) || 0) * (isPercent(key) ? 100 : 1));
export const internal = (key, value) => round((Number(value) || 0) / (isPercent(key) ? 100 : 1));
// A stat of a set of values, 0 when missing.
export const val = (values, key) => Number(values?.[key]) || 0;

// What one item gives, as calculator stats: [{ stat, value }] (a main-hand weapon's roll as
// weaponMin and weaponMax). The same reading as the whole profile's, item by item.
export function itemLines(item) {
  if (!item?.detail) return [];
  const { values } = gameLayer({ gear: [item] });
  return Object.entries(values).map(([stat, value]) => ({ stat, value }));
}

// A loadout's changes to the game layer: its own stat changes and, for each slot it swaps, the new
// item's lines less the worn item's. items: [{ slot, name, lines: [{ stat, value }] }].
export function loadoutChanges(loadout, profile) {
  const out = [...(loadout?.changes || [])];
  for (const swap of loadout?.items || []) {
    const worn = (profile?.gear || []).find(g => g.slot === swap.slot);
    for (const l of itemLines(worn)) out.push({ stat: l.stat, value: -l.value, note: `swap:${swap.slot}` });
    for (const l of swap.lines || []) out.push({ stat: l.stat, value: l.value, note: `swap:${swap.slot}` });
  }
  return out;
}
