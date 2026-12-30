// The calculator's formulas (spec 1, 7–14, 28, 29): every stage of a hit has one formula, each with
// variants a reader may switch between and parameters a reader may change. The engine (engine.js)
// calls a stage only through this registry, so a change here changes every result that uses it.
// What each variant is, where it comes from and how sure that is lives in data/references.js; the
// Formula reference page shows both.
//
// A variant's fn takes the stage's inputs and its parameters (defaults merged with the reader's) and
// answers a number (or, for the weapon roll, a quantile function). Percent stats are decimals.

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

// The weapon roll: where between the weapon's minimum and maximum a hit's attack lands, as a
// quantile function of u in [0, 1) and its mean share of the range.
const weaponRoll = {
  id: 'weapon-roll',
  stage: 'weapon',
  variants: {
    uniform: { quantile: () => u => u, mean: () => 0.5, params: {} },
    triangular: {
      quantile: () => u => (u < 0.5 ? Math.sqrt(u / 2) : 1 - Math.sqrt((1 - u) / 2)),
      mean: () => 0.5,
      params: {},
    },
    skewed: {
      quantile: p => u => Math.pow(u, p.exponent),
      mean: p => 1 / (p.exponent + 1),
      params: { exponent: { value: 1, min: 0.1, max: 10, step: 0.1 } },
    },
  },
  fallback: 'uniform',
};

// Attack: what a hit's attack is from the weapon roll W and the character's stats.
//   A0 other Attack, WDB Weapon Damage Boost (less the enemy's Weapon Damage Tolerance), PSD Power
//   Shard Damage Bonus, AB Attack Bonus, AI Attack increase, PA/BA/SA/VA PvE, Boss, Species and PvP
//   Attack where they apply.
// The equipment share of attack: (W + A₀)(1 + WDB)(1 + shard), the shard's boost and its Damage Bonus
// (0.01 % a point) only while a Power Shard is on.
const equipment = (i, p) =>
  (i.w + i.attack) *
  (1 + i.weaponDamageBoost) *
  (1 + p.powerShardBoost + (p.powerShardBoost > 0 ? i.powerShard * p.shardBonusUnit : 0));
const attack = {
  id: 'attack',
  stage: 'attack',
  variants: {
    // spec 7: A = [(W + A0)(1 + WDB)(1 + PS) + AB](1 + AI) + PA + BA + SA
    spec: {
      fn: (i, p) => (equipment(i, p) + i.attackBonus) * (1 + i.attackIncrease) + i.situational,
      params: {},
    },
    // Attack increase on the weapon and Attack only; Attack Bonus and the situational attacks after it.
    'bonus-after': {
      fn: (i, p) => equipment(i, p) * (1 + i.attackIncrease) + i.attackBonus + i.situational,
      params: {},
    },
    // Everything flat summed first, then Attack increase.
    'all-increased': {
      fn: (i, p) => (equipment(i, p) + i.attackBonus + i.situational) * (1 + i.attackIncrease),
      params: {},
    },
  },
  shared: {
    powerShardBoost: { value: 0, min: 0, max: 1, step: 0.01, percent: true },
    shardBonusUnit: { value: 0.0001, min: 0, max: 0.01, step: 0.00001 },
  },
  fallback: 'spec',
};

// A rating's total from its parts (Accuracy, Critical Hit, Defense, Evasion, Block, Critical Hit
// Resist): X the stat, B its Bonus, I its increase (%), S the situational part (PvE Accuracy, …).
const ratingTotal = {
  id: 'rating-total',
  stage: 'ratings',
  variants: {
    // (X + B) × (1 + I) + S: the increase on the stat and its bonus, the PvE or PvP part after it.
    'bonus-increased': { fn: i => (i.stat + i.bonus) * (1 + i.increase) + i.situational, params: {} },
    // (X) × (1 + I) + B + S: the increase on the stat only.
    'increase-then-bonus': { fn: i => i.stat * (1 + i.increase) + i.bonus + i.situational, params: {} },
    // (X + B + S) × (1 + I): the increase on everything.
    'all-increased': { fn: i => (i.stat + i.bonus + i.situational) * (1 + i.increase), params: {} },
    // X + B + S: the increase left out.
    sum: { fn: i => i.stat + i.bonus + i.situational, params: {} },
  },
  fallback: 'bonus-increased',
};

// A skill hit before defence: D = A × coefficient + flat damage of the hit.
const skillDamage = {
  id: 'skill-damage',
  stage: 'skill',
  variants: {
    linear: { fn: i => i.attack * i.coefficient + i.flat, params: {} },
  },
  fallback: 'linear',
};

// The enemy's defence. effective = max(0, Defense - Penetration).
const defense = {
  id: 'defense',
  stage: 'defense',
  variants: {
    // spec 14: the hit loses 0.1 × (Defense − Penetration).
    flat: {
      fn: (i, p) =>
        Math.max(0, i.damage - p.factor * Math.max(0, i.defense - i.penetration) * (p.perHit ? 1 : i.share)),
      params: { factor: { value: 0.1, min: 0, max: 5, step: 0.01 } },
    },
    // The hit keeps K / (K + effective defence).
    ratio: {
      fn: (i, p) => i.damage * (p.constant / (p.constant + Math.max(0, i.defense - i.penetration))),
      params: { constant: { value: 1000, min: 1, max: 100000, step: 1 } },
    },
    none: { fn: i => i.damage, params: {} },
  },
  // Whether defence applies before the damage modifiers (spec 22, step 7) or after them.
  shared: {
    after: { value: 0, min: 0, max: 1, step: 1, choice: ['before', 'after'] },
    perHit: { value: 0, min: 0, max: 1, step: 1, choice: ['per-use', 'per-hit'] },
  },
  fallback: 'flat',
};

// Whether a hit lands: Accuracy against the enemy's Evasion.
const hitChance = {
  id: 'hit-chance',
  stage: 'accuracy',
  variants: {
    // At or above the enemy's evasion every hit lands; below it, slope less per point, down to a floor.
    threshold: {
      fn: (i, p) => (i.accuracy >= i.evasion ? 1 : clamp(1 - (i.evasion - i.accuracy) * p.slope, p.floor, 1)),
      params: {
        slope: { value: 0.001, min: 0, max: 0.05, step: 0.0001 },
        floor: { value: 0.5, min: 0, max: 1, step: 0.01, percent: true },
      },
    },
    always: { fn: () => 1, params: {} },
  },
  fallback: 'always',
};

// Whether the enemy blocks a hit that lands, and what a blocked hit keeps.
const blockChance = {
  id: 'block-chance',
  stage: 'accuracy',
  variants: {
    none: { fn: () => 0, params: {} },
    // Parry below the enemy's accuracy target: (target − Accuracy) × slope, up to a cap.
    requirement: {
      fn: (i, p) => clamp((i.target - i.accuracy) * p.slope, 0, p.cap),
      params: {
        slope: { value: 0.001, min: 0, max: 0.05, step: 0.0001 },
        cap: { value: 0.8, min: 0, max: 1, step: 0.01, percent: true },
      },
    },
    // The enemy's Block above the hit's Accuracy, slope per point, up to a cap.
    threshold: {
      fn: (i, p) => clamp((i.block - i.accuracy) * p.slope, 0, p.cap),
      params: {
        slope: { value: 0.001, min: 0, max: 0.05, step: 0.0001 },
        cap: { value: 0.5, min: 0, max: 1, step: 0.01, percent: true },
      },
    },
  },
  shared: {
    kept: { value: 0.5, min: 0, max: 1, step: 0.01, percent: true },
    fromBehind: { value: 0, min: 0, max: 1, step: 1, choice: ['never', 'as-front'] },
  },
  fallback: 'requirement',
};

// Critical Hit chance from the rating against the enemy's Critical Hit Resist.
const criticalChance = {
  id: 'critical-chance',
  stage: 'critical',
  variants: {
    // effective / (effective + K), up to a cap.
    ratio: {
      fn: (i, p) => {
        const e = Math.max(0, i.critical - i.resist);
        return clamp(e / (e + p.constant), 0, p.cap);
      },
      params: {
        constant: { value: 1000, min: 1, max: 100000, step: 1 },
        cap: { value: 0.8, min: 0, max: 1, step: 0.01, percent: true },
      },
    },
    // A logistic curve of the rating above the resist (fitted on a training dummy):
    // scale / (1 + e^(−slope × (C − R − mid))), up to the cap.
    logistic: {
      fn: (i, p) => clamp(p.scale / (1 + Math.exp(-p.slope * (i.critical - i.resist - p.midpoint))), 0, p.cap),
      params: {
        scale: { value: 1.0461, min: 0, max: 2, step: 0.0001 },
        slope: { value: 0.006, min: 0, max: 0.1, step: 0.0001 },
        midpoint: { value: 1024.52, min: 0, max: 10000, step: 0.01 },
        cap: { value: 0.8, min: 0, max: 1, step: 0.01, percent: true },
      },
    },
    // perPoint for every point above the resist, up to a cap.
    linear: {
      fn: (i, p) => clamp((i.critical - i.resist) * p.perPoint, 0, p.cap),
      params: {
        perPoint: { value: 0.0005, min: 0, max: 0.01, step: 0.00001 },
        cap: { value: 0.8, min: 0, max: 1, step: 0.01, percent: true },
      },
    },
  },
  fallback: 'ratio',
};

// What a critical hit multiplies: base + Critical Damage Boost − the enemy's Critical Damage
// Tolerance (and its Critical Damage Defense, per point).
const criticalDamage = {
  id: 'critical-damage',
  stage: 'critical',
  variants: {
    additive: {
      fn: (i, p) => Math.max(1, (i.pvp ? p.pvpBase : p.base) + i.boost - i.tolerance - i.defense * p.perDefense),
      params: {
        base: { value: 1.5, min: 1, max: 5, step: 0.01 },
        pvpBase: { value: 1.25, min: 1, max: 5, step: 0.01 },
        perDefense: { value: 0, min: 0, max: 0.01, step: 0.00001 },
      },
    },
  },
  fallback: 'additive',
};

// Perfect: chance (Perfect Chance − the enemy's Perfect Resist) and what a perfect hit does.
const perfect = {
  id: 'perfect',
  stage: 'perfect',
  variants: {
    // spec 10: + ratio × (Max Attack + Attack) × (1 + WDB), Max Attack the attack at the weapon's maximum.
    bonus: {
      fn: (i, p) => p.ratio * (i.maxAttack + i.attack) * (1 + i.weaponDamageBoost) * i.coefficient,
      params: { ratio: { value: 0.1, min: 0, max: 2, step: 0.01 } },
    },
    // A perfect hit rolls the weapon's maximum.
    'max-roll': {
      fn: () => 0,
      maxRoll: true,
      params: { extra: { value: 0.05, min: 0, max: 1, step: 0.01, percent: true } },
    },
  },
  fallback: 'max-roll',
};

// Double: chance (Double Chance − the enemy's Double Resist) and its multiplier, PvE or PvP.
const double = {
  id: 'double',
  stage: 'double',
  variants: {
    multiplier: {
      fn: (i, p) => (i.pvp ? p.pvp : p.pve),
      params: {
        pve: { value: 2, min: 1, max: 5, step: 0.05 },
        pvp: { value: 1.5, min: 1, max: 5, step: 0.05 },
      },
    },
  },
  fallback: 'multiplier',
};

// Multi-hit: how many extra hits (0 to 4) a hit makes and what each count adds to it.
//   chain: the first extra with the chance, each further one with the chance × continuation.
const multiHit = {
  id: 'multi-hit',
  stage: 'multihit',
  variants: {
    chain: {
      fn: (i, p) => {
        const probs = [1, 0, 0, 0, 0];
        let reach = i.chance;
        for (let k = 1; k <= 4; k++) {
          probs[k] = reach;
          reach *= k === 1 ? p.continuation : p.continuation;
        }
        // probs[k] is "at least k extra"; turn into "exactly k".
        return probs.map((at, k) => at - (k < 4 ? probs[k + 1] : 0));
      },
      params: { continuation: { value: 0.5, min: 0, max: 1, step: 0.01, percent: true } },
    },
    // Only one extra hit.
    single: { fn: i => [1 - i.chance, i.chance, 0, 0, 0], params: {} },
  },
  // What 1, 2, 3 and 4 extra hits add to the hit, in all (spec 12: about 6, 12, 17 and 23 %).
  shared: {
    extra1: { value: 0.05, min: 0, max: 2, step: 0.01, percent: true },
    extra2: { value: 0.1, min: 0, max: 2, step: 0.01, percent: true },
    extra3: { value: 0.15, min: 0, max: 2, step: 0.01, percent: true },
    extra4: { value: 0.2, min: 0, max: 2, step: 0.01, percent: true },
    base: { value: 0.2, min: 0, max: 1, step: 0.01, percent: true },
  },
  fallback: 'chain',
};

// The damage modifiers (spec 13): each modifier joins a stacking group; within a group they add, the
// groups multiply. The reader may move a modifier to another group (stacking in config).
export const modifierDefs = [
  { id: 'damageBoost', stat: 'damageBoost', sign: 1, when: () => true },
  { id: 'pveDamageBoost', stat: 'pveDamageBoost', sign: 1, when: s => !s.pvp },
  { id: 'bossDamageBoost', stat: 'bossDamageBoost', sign: 1, when: s => !s.pvp && s.boss },
  { id: 'pvpDamageBoost', stat: 'pvpDamageBoost', sign: 1, when: s => s.pvp },
  { id: 'speciesDamageBoost', stat: 'speciesDamageBoost', sign: 1, when: s => s.species },
  { id: 'frontDamageBoost', stat: 'frontDamageBoost', sign: 1, when: s => s.position === 'front' },
  { id: 'backDamageBoost', stat: 'backDamageBoost', sign: 1, when: s => s.position === 'back' },
  { id: 'damageTolerance', stat: 'damageTolerance', sign: -1, enemy: true, when: () => true },
  { id: 'pveDamageTolerance', stat: 'pveDamageTolerance', sign: -1, enemy: true, when: s => !s.pvp },
  { id: 'damageTaken', stat: 'damageTaken', sign: 1, enemy: true, when: () => true },
];
export const defaultStacking = {
  damageBoost: 'damage',
  pveDamageBoost: 'damage',
  bossDamageBoost: 'damage',
  pvpDamageBoost: 'damage',
  speciesDamageBoost: 'damage',
  frontDamageBoost: 'separate-1',
  backDamageBoost: 'separate-1',
  damageTolerance: 'damage',
  pveDamageTolerance: 'damage',
  damageTaken: 'taken',
};
export const stackingGroups = ['damage', 'taken', 'separate-1', 'separate-2'];

const modifiers = {
  id: 'damage-modifiers',
  stage: 'modifiers',
  variants: {
    // Π over groups of (1 + Σ group), never below the floor.
    groups: {
      fn: (i, p) =>
        Math.max(
          p.floor,
          i.groups.reduce((m, g) => m * (1 + g), 1),
        ),
      params: {},
    },
  },
  shared: { floor: { value: 0, min: 0, max: 1, step: 0.01, percent: true } },
  fallback: 'groups',
};

// What a hit on another player keeps of its damage: the patch of 23 December 2026 took about half of all
// PvP damage. PvE is left alone.
const pvpDamage = {
  id: 'pvp-damage',
  stage: 'pvp',
  variants: {
    share: {
      fn: (i, p) => (i.pvp ? p.share : 1),
      params: { share: { value: 0.5, min: 0, max: 2, step: 0.01, percent: true } },
    },
  },
  fallback: 'share',
};

// How the special hits interact (spec 24: where not understood, configurable rather than assumed).
const procs = {
  id: 'procs',
  stage: 'other',
  variants: { config: { fn: () => 0, params: {} } },
  shared: {
    // 0 independent, 1 the later one cannot happen on a hit the earlier one did.
    perfectVsCritical: { value: 0, min: 0, max: 1, step: 1, choice: ['independent', 'exclusive'] },
    doubleVsCritical: { value: 0, min: 0, max: 1, step: 1, choice: ['independent', 'exclusive'] },
    doubleVsPerfect: { value: 0, min: 0, max: 1, step: 1, choice: ['independent', 'exclusive'] },
    // Whether extra hits of a multi-hit roll again for critical, perfect and double (1) or copy the
    // hit's own (0, the extra hits' share then simply scales the hit).
  },
  fallback: 'config',
};

// Combat Speed on execution times (spec 28): T = base / (1 + Combat Speed), on steps, with a floor.
const combatSpeed = {
  id: 'combat-speed',
  stage: 'speed',
  variants: {
    divide: {
      fn: (i, p) => {
        const speed = Math.min(i.speed, p.cap);
        let t = i.base / (1 + speed);
        if (p.step > 0) t = Math.ceil(t / p.step - 1e-9) * p.step;
        return i.base > 0 ? Math.max(p.minimum, t) : 0;
      },
      params: {
        step: { value: 0.05, min: 0, max: 1, step: 0.01 },
        minimum: { value: 0.1, min: 0, max: 5, step: 0.01 },
        cap: { value: 10, min: 0, max: 10, step: 0.01, percent: true },
      },
    },
    multiply: {
      fn: (i, p) => Math.max(i.base > 0 ? p.minimum : 0, i.base * (1 - Math.min(i.speed, p.cap))),
      params: {
        minimum: { value: 0.1, min: 0, max: 5, step: 0.01 },
        cap: { value: 0.8, min: 0, max: 1, step: 0.01, percent: true },
      },
    },
  },
  fallback: 'divide',
};

// Cooldown Reduction: cooldown × (1 − reduction), the reduction capped. Never Combat Speed (spec 25).
const cooldown = {
  id: 'cooldown',
  stage: 'cooldown',
  variants: {
    multiply: {
      fn: (i, p) => i.base * (1 - clamp(i.reduction, 0, p.cap)),
      params: { cap: { value: 0.6, min: 0, max: 1, step: 0.01, percent: true } },
    },
  },
  fallback: 'multiply',
};

export const formulaList = [
  ratingTotal,
  weaponRoll,
  attack,
  skillDamage,
  defense,
  hitChance,
  blockChance,
  criticalChance,
  criticalDamage,
  perfect,
  double,
  multiHit,
  modifiers,
  pvpDamage,
  procs,
  combatSpeed,
  cooldown,
];
const byId = new Map(formulaList.map(f => [f.id, f]));
export const formulaOf = id => byId.get(id) || null;

// The default configuration: each formula's fallback variant, no parameter changed, the default
// stacking groups.
export const defaultConfig = () => ({ variants: {}, params: {}, stacking: { ...defaultStacking } });

// A formula as configured: { variant id, variant, params } with the reader's values over the
// defaults (shared ones too); unknown variants fall back.
export function configured(config, id) {
  const f = byId.get(id);
  const chosen = config?.variants?.[id],
    variantId = f.variants[chosen] ? chosen : f.fallback,
    variant = f.variants[variantId];
  const params = {};
  for (const [name, d] of Object.entries({ ...(f.shared || {}), ...variant.params })) {
    const mine = Number(config?.params?.[id]?.[name]);
    params[name] = Number.isFinite(mine) ? clamp(mine, d.min, d.max) : d.value;
  }
  return { id, variantId, variant, params };
}

// The parameters a formula's variant takes, defaults and limits (the Formula reference's inputs).
export function paramDefs(id, variantId) {
  const f = byId.get(id);
  const v = f?.variants[variantId] || f?.variants[f?.fallback];
  return v ? { ...(f.shared || {}), ...v.params } : {};
}
