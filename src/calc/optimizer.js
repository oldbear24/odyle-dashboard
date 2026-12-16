// What to improve (spec 16, 21, 26, 27): the marginal value of each stat for this character, boss,
// party and rotation; boss readiness against a boss's stat targets; two loadouts compared; the
// stat rolls a reader can choose spent best for an objective; and party compositions ranked by what
// their buffs give. Every number comes from model.js score/evaluate; nothing from a tier list.
import { evaluate, score } from './model.js';
import { isPercent, val } from './stats.js';
import { resolve, changes } from './buffs.js';

// The changes spec 26 asks the value of. A percent is a decimal (0.01 = +1 %).
export const marginalSteps = [
  { id: 'attack1', stat: 'attack', value: 1 },
  { id: 'attack5', stat: 'attack', value: 5 },
  { id: 'attack10', stat: 'attack', value: 10 },
  { id: 'attackIncrease', stat: 'attackIncrease', value: 0.01 },
  { id: 'weaponMax', stat: 'weaponMax', value: 1 },
  { id: 'attackBonus', stat: 'attackBonus', value: 1 },
  { id: 'critical10', stat: 'critical', value: 10 },
  { id: 'criticalChance', stat: 'critical', value: 0, chance: 'critical' },
  { id: 'criticalDamageBoost', stat: 'criticalDamageBoost', value: 0.01 },
  { id: 'perfectChance', stat: 'perfectChance', value: 0.01 },
  { id: 'doubleChance', stat: 'doubleChance', value: 0.01 },
  { id: 'multiHitChance', stat: 'multiHitChance', value: 0.01 },
  { id: 'damageBoost', stat: 'damageBoost', value: 0.01 },
  { id: 'weaponDamageBoost', stat: 'weaponDamageBoost', value: 0.01 },
  { id: 'penetration100', stat: 'penetration', value: 100 },
  { id: 'combatSpeed', stat: 'combatSpeed', value: 0.01 },
  { id: 'accuracy10', stat: 'accuracy', value: 10 },
];

// How many Critical Hit points raise the critical chance by `step` (bisection), or null when the
// chance cannot rise that far (capped).
export function criticalForChance(sheet, catalog, step = 0.01) {
  const at = points =>
    evaluate(sheet, catalog, { extra: [{ stat: 'critical', value: points }], damage: false }).ctx.chances.critical;
  const base = at(0),
    goal = base + step;
  let high = 50;
  while (at(high) < goal && high < 1e6) high *= 2;
  if (at(high) < goal) return null;
  let low = 0;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (at(mid) < goal) low = mid;
    else high = mid;
  }
  return high;
}

// The value of each step: { id, stat, value, gain, percent } with gain the score's change and
// percent its share of the score. The critical chance step names the points it took (null: capped).
export function marginalValues(sheet, catalog, steps = marginalSteps) {
  const base = score(sheet, catalog).value;
  return steps.map(s => {
    let value = s.value;
    if (s.chance === 'critical') {
      value = criticalForChance(sheet, catalog);
      if (value === null) return { ...s, value: null, gain: 0, percent: 0, capped: true };
    }
    const now = score(sheet, catalog, { extra: [{ stat: s.stat, value }] }).value;
    return { ...s, value, gain: now - base, percent: base ? (now - base) / base : 0 };
  });
}

// Boss readiness (spec 16): each stat target of the enemy against the character's total of it.
// state: met (at or above), close (within `near` of it), short (further below) or unknown (no target).
// gain: what closing the gap would add to the score (0 when it would add nothing, as when capped).
export const readinessStats = [
  { id: 'accuracy', target: 'accuracyTarget', total: ev => ev.ctx.accuracy.value },
  { id: 'critical', target: 'criticalTarget', total: ev => ev.ctx.critical.value },
];
export function readiness(sheet, catalog, near = 0.05) {
  const ev = evaluate(sheet, catalog),
    base = score(sheet, catalog).value;
  return readinessStats.map(r => {
    const target = Number(sheet.enemy?.[r.target]) || 0,
      current = r.total(ev);
    if (!target) return { id: r.id, current, target: null, state: 'unknown', missing: 0, gain: 0 };
    const missing = Math.max(0, target - current);
    const state = !missing ? 'met' : missing <= target * near ? 'close' : 'short';
    // Closing the gap: the rating's own stat raised by what is missing (its increase would raise it more).
    const gain = missing ? score(sheet, catalog, { extra: [{ stat: r.id, value: missing }] }).value - base : 0;
    return {
      id: r.id,
      current,
      target,
      state,
      missing,
      gain,
      percent: base ? gain / base : 0,
      parts: ev.ctx[r.id].parts,
    };
  });
}

// Two loadouts against each other (spec 5, 26): each one's score and expected damage, and the
// difference (b − a). loadouts: [a, b], each a sheet.loadout.
export function compareLoadouts(sheet, catalog, a, b) {
  const one = l => {
    const s = { ...sheet, loadout: l };
    const ev = evaluate(s, catalog),
      sc = score(s, catalog);
    return { score: sc.value, kind: sc.kind, damage: ev.damage, stats: ev.values };
  };
  const left = one(a),
    right = one(b);
  return {
    a: left,
    b: right,
    difference: right.score - left.score,
    percent: left.score ? (right.score - left.score) / left.score : 0,
    contributions: Object.fromEntries(
      Object.keys(left.damage.contributionsCast).map(k => [
        k,
        right.damage.contributionsCast[k] - left.damage.contributionsCast[k],
      ]),
    ),
    stats: [...new Set([...Object.keys(left.stats), ...Object.keys(right.stats)])]
      .map(k => ({ stat: k, a: val(left.stats, k), b: val(right.stats, k) }))
      .filter(r => r.a !== r.b),
  };
}

// The build optimizer (spec 27). slots: [{ id, name, options: [{ stat, value, label }] }], each slot
// takes one option (a manastone slot, a soul binding line). objective: 'theoretical' (buffs always
// up), 'sustained' (realistic uptime), 'boss' (the enemy as set), 'minimum' (reach the targets with
// the fewest slots, then stop) or 'balanced' (reach the targets, then the most damage).
// thresholds: { accuracy, critical } the reader wants at least (on top of the enemy's targets).
// Greedy: each round fills the slot and option that add the most, a target missing first where the
// objective asks for it. Answers { picks: [{ slot, option, gain, reason }], before, after, met }.
export function optimizeBuild(sheet, catalog, slots, objective = 'balanced', thresholds = {}) {
  const mode = objective === 'theoretical' ? 'full' : objective === 'sustained' ? 'realistic' : undefined;
  const targets = {
    accuracy: Math.max(Number(thresholds.accuracy) || 0, Number(sheet.enemy?.accuracyTarget) || 0),
    critical: Math.max(Number(thresholds.critical) || 0, Number(sheet.enemy?.criticalTarget) || 0),
  };
  const useTargets = objective === 'minimum' || objective === 'balanced' || objective === 'boss';
  const chosen = [];
  const extra = () => chosen.map(c => ({ stat: c.option.stat, value: c.option.value }));
  const evalWith = more => {
    const ev = evaluate(sheet, catalog, { extra: [...extra(), ...more], mode, damage: false });
    return {
      score: score(sheet, catalog, { extra: [...extra(), ...more], mode }).value,
      accuracy: ev.ctx.accuracy.value,
      critical: ev.ctx.critical.value,
    };
  };
  const before = evalWith([]);
  const missingOf = e => Object.entries(targets).reduce((n, [k, t]) => n + (t ? Math.max(0, t - e[k]) / t : 0), 0);
  const open = new Set((slots || []).map(s => s.id));
  // Slots that take the same options are tried once a round: the first of them still open.
  const kindOf = new Map((slots || []).map(s => [s.id, JSON.stringify((s.options || []).map(o => [o.stat, o.value]))]));
  for (let round = 0; round < (slots || []).length; round++) {
    const now = evalWith([]),
      missing = useTargets ? missingOf(now) : 0;
    if (objective === 'minimum' && !missing) break;
    let best = null;
    const tried = new Set();
    for (const slot of slots) {
      if (!open.has(slot.id) || tried.has(kindOf.get(slot.id))) continue;
      tried.add(kindOf.get(slot.id));
      for (const option of slot.options || []) {
        const e = evalWith([{ stat: option.stat, value: option.value }]);
        const closes = missing ? missing - missingOf(e) : 0;
        const key = [closes, e.score - now.score];
        if (!best || key[0] > best.key[0] + 1e-12 || (Math.abs(key[0] - best.key[0]) <= 1e-12 && key[1] > best.key[1]))
          best = { slot, option, key, e };
      }
    }
    if (!best) break;
    if (objective !== 'minimum' && best.key[0] <= 0 && best.key[1] <= 0) break;
    open.delete(best.slot.id);
    chosen.push({
      slot: best.slot.id,
      option: best.option,
      gain: best.key[1],
      reason: best.key[0] > 0 ? 'target' : 'damage',
    });
  }
  const after = evalWith([]);
  return {
    picks: chosen,
    before,
    after,
    targets,
    met: Object.fromEntries(Object.entries(targets).map(([k, t]) => [k, !t || after[k] >= t])),
  };
}

// Recommendations for the dashboard (spec 16, 27): the stat targets missing that cost damage, then
// the marginal steps by gain; each with the numbers that back it.
export function recommendations(sheet, catalog, limit = 5) {
  const ready = readiness(sheet, catalog).filter(r => r.state === 'short' || r.state === 'close');
  const steps = marginalValues(sheet, catalog)
    .filter(m => m.gain > 0)
    .sort((a, b) => b.percent - a.percent);
  const out = [];
  for (const r of ready)
    out.push({
      kind: r.gain > 0 ? 'fix' : 'no-effect',
      stat: r.id,
      missing: r.missing,
      gain: r.gain,
      percent: r.percent,
    });
  for (const m of steps.slice(0, limit)) out.push({ kind: 'step', ...m });
  return out;
}

// A party's buffs for the character (spec 21): what each composition's buffs give, which overlap
// and what stacking loses. classes: the classes to pick from; size: the party's size with the
// character; fixed: member classes that must be in; maxSame: how many of one class at most;
// required: classes that must be in (as fixed); buffsOf(class) → buff ids that class brings.
// Answers the compositions by score, best first: [{ classes, score, gain, percent, buffs, dropped }].
export function rankParties(sheet, catalog, { classes, size = 5, fixed = [], maxSame = 2, buffsOf, limit = 10 }) {
  const slots = Math.max(0, size - 1 - fixed.length);
  const combos = [];
  const pick = (start, list) => {
    if (list.length === slots) return combos.push(list.slice());
    for (let i = start; i < classes.length; i++) {
      const c = classes[i];
      if ([...fixed, ...list].filter(x => x === c).length >= maxSame) continue;
      list.push(c);
      pick(i, list);
      list.pop();
      // Ten players of nine classes, two of one at most, are 3139 compositions.
      if (combos.length > 4000) return;
    }
  };
  pick(0, []);
  const alone = score({ ...sheet, party: { ...sheet.party, members: [] } }, catalog).value;
  const ranked = combos.map(extraClasses => {
    const members = [...fixed, ...extraClasses].map((c, i) => ({ id: `m${i + 1}`, class: c, buffs: buffsOf(c) }));
    const s = { ...sheet, party: { ...sheet.party, members } };
    const value = score(s, catalog).value;
    const enabled = members.flatMap(m =>
      m.buffs.filter(id => catalog.buffs[id]).map(id => ({ buff: catalog.buffs[id], from: m.id })),
    );
    const r = resolve(enabled, sheet.party?.rules, sheet.party?.uptimeMode);
    return {
      classes: members.map(m => m.class),
      score: value,
      gain: value - alone,
      percent: alone ? (value - alone) / alone : 0,
      buffs: r.active.map(a => a.buff.id),
      debuffs: changes(r.active).enemy.length,
      dropped: r.dropped.map(d => ({ id: d.buff.id, reason: d.reason, by: d.by })),
    };
  });
  ranked.sort((a, b) => b.score - a.score);
  return { alone, compositions: ranked.slice(0, limit), tried: combos.length };
}

// A stat step written for a reader: "+1 %" for percents, "+10" for others.
export const stepText = (stat, value) =>
  isPercent(stat) ? `+${Math.round(value * 10000) / 100} %` : `+${Math.round(value * 100) / 100}`;
