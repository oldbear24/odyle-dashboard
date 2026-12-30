// The damage calculator's engine (spec 22–24): a skill hit in stages, each through its formula as
// configured (formulas.js), with every intermediate value kept; its expected damage from the
// probabilities of each outcome; and a seeded simulation of many casts that uses the very same
// stages. Pure functions; no texts (the view names the stages).
//
// ctx = context({ stats, enemy, skill, situation, config }):
//   stats      the character's final stats (stats.js combine().values; percents as decimals)
//   enemy      the enemy's stats after debuffs ({ defense, evasion, block, criticalResist,
//              criticalDamageTolerance, criticalDamageDefense, perfectResist, doubleResist,
//              multiHitResist, damageTolerance, pveDamageTolerance, weaponDamageTolerance, damageTaken,
//              accuracyTarget }), each missing one 0
//   skill      { coefficient, flat, hits, canCrit, canPerfect, canDouble, canMultiHit, pvpScale } per natural hit
//   situation  { pvp, boss, species, position: 'front' | 'back' | 'side' }
//   config     formulas.js config ({ variants, params, stacking })
import { configured, modifierDefs } from './formulas.js';
import { val } from './stats.js';
import { rng } from './random.js';

const clamp01 = n => Math.min(1, Math.max(0, n));
export const defaultSituation = () => ({ pvp: false, boss: true, species: false, position: 'back' });
export const defaultSkill = () => ({
  coefficient: 1,
  flat: 0,
  hits: 1,
  canCrit: true,
  canPerfect: true,
  canDouble: true,
  canMultiHit: true,
  pvpScale: 1,
});

// A rating's total (Accuracy, Critical Hit, …) through the rating-total formula: { value, parts }.
function rating(s, situation, config, key, { bonus, increase, pve, pvp, front, back } = {}) {
  const f = configured(config, 'rating-total');
  const situational =
    (situation.pvp ? val(s, pvp) : val(s, pve)) +
    (situation.position === 'front' ? val(s, front) : 0) +
    (situation.position === 'back' ? val(s, back) : 0);
  const parts = { stat: val(s, key), bonus: val(s, bonus), increase: val(s, increase), situational };
  return { value: f.variant.fn(parts, f.params), parts, formula: f.id, variant: f.variantId };
}

// Everything a hit needs that does not change from hit to hit: the formulas as configured, the
// character's ratings, the enemy's values, the chances of each outcome and the damage multiplier.
export function context({ stats = {}, enemy = {}, skill = {}, situation = {}, config = {} } = {}) {
  const s = stats,
    e = enemy,
    sit = { ...defaultSituation(), ...situation },
    sk = { ...defaultSkill(), ...skill };
  // A skill whose PvE and PvP damage the patches changed apart deals a share of its tooltip in PvP.
  if (sit.pvp) {
    const share = Number.isFinite(Number(sk.pvpScale)) ? Number(sk.pvpScale) : 1;
    sk.coefficient *= share;
    sk.flat *= share;
  }
  const f = id => configured(config, id);
  const formulas = {
    roll: f('weapon-roll'),
    attack: f('attack'),
    skill: f('skill-damage'),
    defense: f('defense'),
    hit: f('hit-chance'),
    block: f('block-chance'),
    critical: f('critical-chance'),
    criticalDamage: f('critical-damage'),
    perfect: f('perfect'),
    double: f('double'),
    multi: f('multi-hit'),
    modifiers: f('damage-modifiers'),
    pvp: f('pvp-damage'),
    procs: f('procs'),
  };
  const accuracy = rating(s, sit, config, 'accuracy', {
    bonus: 'accuracyBonus',
    increase: 'accuracyIncrease',
    pve: 'pveAccuracy',
    pvp: 'pvpAccuracy',
  });
  const critical = rating(s, sit, config, 'critical', {
    increase: 'criticalIncrease',
    pve: 'pveCritical',
    pvp: 'pvpCritical',
    front: 'frontCritical',
    back: 'backCritical',
  });
  const situational = sit.pvp
    ? val(s, 'pvpAttack')
    : val(s, 'pveAttack') + (sit.boss ? val(s, 'bossAttack') : 0) + (sit.species ? val(s, 'speciesAttack') : 0);
  const attackInputs = {
    attack: val(s, 'attack'),
    weaponDamageBoost: val(s, 'weaponDamageBoost') - val(e, 'weaponDamageTolerance'),
    powerShard: val(s, 'powerShardDamage'),
    attackBonus: val(s, 'attackBonus'),
    attackIncrease: val(s, 'attackIncrease'),
    situational,
  };
  const weapon = { min: val(s, 'weaponMin'), max: Math.max(val(s, 'weaponMin'), val(s, 'weaponMax')) };
  // Chances of each outcome.
  const hitChance = clamp01(
    formulas.hit.variant.fn({ accuracy: accuracy.value, evasion: val(e, 'evasion') }, formulas.hit.params),
  );
  // Hits from behind are never parried (unless the reader says they are).
  const blockChance =
    sit.position === 'back' && !formulas.block.params.fromBehind
      ? 0
      : clamp01(
          formulas.block.variant.fn(
            { accuracy: accuracy.value, block: val(e, 'block'), target: val(e, 'accuracyTarget') },
            formulas.block.params,
          ),
        );
  const critChance = sk.canCrit
    ? clamp01(
        formulas.critical.variant.fn(
          { critical: critical.value, resist: val(e, 'criticalResist') },
          formulas.critical.params,
        ),
      )
    : 0;
  const critMultiplier = formulas.criticalDamage.variant.fn(
    {
      boost: val(s, 'criticalDamageBoost'),
      pvp: sit.pvp,
      tolerance: val(e, 'criticalDamageTolerance'),
      defense: val(e, 'criticalDamageDefense'),
    },
    formulas.criticalDamage.params,
  );
  const perfectChance = sk.canPerfect ? clamp01(val(s, 'perfectChance') - val(e, 'perfectResist')) : 0;
  const doubleChance = sk.canDouble ? clamp01(val(s, 'doubleChance') - val(e, 'doubleResist')) : 0;
  const doubleMultiplier = formulas.double.variant.fn({ pvp: sit.pvp }, formulas.double.params);
  const multiChance = sk.canMultiHit
    ? clamp01(val(s, 'multiHitChance') + formulas.multi.params.base - val(e, 'multiHitResist'))
    : 0;
  const multiProbs = formulas.multi.variant.fn({ chance: multiChance }, formulas.multi.params).map(clamp01);
  const multiBonus = [0, 1, 2, 3, 4].map(k => (k ? formulas.multi.params['extra' + k] : 0));
  // Damage modifiers by stacking group.
  const groups = new Map(),
    modifierParts = [];
  for (const m of modifierDefs) {
    if (!m.when(sit)) continue;
    const v = m.sign * val(m.enemy ? e : s, m.stat);
    if (!v) continue;
    const group = config?.stacking?.[m.id] || 'damage';
    groups.set(group, (groups.get(group) || 0) + v);
    modifierParts.push({ id: m.id, value: v, group });
  }
  const multiplier = formulas.modifiers.variant.fn({ groups: [...groups.values()] }, formulas.modifiers.params);
  return {
    stats: s,
    enemy: e,
    skill: sk,
    situation: sit,
    config,
    formulas,
    accuracy,
    critical,
    attackInputs,
    weapon,
    chances: {
      hit: hitChance,
      block: blockChance,
      critical: critChance,
      perfect: perfectChance,
      double: doubleChance,
      multi: multiChance,
    },
    multiProbs,
    multiBonus,
    critMultiplier,
    doubleMultiplier,
    pvpMultiplier: formulas.pvp.variant.fn({ pvp: sit.pvp }, formulas.pvp.params),
    modifiers: { groups: Object.fromEntries(groups), parts: modifierParts, multiplier },
    blockKept: formulas.block.params.kept,
    defenseAfter: formulas.defense.params.after === 1,
  };
}

// The weapon roll for u in [0, 1).
export function weaponAt(ctx, u) {
  const r = ctx.formulas.roll;
  const q = r.variant.quantile(r.params)(u);
  return ctx.weapon.min + (ctx.weapon.max - ctx.weapon.min) * q;
}
export function weaponMean(ctx) {
  const r = ctx.formulas.roll;
  return ctx.weapon.min + (ctx.weapon.max - ctx.weapon.min) * r.variant.mean(r.params);
}
const attackAt = (ctx, w) => ctx.formulas.attack.variant.fn({ ...ctx.attackInputs, w }, ctx.formulas.attack.params);

// One natural hit for a weapon roll w and an outcome { blocked, critical, perfect, double, extra }:
// its damage, and with trace its stages [{ id, formula, variant, value, note? }].
export function hit(ctx, w, outcome = {}, trace = false) {
  const F = ctx.formulas,
    stages = trace ? [] : null;
  const step = (id, formula, value, extra) => {
    if (stages) stages.push({ id, formula: formula?.id || '', variant: formula?.variantId || '', value, ...extra });
    return value;
  };
  const perfectMax = outcome.perfect && F.perfect.variant.maxRoll;
  const roll = step('weapon', F.roll, perfectMax ? ctx.weapon.max : w);
  const attack = step('attack', F.attack, attackAt(ctx, roll));
  let damage = step(
    'skill',
    F.skill,
    F.skill.variant.fn({ attack, coefficient: ctx.skill.coefficient, flat: ctx.skill.flat }, F.skill.params),
  );
  if (perfectMax && F.perfect.params.extra) damage = step('perfect', F.perfect, damage * (1 + F.perfect.params.extra));
  if (outcome.perfect && !perfectMax) {
    const maxAttack = attackAt(ctx, ctx.weapon.max);
    damage = step(
      'perfect',
      F.perfect,
      damage +
        F.perfect.variant.fn(
          {
            maxAttack,
            attack,
            weaponDamageBoost: ctx.attackInputs.weaponDamageBoost,
            coefficient: ctx.skill.coefficient,
          },
          F.perfect.params,
        ),
    );
  }
  const defend = d =>
    step(
      'defense',
      F.defense,
      F.defense.variant.fn(
        {
          damage: d,
          // A % Defense debuff lowers the enemy's base Defense; the subtraction is once per use of
          // the skill, so each of its hits takes its share.
          defense: Math.max(0, val(ctx.enemy, 'defense') * (1 + val(ctx.enemy, 'defenseIncrease'))),
          penetration: val(ctx.stats, 'penetration'),
          share: 1 / Math.max(1, Number(ctx.skill.hits) || 1),
        },
        F.defense.params,
      ),
    );
  if (!ctx.defenseAfter) damage = defend(damage);
  damage = step('modifiers', F.modifiers, damage * ctx.modifiers.multiplier);
  if (ctx.defenseAfter) damage = defend(damage);
  if (outcome.critical) damage = step('critical', F.criticalDamage, damage * ctx.critMultiplier);
  if (outcome.double) damage = step('double', F.double, damage * ctx.doubleMultiplier);
  if (outcome.extra) damage = step('multihit', F.multi, damage * (1 + ctx.multiBonus[outcome.extra]));
  if (outcome.blocked) damage = step('block', F.block, damage * ctx.blockKept);
  if (ctx.situation.pvp) damage = step('pvp', F.pvp, damage * ctx.pvpMultiplier);
  damage = Math.max(0, damage);
  return trace ? { damage, stages } : damage;
}

// The outcomes of a hit with their probabilities, for the mechanics in `on` (a Set of 'accuracy',
// 'critical', 'perfect', 'double', 'multihit'); a pair set exclusive in the procs formula never
// happens together: the later one is lost to the earlier (critical, then perfect, then double).
export function outcomes(ctx, on = allMechanics) {
  const c = ctx.chances,
    P = ctx.formulas.procs.params;
  const pick = (mech, p) => (on.has(mech) ? p : 0);
  const pc = pick('critical', c.critical),
    pp = pick('perfect', c.perfect),
    pd = pick('double', c.double);
  const multi = on.has('multihit') ? ctx.multiProbs : [1, 0, 0, 0, 0];
  const list = [];
  for (const crit of [false, true])
    for (const perf of [false, true])
      for (const dbl of [false, true]) {
        let p = (crit ? pc : 1 - pc) * (perf ? pp : 1 - pp) * (dbl ? pd : 1 - pd);
        if (!p) continue;
        let o = { critical: crit, perfect: perf, double: dbl };
        if (perf && crit && P.perfectVsCritical) o = { ...o, perfect: false };
        if (dbl && crit && P.doubleVsCritical) o = { ...o, double: false };
        if (dbl && o.perfect && P.doubleVsPerfect) o = { ...o, double: false };
        for (let k = 0; k <= 4; k++) {
          const pk = p * multi[k];
          if (pk > 0) list.push({ ...o, extra: k, p: pk });
        }
      }
  if (!on.has('accuracy')) return list;
  const landed = ctx.chances.hit,
    blocked = ctx.chances.block;
  const out = [];
  for (const o of list) {
    if (landed * (1 - blocked) > 0) out.push({ ...o, blocked: false, p: o.p * landed * (1 - blocked) });
    if (landed * blocked > 0) out.push({ ...o, blocked: true, p: o.p * landed * blocked });
  }
  return out;
}
export const allMechanics = new Set(['accuracy', 'critical', 'perfect', 'double', 'multihit']);

// The expected damage of one natural hit for the mechanics on: the mean over the weapon roll
// (midpoint rule, 24 points; exact while attack is linear in the roll, close where defence clamps) of each outcome's damage, weighted by its probability.
const points = 24;
export function expectedHit(ctx, on = allMechanics) {
  const list = outcomes(ctx, on);
  let total = 0;
  for (let i = 0; i < points; i++) {
    const w = weaponAt(ctx, (i + 0.5) / points);
    for (const o of list) total += o.p * hit(ctx, w, o);
  }
  return total / points;
}

// The order the expected damage is built up in (spec 23): each mechanic's contribution is what it
// adds on top of the ones before it, so the contributions add up to the expected damage exactly.
export const contributionOrder = ['accuracy', 'critical', 'perfect', 'double', 'multihit'];

// A skill's expected damage per cast, all mechanics on (what the rotation and the optimizer need).
export const perCast = ctx => expectedHit(ctx) * Math.max(1, Number(ctx.skill.hits) || 1);

// A skill's expected damage: per natural hit and per cast, the base (no special hit, every hit
// landing) and what each mechanic adds, with the chances behind it.
export function expected(ctx) {
  const on = new Set();
  const base = expectedHit(ctx, on);
  let before = base;
  const contributions = {};
  for (const mech of contributionOrder) {
    on.add(mech);
    const now = expectedHit(ctx, on);
    contributions[mech] = now - before;
    before = now;
  }
  const hits = Math.max(1, Number(ctx.skill.hits) || 1);
  return {
    perHit: before,
    perCast: before * hits,
    base,
    baseCast: base * hits,
    hits,
    contributions,
    contributionsCast: Object.fromEntries(Object.entries(contributions).map(([k, v]) => [k, v * hits])),
    chances: ctx.chances,
    multiProbs: ctx.multiProbs,
    critMultiplier: ctx.critMultiplier,
    doubleMultiplier: ctx.doubleMultiplier,
    pvpMultiplier: ctx.pvpMultiplier,
    multiplier: ctx.modifiers.multiplier,
  };
}

// The stages of one hit for a weapon mode: 'min', 'max', 'avg' (the mean roll) or a quantile u, with
// the outcome given (none by default): the step-by-step breakdown (spec 22, 31).
export function breakdown(ctx, mode = 'avg', outcome = {}) {
  const w =
    mode === 'min'
      ? ctx.weapon.min
      : mode === 'max'
        ? ctx.weapon.max
        : mode === 'avg'
          ? weaponMean(ctx)
          : weaponAt(ctx, Number(mode) || 0);
  return { w, ...hit(ctx, w, outcome, true) };
}

// One cast for a random source: every natural hit rolls its weapon and outcome. Answers the damage
// and what happened ({ hits, landed, blocked, critical, perfect, double, multi }).
export function castOnce(ctx, random, counts) {
  const c = ctx.chances,
    P = ctx.formulas.procs.params;
  let total = 0;
  for (let h = 0; h < ctx.skill.hits; h++) {
    counts.hits++;
    if (random() >= c.hit) continue;
    counts.landed++;
    const blocked = c.block > 0 && random() < c.block;
    let critical = c.critical > 0 && random() < c.critical;
    let perfect = c.perfect > 0 && random() < c.perfect;
    let dbl = c.double > 0 && random() < c.double;
    if (perfect && critical && P.perfectVsCritical) perfect = false;
    if (dbl && critical && P.doubleVsCritical) dbl = false;
    if (dbl && perfect && P.doubleVsPerfect) dbl = false;
    let extra = 0;
    if (c.multi > 0) {
      const u = random();
      let acc = 0;
      for (let k = 0; k <= 4; k++) {
        acc += ctx.multiProbs[k];
        if (u < acc) {
          extra = k;
          break;
        }
        extra = k;
      }
    }
    counts.blocked += blocked ? 1 : 0;
    counts.critical += critical ? 1 : 0;
    counts.perfect += perfect ? 1 : 0;
    counts.double += dbl ? 1 : 0;
    counts.multi += extra ? 1 : 0;
    const w = weaponAt(ctx, random());
    total += hit(ctx, w, { blocked, critical, perfect, double: dbl, extra });
  }
  return total;
}

export const emptyCounts = () => ({ hits: 0, landed: 0, blocked: 0, critical: 0, perfect: 0, double: 0, multi: 0 });

// A seeded simulation of n casts (spec 24), in one go: the damage of each cast (Float64Array) and the
// counts. simulateStep lets the view run it in slices (several calls with the same random source).
export function simulateStep(ctx, random, samples, from, to, counts) {
  for (let i = from; i < to; i++) samples[i] = castOnce(ctx, random, counts);
}
export function simulate(ctx, n, seed = 1) {
  const random = rng(seed),
    samples = new Float64Array(n),
    counts = emptyCounts();
  simulateStep(ctx, random, samples, 0, n, counts);
  return summarize(samples, counts);
}

// What a simulation's samples show: mean, minimum, maximum, median, 95th percentile, a histogram of
// `bins` bins and how often each outcome happened, as shares of the natural hits.
export function summarize(samples, counts, bins = 40) {
  const n = samples.length;
  if (!n) return null;
  const sorted = Float64Array.from(samples).sort();
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i];
  const at = q => sorted[Math.min(n - 1, Math.max(0, Math.ceil(q * n) - 1))];
  const min = sorted[0],
    max = sorted[n - 1],
    width = (max - min) / bins || 1;
  const histogram = new Array(bins).fill(0);
  for (let i = 0; i < n; i++) histogram[Math.min(bins - 1, Math.floor((sorted[i] - min) / width))]++;
  const share = k => (counts.hits ? counts[k] / counts.hits : 0);
  return {
    n,
    mean: sum / n,
    min,
    max,
    median: n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2,
    p95: at(0.95),
    histogram: histogram.map((count, i) => ({ from: min + i * width, to: min + (i + 1) * width, count })),
    frequency: {
      landed: share('landed'),
      blocked: share('blocked'),
      critical: share('critical'),
      perfect: share('perfect'),
      double: share('double'),
      multi: share('multi'),
    },
  };
}
