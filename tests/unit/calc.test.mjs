import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statKeyOf, gameLayer, combine, layerOf, weaponRange, shown, internal } from '../../src/calc/stats.js';
import { configured, defaultConfig, formulaList, paramDefs } from '../../src/calc/formulas.js';
import {
  context,
  expected,
  expectedHit,
  simulate,
  breakdown,
  perCast,
  contributionOrder,
} from '../../src/calc/engine.js';
import { rng } from '../../src/calc/random.js';
import { skills as skillData, removedSkills } from '../../src/calc/data/skills.js';
import { buffs as buffData, skillSources, stackingRules } from '../../src/calc/data/buffs.js';
import { bosses as bossData, bossSources } from '../../src/calc/data/bosses.js';
import { classNames } from '../../src/calc/data/classes.js';
import { resolve, uptime, changes, debuffed, windows } from '../../src/calc/buffs.js';
import { buffAt, flatAt, catalogOf, characterSkills } from '../../src/calc/catalog.js';
import { windowFromProfile, windowLayer, windowUpdate } from '../../src/calc/window.js';
import { modelSheet, profileOf } from '../../src/calc/sheet.js';
import { runRotation, skillTimes } from '../../src/calc/rotation.js';
import { evaluate, rotationOf, score } from '../../src/calc/model.js';
import {
  marginalValues,
  readiness,
  compareLoadouts,
  optimizeBuild,
  rankParties,
  criticalForChance,
} from '../../src/calc/optimizer.js';
import {
  cleanStore,
  exportStore,
  importStore,
  newSheet,
  emptyStore,
  loadStore,
  saveStore,
  ownSheet,
  sourceOf,
  isSheetKey,
} from '../../src/calc/store.js';
// The damage calculator's engine (src/calc): the acceptance scenarios of its spec (A–J) on a small
// profile shaped like those the armory keeps, and each module's rules on their own.

const line = (name, value, extra) => ({ name, value, ...(extra ? { extra } : {}), exceed: false });
const profile = {
  name: 'Kai',
  class: 'Gladiator',
  stats: [{ type: 'STR', name: 'Might', value: 50, primary: true, effects: ['Attack increase +5%'] }],
  gear: [
    {
      slot: 'MainHand',
      name: 'Test Claymore',
      grade: 'Unique',
      enchant: 10,
      exceed: 0,
      detail: {
        main: [{ name: 'Attack', min: '400', value: '500', extra: '100', exceed: false }, line('Critical Hit', '150')],
        sub: [line('Weapon Damage Boost', '10%'), line('Damage Boost', '5%')],
        stones: [
          { name: 'Damage Boost', value: '+100' },
          { name: 'Accuracy Bonus', value: '+20' },
        ],
      },
    },
    {
      slot: 'Torso',
      name: 'Test Plate',
      grade: 'Unique',
      enchant: 10,
      exceed: 0,
      detail: { main: [line('Attack', '200'), line('Accuracy', '600')], sub: [line('Perfect Chance', '5%')] },
    },
  ],
  boards: [
    { statEffects: ['PvE Accuracy +100', 'Boss Damage Boost +4%', 'Multi-hit Chance +10%', 'Double Chance +20%'] },
  ],
  titles: { equipped: [] },
};

const game = gameLayer(profile);
const plainConfig = () => ({
  ...defaultConfig(),
  variants: { attack: 'spec', defense: 'none', 'block-chance': 'none' },
});

test('PLAYNC stat names map to the calculator, percents become decimals and the weapon roll stands apart', () => {
  assert.equal(statKeyOf('Attack', false), 'attack');
  assert.equal(statKeyOf('Attack increase', true), 'attackIncrease');
  assert.equal(statKeyOf('Multi-hit Chance', true), 'multiHitChance');
  assert.equal(statKeyOf('Might', false), null);
  assert.deepEqual(weaponRange(profile), { min: 500, max: 600, item: 'Test Claymore' });
  assert.equal(game.values.weaponMin, 500);
  assert.equal(game.values.weaponMax, 600);
  assert.equal(game.values.attack, 200, 'the armour Attack, the weapon roll apart');
  assert.equal(game.values.attackIncrease, 0.05);
  assert.equal(game.values.damageBoost, 0.06, 'a +100 stone is +1 %');
  assert.equal(game.values.accuracyBonus, 20);
  assert.equal(game.values.pveAccuracy, 100);
  assert.equal(shown('damageBoost', 0.06), 6);
  assert.equal(internal('damageBoost', 6), 0.06);
  assert.ok(game.entries.some(e => e.stat === 'damageBoost' && e.note === 'stones'));
  assert.ok(game.unmapped.some(u => u.name === 'Might'));
});

test('layers combine with their sources, and an override replaces the game value', () => {
  const all = combine(
    {
      game,
      equipment: layerOf([{ stat: 'attack', value: 50 }], 'equipment'),
      party: layerOf([{ stat: 'damageBoost', value: 0.1 }], 'party'),
    },
    { critical: 500 },
  );
  assert.equal(all.values.attack, 250);
  assert.equal(all.by.attack.equipment, 50);
  assert.ok(Math.abs(all.values.damageBoost - 0.16) < 1e-9);
  assert.equal(all.values.critical, 500);
  assert.equal(all.by.critical.equipment, 350);
  assert.ok(all.entries.some(e => e.stat === 'critical' && e.note === 'override'));
});

test('formulas fall back to their defaults and keep parameters within their limits', () => {
  const f = configured(
    { variants: { 'critical-chance': 'nope' }, params: { 'critical-chance': { cap: 9 } } },
    'critical-chance',
  );
  assert.equal(f.variantId, 'ratio');
  assert.equal(f.params.cap, 1);
  for (const formula of formulaList) {
    assert.ok(formula.variants[formula.fallback], formula.id);
    for (const v of Object.keys(formula.variants)) assert.ok(paramDefs(formula.id, v));
  }
  // spec 7 on its own numbers: [(500 + 200)(1.1)(1) + 0](1.05) + 0
  const attack = configured(defaultConfig(), 'attack');
  const a = attack.variant.fn(
    {
      w: 500,
      attack: 200,
      weaponDamageBoost: 0.1,
      powerShard: 0,
      attackBonus: 0,
      attackIncrease: 0.05,
      situational: 0,
    },
    attack.params,
  );
  assert.ok(Math.abs(a - 808.5) < 1e-9);
  // Combat speed: 1 s at +25 % is 0.8 s, on 50 ms steps; never under 100 ms.
  const speed = configured(defaultConfig(), 'combat-speed');
  assert.ok(Math.abs(speed.variant.fn({ base: 1, speed: 0.25 }, speed.params) - 0.8) < 1e-9);
  assert.ok(Math.abs(speed.variant.fn({ base: 1, speed: 0.3 }, speed.params) - 0.8) < 1e-9, '0.769 s rounds up to 0.8');
  assert.equal(speed.variant.fn({ base: 0.12, speed: 5 }, speed.params), 0.1);
});

test('A: a skill hit in stages, every stage named and its value kept', () => {
  const ctx = context({ stats: combine({ game }).values, skill: { coefficient: 2, flat: 100 }, config: plainConfig() });
  const b = breakdown(ctx, 'min');
  assert.deepEqual(
    b.stages.map(s => s.id),
    ['weapon', 'attack', 'skill', 'defense', 'modifiers'],
  );
  assert.equal(b.w, 500);
  const attack = b.stages[1].value,
    skill = b.stages[2].value;
  assert.ok(Math.abs(skill - (attack * 2 + 100)) < 1e-9);
  // Modifiers: 1 + 0.06 + 0.04 (boss) = 1.10
  assert.ok(Math.abs(b.damage - skill * 1.1) < 1e-6);
  assert.ok(breakdown(ctx, 'max').damage > b.damage);
});

test('B: +10 Attack against +1 % Attack increase, from the same character', () => {
  const sheet = { game, loadout: { changes: [] }, config: plainConfig(), skill: { coefficient: 1 } };
  const catalog = { buffs: {} };
  const values = marginalValues(sheet, catalog);
  const at = id => values.find(v => v.id === id);
  assert.ok(at('attack10').gain > 0);
  assert.ok(at('attackIncrease').gain > 0);
  assert.ok(at('attack10').gain > at('attack1').gain);
  // Their gains differ, and both are what the score says.
  const base = score(sheet, catalog).value;
  const plus = score(sheet, catalog, { extra: [{ stat: 'attackIncrease', value: 0.01 }] }).value;
  assert.ok(Math.abs(at('attackIncrease').gain - (plus - base)) < 1e-6);
});

test('C: critical, perfect, double and multi-hit each add their own share, and the shares add up', () => {
  const ctx = context({ stats: combine({ game }).values, config: plainConfig() });
  const e = expected(ctx);
  const sum = e.base + contributionOrder.reduce((n, k) => n + e.contributions[k], 0);
  assert.ok(Math.abs(sum - e.perHit) < 1e-6);
  for (const k of ['critical', 'perfect', 'double', 'multihit']) assert.ok(e.contributions[k] > 0, k);
  assert.ok(Math.abs(perCast(ctx) - e.perCast) < 1e-6);
  // A skill that cannot double gets no double share.
  const noDouble = expected(
    context({ stats: combine({ game }).values, skill: { canDouble: false }, config: plainConfig() }),
  );
  assert.equal(noDouble.contributions.double, 0);
  // Exclusive perfect and critical: less than independent.
  const exclusive = context({
    stats: combine({ game }).values,
    config: { ...plainConfig(), params: { procs: { perfectVsCritical: 1 } } },
  });
  assert.ok(expectedHit(exclusive) < expectedHit(ctx));
});

test('D: a boss targets show what is missing, and a capped critical gains nothing', () => {
  const sheet = {
    game,
    config: plainConfig(),
    enemy: { base: {}, accuracyTarget: 1200, criticalTarget: 1700 },
    skill: {},
  };
  const catalog = { buffs: {} };
  const r = readiness(sheet, catalog);
  const acc = r.find(x => x.id === 'accuracy'),
    crit = r.find(x => x.id === 'critical');
  // Accuracy (600) × 1 + 20 bonus + 100 PvE = 720: 480 short.
  assert.equal(Math.round(acc.current), 720);
  assert.equal(Math.round(acc.missing), 480);
  assert.equal(acc.state, 'short');
  assert.equal(crit.state, 'short');
  const none = readiness({ ...sheet, enemy: { base: {} } }, catalog);
  assert.ok(none.every(x => x.state === 'unknown'));
  // At the 50 % cap no Critical Hit raises the chance.
  const capped = { ...sheet, loadout: { changes: [{ stat: 'critical', value: 1e6 }] } };
  assert.equal(criticalForChance(capped, catalog), null);
  assert.equal(marginalValues(capped, catalog).find(v => v.id === 'critical10').gain, 0);
});

const chanter = {
  id: 'mantra',
  class: 'Chanter',
  target: 'party',
  effects: [{ stat: 'damageBoost', value: 0.1, appliesTo: 'player' }],
  durationSeconds: 10,
  cooldownSeconds: 30,
  stackCategory: 'mantra',
};
const otherMantra = { ...chanter, id: 'weak-mantra', effects: [{ stat: 'damageBoost', value: 0.05 }] };
const sunder = {
  id: 'sunder',
  target: 'enemy',
  effects: [{ stat: 'damageTaken', value: 0.1, appliesTo: 'enemy' }],
  durationSeconds: 0,
  cooldownSeconds: 0,
};

test('E: a Chanter buff changes the stats and the damage at once', () => {
  const catalog = { buffs: { mantra: chanter } };
  const sheet = { game, config: plainConfig(), skill: {}, party: { members: [], uptimeMode: 'full' } };
  const before = evaluate(sheet, catalog);
  const after = evaluate(
    { ...sheet, party: { members: [{ id: 'm1', class: 'Chanter', buffs: ['mantra'] }], uptimeMode: 'full' } },
    catalog,
  );
  assert.ok(Math.abs(after.values.damageBoost - before.values.damageBoost - 0.1) < 1e-9);
  assert.equal(after.by.damageBoost.party, 0.1);
  assert.ok(after.damage.perCast > before.damage.perCast);
  // Realistic uptime: up 10 s of every 30.
  const realistic = evaluate(
    { ...sheet, party: { members: [{ id: 'm1', buffs: ['mantra'] }], uptimeMode: 'realistic' } },
    catalog,
  );
  assert.ok(Math.abs(realistic.by.damageBoost.party - 0.1 / 3) < 1e-6);
});

test('F: buffs that do not stack: the same skill twice, a category and a replacement', () => {
  const same = resolve(
    [
      { buff: chanter, from: 'a' },
      { buff: chanter, from: 'b' },
    ],
    undefined,
    'full',
  );
  assert.equal(same.active.length, 1);
  assert.equal(same.dropped[0].reason, 'same');
  const category = resolve(
    [
      { buff: otherMantra, from: 'a' },
      { buff: chanter, from: 'b' },
    ],
    undefined,
    'full',
  );
  assert.deepEqual(
    category.active.map(x => x.buff.id),
    ['mantra'],
  );
  assert.equal(category.dropped[0].reason, 'category');
  const replacing = { ...otherMantra, id: 'stance', stackCategory: null, replaces: ['mantra'] };
  const replaced = resolve(
    [
      { buff: chanter, from: 'a' },
      { buff: replacing, from: 'b' },
    ],
    undefined,
    'full',
  );
  assert.deepEqual(
    replaced.active.map(x => x.buff.id),
    ['stance'],
  );
  assert.equal(replaced.dropped[0].reason, 'replaced');
  // With the rule off both stack.
  assert.equal(
    resolve(
      [
        { buff: chanter, from: 'a' },
        { buff: chanter, from: 'b' },
      ],
      { sameSkill: false, category: false },
      'full',
    ).active.length,
    2,
  );
  assert.equal(uptime(chanter, 'realistic'), 1 / 3);
  assert.equal(uptime(chanter, 'full'), 1);
  // Debuffs change the enemy, never the character.
  const ch = changes(resolve([{ buff: sunder, from: 'a' }]).active);
  assert.equal(ch.player.length, 0);
  assert.equal(debuffed({ defense: 100 }, ch.enemy).damageTaken, 0.1);
  assert.deepEqual(windows(chanter, 65, 'realistic'), [
    { from: 0, to: 10 },
    { from: 30, to: 40 },
    { from: 60, to: 65 },
  ]);
});

test('G: two loadouts compared for the boss chosen', () => {
  const sheet = { game, config: plainConfig(), skill: {}, enemy: { base: {}, accuracyTarget: 1200 } };
  const result = compareLoadouts(
    sheet,
    { buffs: {} },
    { changes: [] },
    { changes: [{ stat: 'accuracy', value: 480 }] },
  );
  assert.ok(result.difference >= 0);
  assert.deepEqual(
    result.stats.map(s => s.stat),
    ['accuracy'],
  );
  // The parry rule is off in plainConfig: accuracy adds nothing. With it on, it does from the front,
  // and not from behind, where hits are never parried.
  const parry = position =>
    compareLoadouts(
      { ...sheet, config: defaultConfig(), situation: { position } },
      { buffs: {} },
      { changes: [] },
      { changes: [{ stat: 'accuracy', value: 480 }] },
    );
  assert.ok(parry('front').difference > 0);
  assert.equal(parry('back').difference, 0);
});

test('H: a 180-second fight with cooldowns, combat speed and buff uptime', () => {
  const skills = [
    { id: 'big', name: 'Big', priority: 0, coefficient: 3, hits: 1, animationSeconds: 1, cooldownSeconds: 10 },
    { id: 'filler', name: 'Filler', priority: 1, coefficient: 1, hits: 1, animationSeconds: 1, cooldownSeconds: 0 },
  ];
  const input = {
    layers: { game },
    party: [{ buff: chanter, from: 'm1' }],
    uptimeMode: 'realistic',
    enemy: {},
    config: plainConfig(),
    skills,
    seconds: 180,
  };
  const fight = runRotation(input);
  const big = fight.skills.find(s => s.id === 'big'),
    filler = fight.skills.find(s => s.id === 'filler');
  assert.equal(big.casts, 18);
  assert.equal(big.casts + filler.casts, 180);
  assert.ok(Math.abs(fight.dps - fight.total / 180) < 1e-9);
  assert.ok(fight.peak >= fight.dps);
  assert.ok(Math.abs(fight.uptimes.find(u => u.id === 'mantra').uptime - 60 / 180) < 1e-9);
  // Combat speed halves the animation, not the cooldown.
  const fast = runRotation({
    ...input,
    layers: { game, equipment: layerOf([{ stat: 'combatSpeed', value: 1 }], 'equipment') },
  });
  assert.equal(fast.skills.find(s => s.id === 'big').casts, 18);
  assert.equal(
    fast.skills.reduce((n, s) => n + s.casts, 0),
    360,
  );
  const times = skillTimes(
    { animationSeconds: 1, cooldownSeconds: 10 },
    { combatSpeed: 1, cooldownReduction: 0.2 },
    plainConfig(),
  );
  assert.equal(times.animation, 0.5);
  assert.equal(times.cooldown, 8);
  // The Assault stigmas keep their cooldown whatever the reduction, one of each class.
  const fixed = skillData.filter(s => s.cooldownFixed);
  assert.equal(fixed.length, 9);
  assert.equal(new Set(fixed.map(s => s.class)).size, 9);
  for (const s of fixed)
    assert.equal(skillTimes(s, { cooldownReduction: 0.2 }, plainConfig()).cooldown, s.cooldownSeconds, s.id);
  // A self buff from a skill is up from its cast.
  const shout = { id: 'shout', target: 'self', effects: [{ stat: 'damageBoost', value: 0.2 }], durationSeconds: 5 };
  const own = runRotation({
    ...input,
    party: [],
    selfBuffs: { shout },
    skills: [{ ...skills[0], buff: 'shout' }, skills[1]],
  });
  assert.ok(own.total > runRotation({ ...input, party: [] }).total);
  // Against a player the whole rotation keeps the share of the pvp-damage formula, against a boss all.
  const whole = plainConfig();
  whole.params['pvp-damage'] = { share: 1 };
  const total = (pvp, config) => runRotation({ ...input, situation: { pvp }, config }).total;
  assert.ok(Math.abs(total(true, plainConfig()) / total(true, whole) - 0.5) < 1e-9);
  assert.equal(total(false, plainConfig()), total(false, whole));
  assert.ok(Math.abs(own.uptimes.find(u => u.id === 'shout').uptime - (18 * 5) / 180) < 1e-9);
});

test('I: the simulation agrees with the expected damage and repeats with its seed', () => {
  const ctx = context({ stats: combine({ game }).values, skill: { hits: 2 }, config: defaultConfig() });
  const e = expected(ctx);
  const run = simulate(ctx, 40000, 'odyle');
  assert.ok(Math.abs(run.mean - e.perCast) / e.perCast < 0.02, `${run.mean} vs ${e.perCast}`);
  assert.deepEqual(simulate(ctx, 500, 7), simulate(ctx, 500, 7));
  assert.notDeepEqual(simulate(ctx, 500, 7).mean, simulate(ctx, 500, 8).mean);
  assert.ok(Math.abs(run.frequency.critical - ctx.chances.critical) < 0.02);
  assert.ok(run.min <= run.median && run.median <= run.p95 && run.p95 <= run.max);
  assert.equal(
    run.histogram.reduce((n, b) => n + b.count, 0),
    40000,
  );
  const a = rng('x'),
    b = rng('x');
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});

test('J: every stage names its formula and variant', () => {
  const ctx = context({ stats: combine({ game }).values, config: defaultConfig() });
  const b = breakdown(ctx, 'avg', { critical: true, perfect: true, double: true, extra: 2, blocked: true });
  for (const s of b.stages) {
    assert.ok(s.formula, s.id);
    assert.ok(s.variant, s.id);
  }
  assert.deepEqual(
    b.stages.map(s => s.id),
    ['weapon', 'attack', 'skill', 'perfect', 'defense', 'modifiers', 'critical', 'double', 'multihit', 'block'],
  );
});

test('the build optimizer reaches targets first and stops when asked for the least', () => {
  const sheet = { game, config: defaultConfig(), skill: {}, enemy: { base: {}, accuracyTarget: 800 } };
  const slots = [1, 2, 3, 4].map(i => ({
    id: 'stone' + i,
    options: [
      { stat: 'accuracyBonus', value: 30 },
      { stat: 'attack', value: 10 },
    ],
  }));
  const least = optimizeBuild(sheet, { buffs: {} }, slots, 'minimum');
  assert.ok(least.met.accuracy);
  assert.equal(least.picks.length, 3, '720 + 3 × 30 reaches 800');
  assert.ok(least.picks.every(p => p.option.stat === 'accuracyBonus'));
  const most = optimizeBuild({ ...sheet, enemy: { base: {} } }, { buffs: {} }, slots, 'theoretical');
  assert.equal(most.picks.length, 4);
  assert.ok(most.after.score > most.before.score);
});

test('party compositions rank by what their buffs give the character', () => {
  const catalog = { buffs: { mantra: chanter, sunder } };
  const sheet = { game, config: plainConfig(), skill: {}, party: { members: [], uptimeMode: 'full' } };
  const ranked = rankParties(sheet, catalog, {
    classes: ['Chanter', 'Templar', 'Ranger'],
    size: 3,
    maxSame: 1,
    buffsOf: c => (c === 'Chanter' ? ['mantra'] : c === 'Ranger' ? ['sunder'] : []),
  });
  assert.equal(ranked.tried, 3);
  assert.deepEqual(ranked.compositions[0].classes.sort(), ['Chanter', 'Ranger']);
  assert.ok(ranked.compositions[0].gain > 0);
});

test('the store keeps what fits, merges imports and refuses other files', () => {
  const clean = cleanStore({
    config: { variants: { attack: 'bonus-after', nope: 'x' }, params: { attack: { x: 'a', y: 2 } } },
    custom: {
      buffs: [
        {
          id: 'my-buff',
          effects: [
            { stat: 'damageBoost', value: 0.05 },
            { stat: 'nope', value: 1 },
          ],
        },
        { id: '' },
      ],
    },
    characters: {
      'eu/2304/AAAAAAAAAAAA': {
        loadouts: [
          {
            id: 'a',
            name: 'A',
            changes: [
              { stat: 'attack', value: '10' },
              { stat: 'x', value: 1 },
            ],
          },
        ],
      },
      'bad key': {},
    },
  });
  assert.deepEqual(clean.config.variants, { attack: 'bonus-after' });
  assert.deepEqual(clean.config.params, { attack: { y: 2 } });
  assert.equal(clean.custom.buffs.length, 1);
  assert.equal(clean.custom.buffs[0].effects.length, 1);
  assert.equal(clean.custom.buffs[0].confidence, 'USER');
  assert.deepEqual(Object.keys(clean.characters), ['eu/2304/AAAAAAAAAAAA']);
  assert.deepEqual(clean.characters['eu/2304/AAAAAAAAAAAA'].loadouts[0].changes, [
    { stat: 'attack', value: 10, note: '' },
  ]);
  const merged = importStore(emptyStore(), exportStore(clean));
  assert.deepEqual(merged.characters, clean.characters);
  assert.throws(() => importStore(emptyStore(), '{"x":1}'), /no calculator export/);
  assert.throws(() => importStore(emptyStore(), 'not json'));
  assert.equal(newSheet({ name: 'Kai', class: 'Gladiator' }).loadouts[0].id, 'game');
  const memory = new Map();
  const storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  assert.ok(saveStore(storage, clean));
  assert.deepEqual(loadStore(storage), clean);
  assert.deepEqual(loadStore({ getItem: () => '{bad' }), emptyStore());
});

test('the defaults follow the research: defence once per use, perfect at the maximum roll, multi-hit by 5 %', () => {
  const stats = { weaponMin: 100, weaponMax: 300, perfectChance: 1, multiHitChance: 0 };
  const config = { ...defaultConfig(), variants: { 'block-chance': 'none' } };
  const at = (skill, enemy = {}, situation = {}) => context({ stats, enemy, skill, situation, config });
  // Defence 1000 takes 0.1 × 1000 = 100 from a use: 50 from each of two hits.
  const one = at({ coefficient: 1, hits: 1 }, { defense: 1000 });
  const two = at({ coefficient: 1, hits: 2 }, { defense: 1000 });
  assert.equal(breakdown(one, 'max').stages.find(s => s.id === 'defense').value, 200);
  assert.equal(breakdown(two, 'max').stages.find(s => s.id === 'defense').value, 250);
  // A −30 % Defense debuff lowers the base Defense.
  const debuff = at({ coefficient: 1, hits: 1 }, { defense: 1000, defenseIncrease: -0.3 });
  assert.equal(breakdown(debuff, 'max').stages.find(s => s.id === 'defense').value, 230);
  // A perfect hit rolls the maximum, about 5 % more: the minimum roll's perfect hit is the maximum's.
  const perfect = breakdown(at({ coefficient: 1, hits: 1 }), 'min', { perfect: true });
  assert.equal(perfect.damage, 300 * 1.05);
  // Each extra hit of a multi-hit adds 5 %; 20 % of hits multi-hit with no Multi-hit Chance.
  const multi = at({ coefficient: 1, hits: 1 });
  assert.equal(multi.chances.multi, 0.2);
  assert.deepEqual(multi.multiBonus, [0, 0.05, 0.1, 0.15, 0.2]);
  // Critical damage is 150 % in PvE, 125 % in PvP.
  assert.equal(at({}).critMultiplier, 1.5);
  assert.equal(at({}, {}, { pvp: true }).critMultiplier, 1.25);
});

test('a debuff below the boss own tolerance still adds; resists stop at 0', () => {
  const out = debuffed({ pveDamageTolerance: 0.05, criticalResist: 100 }, [
    { stat: 'pveDamageTolerance', value: -0.21 },
    { stat: 'criticalResist', value: -300 },
  ]);
  assert.equal(Math.round(out.pveDamageTolerance * 100) / 100, -0.16);
  assert.equal(out.criticalResist, 0);
});

test('a class buff reaches whom it says, at the character skill level', () => {
  const buff = {
    id: 'x',
    class: 'Gladiator',
    skill: 'Counter',
    skillName: 'Counter',
    target: 'party',
    effects: [
      { stat: 'pveDamageBoost', value: 0.2, appliesTo: 'player' },
      { stat: 'frontDamageBoost', value: 0.1, appliesTo: 'player', only: 'self' },
    ],
    levels: [
      {
        level: 1,
        effects: [
          { stat: 'pveDamageBoost', value: 0.1, appliesTo: 'player' },
          { stat: 'frontDamageBoost', value: 0.02, appliesTo: 'player', only: 'self' },
        ],
      },
      {
        level: 21,
        effects: [
          { stat: 'pveDamageBoost', value: 0.2, appliesTo: 'player' },
          { stat: 'frontDamageBoost', value: 0.1, appliesTo: 'player', only: 'self' },
        ],
      },
    ],
  };
  const member = changes([{ buff, from: 'm1', uptime: 1 }]).player.map(c => c.stat);
  const own = changes([{ buff, from: 'self', uptime: 1 }]).player.map(c => c.stat);
  assert.deepEqual(member, ['pveDamageBoost']);
  assert.deepEqual(own, ['pveDamageBoost', 'frontDamageBoost']);
  const at11 = buffAt(buff, 11);
  assert.equal(at11.effects[0].value, 0.15);
  assert.equal(at11.level, 11);
  assert.equal(buffAt(buff, 40).effects[0].value, 0.2);
  // A skill's flat damage between level 1 and its highest published level.
  assert.equal(flatAt({ flat: 100, flatLevel: 1, flatMax: 500, maxLevel: 41 }, 21), 300);
  assert.equal(flatAt({ flat: 100, flatByLevel: [100, 150, 210] }, 2), 150);
  assert.equal(flatAt({ flat: 100 }, 30), 100);
});

test('the character window: PLAYNC values as the window shows them, and the engine values out of the totals', () => {
  const w = windowFromProfile(profile);
  // (average roll 550 + armour Attack 200) × (1 + 5 %), as the game's window adds it up.
  assert.equal(w.attack, 788);
  assert.equal(w.weaponMin, 500);
  assert.equal(w.weaponMax, 600);
  assert.equal(w.attackIncrease, 0.05);
  assert.equal(w.critical, 150);
  assert.equal(w.accuracy, 620, 'Accuracy with its bonus');
  assert.equal(w.damageBoost, 0.06);
  assert.equal(w.pveAccuracy, 100);
  const layer = windowLayer({ values: w, typed: ['attack'] });
  assert.ok(Math.abs(layer.values.attack - 200) < 0.5, 'the window Attack without the roll and the increase');
  assert.equal(layer.values.weaponMin, 500);
  assert.equal(layer.values.attackIncrease, 0.05);
  assert.equal(layer.values.critical, 150);
  assert.equal(layer.entries.find(e => e.stat === 'attack').note, 'window');
  assert.equal(layer.entries.find(e => e.stat === 'critical').note, 'plaync');
  assert.equal(layer.split.weapon, 550);
  assert.equal(layer.split.low, false);
  const low = windowLayer({ values: { attack: 100, weaponMin: 500, weaponMax: 600 }, typed: [] });
  assert.equal(low.split.low, true);
  assert.equal(low.values.attack, undefined, 'no negative Attack');
  // Typed values stay over PLAYNC's; the others follow PLAYNC.
  const kept = windowUpdate({ values: { attack: 900, critical: 10, gone: 1 }, typed: ['attack', 'gone'] }, w);
  assert.equal(kept.values.attack, 900);
  assert.equal(kept.values.critical, 150);
  assert.deepEqual(kept.typed, ['attack', 'gone']);
  assert.deepEqual(windowUpdate({ values: {}, typed: ['attack'] }, w).typed, []);
});

test('the store keeps characters of the armory and of the player, each with its window', () => {
  assert.ok(isSheetKey('eu/2304/AAAAAAAAAAAA'));
  assert.ok(isSheetKey('own/mabc12'));
  assert.ok(!isSheetKey('own/x'));
  assert.ok(!isSheetKey('own/ABC123'));
  assert.deepEqual(sourceOf('eu/2304/AAAAAAAAAAAA'), { region: 'eu', serverId: '2304', characterId: 'AAAAAAAAAAAA' });
  assert.equal(sourceOf('own/mabc12'), null);
  const clean = cleanStore({
    characters: {
      'own/mabc12': {
        name: 'Mine',
        class: 'Ranger',
        level: '44.6',
        window: { values: { attack: '1200', nope: 5, critical: 'x' }, typed: ['attack', 'critical', 'nope'] },
      },
      'own/x': {},
    },
  });
  assert.deepEqual(Object.keys(clean.characters), ['own/mabc12']);
  const sheet = clean.characters['own/mabc12'];
  assert.equal(sheet.level, 45);
  assert.deepEqual(sheet.window, { values: { attack: 1200 }, typed: ['attack'] });
  const own = ownSheet({ name: 'Kai', cls: 'Gladiator', level: 45 });
  assert.deepEqual(own.window, { values: {}, typed: [] });
  assert.equal(own.class, 'Gladiator');
  const loaded = newSheet({ ...profile, level: 45, server: 'Lumiel' });
  assert.equal(loaded.window.values.attack, 788);
  assert.deepEqual(loaded.window.typed, []);
  assert.equal(loaded.server, 'Lumiel');
});

test('a character of the player works from its window, with every skill of its class', () => {
  const store = emptyStore();
  const sheet = ownSheet({ name: 'Kai', cls: 'Gladiator', level: 45 });
  sheet.window = { values: { attack: 2100, weaponMin: 900, weaponMax: 1100, attackIncrease: 0.05 }, typed: ['attack'] };
  const own = profileOf(sheet, null, true);
  const catalog = catalogOf(store, own);
  const skills = characterSkills(own, catalog);
  const known = Object.values(catalog.skills).filter(s => s.class === 'Gladiator' && !s.custom);
  assert.ok(known.length > 0);
  assert.equal(skills.length, known.length);
  const one = known.find(s => s.flatMax) || known[0];
  const atOne = characterSkills(own, catalog, { [one.id]: { level: 1 } }).find(s => s.id === one.id);
  assert.equal(atOne.level, 1);
  assert.equal(atOne.flat, flatAt(one, 1));
  const built = modelSheet(sheet, own, store, catalog);
  assert.ok(Math.abs(built.game.values.attack - 1000) < 1e-6, '2100 / 1.05 - 1000');
  assert.equal(built.game.values.weaponMax, 1100);
  // A loadout's in-game value of 2.5.0 is left out: the window holds it now.
  sheet.loadouts[0].overrides = { attack: 5 };
  assert.ok(Math.abs(modelSheet(sheet, own, store, catalog).game.values.attack - 1000) < 1e-6);
});

// A character of the player's own with a typed window, as the page evaluates it.
function ownCharacter(cls, situation = {}) {
  const store = emptyStore();
  const sheet = ownSheet({ name: 'Kai', cls, level: 45 });
  sheet.window = { values: { attack: 2100, weaponMin: 900, weaponMax: 1100 }, typed: ['attack'] };
  Object.assign(sheet.situation, situation);
  const own = profileOf(sheet, null, true);
  const catalog = catalogOf(store, own);
  return { store, sheet, own, catalog, built: () => modelSheet(sheet, own, store, catalog) };
}
const damageOf = (cls, skill, situation) => {
  const c = ownCharacter(cls, situation);
  c.sheet.skill = skill;
  const built = c.built();
  assert.equal(built.skill.id, skill);
  return evaluate(built.model, c.catalog).damage.perCast;
};

test('the game data name classes, sources and buffs that exist', () => {
  assert.equal(classNames.length, 9);
  const unique = list => assert.equal(new Set(list.map(x => x.id)).size, list.length);
  [skillData, buffData, bossData].forEach(unique);
  const known = (list, sources, what) =>
    list.forEach(i => assert.ok(Number.isInteger(i) && sources[i], `${what}: source ${i}`));
  for (const s of skillData) {
    assert.ok(classNames.includes(s.class), s.id);
    assert.ok(s.sources.length, s.id);
    known(s.sources, skillSources, s.id);
    if (s.pvpScale === undefined) continue;
    assert.ok(s.pvpScale > 0 && s.pvpScale < 2, s.id);
    assert.notEqual(s.confidence, 'VERIFIED', `${s.id}: a derived share is never official`);
    assert.match(s.note, /derived/, s.id);
  }
  const ids = new Set(buffData.map(b => b.id));
  for (const b of buffData) {
    assert.ok(classNames.includes(b.class), b.id);
    known(b.sources, skillSources, b.id);
    b.replaces.forEach(id => assert.ok(ids.has(id), `${b.id} replaces ${id}`));
    for (const l of b.levels || []) assert.equal(l.effects.length, b.effects.length, `${b.id} level ${l.level}`);
  }
  for (const r of stackingRules) {
    r.appliesTo.forEach(id => assert.ok(ids.has(id), `a rule names ${id}`));
    known(r.sources, skillSources, r.rule);
  }
  for (const b of bossData) {
    known(b.sources, bossSources, b.id);
    for (const d of b.difficulties) for (const s of Object.values(d.stats)) known(s.sources, bossSources, b.id);
  }
  for (const id of removedSkills) assert.ok(!skillData.some(s => s.id === id), id);
});

test('the Brawler works as a class: every skill deals damage, its own buffs raise it', () => {
  const c = ownCharacter('Brawler', { position: 'front' });
  const built = c.built();
  assert.equal(built.skills.length, skillData.filter(s => s.class === 'Brawler').length);
  assert.ok(built.skills.length >= 20);
  for (const s of built.skills) assert.ok(damageOf('Brawler', s.id, { position: 'front' }) > 0, s.id);
  c.sheet.skill = 'brawler.exploding-fist';
  const plain = evaluate(c.built().model, c.catalog).damage.perCast;
  c.sheet.own = ['brawler-rampage'];
  const raging = evaluate(c.built().model, c.catalog).damage.perCast;
  assert.ok(raging > plain * 1.2, 'Rampage: front and PvE damage');
});

test('a patch that changes PvE damage alone moves PvE and not PvP', () => {
  const stats = { weaponMin: 500, weaponMax: 600, attack: 1000 };
  const of = (skill, pvp) => expectedHit(context({ stats, skill, situation: { pvp }, config: plainConfig() }));
  const before = { coefficient: 2, flat: 100 };
  const after = { coefficient: 2.6, flat: 130, pvpScale: 1 / 1.3 };
  assert.ok(Math.abs(of(after, false) / of(before, false) - 1.3) < 1e-9);
  assert.ok(Math.abs(of(after, true) / of(before, true) - 1) < 1e-9);
  // Without the field both follow the tooltip.
  assert.equal(of(before, true), of({ ...before, pvpScale: 1 }, true));
  // The database: Keen Strike's coefficient was 43 % before the 16 Dec 2026 patch (+30 % in PvE).
  const keen = skillData.find(s => s.id === 'gladiator.keen-strike');
  assert.equal(keen.coefficient, 0.559);
  assert.ok(Math.abs(keen.coefficient * keen.pvpScale - 0.43) < 1e-4);
  assert.ok(damageOf('Gladiator', keen.id, { pvp: true }) < damageOf('Gladiator', keen.id, { pvp: false }));
  // A change of both modes has no share: Punishment, an instant cast now.
  assert.equal(skillData.find(s => s.id === 'templar.punishment').pvpScale, undefined);
  // The reader's own share is kept with the skill's other changes.
  const c = ownCharacter('Gladiator');
  c.sheet.skillEdits = { [keen.id]: { pvpScale: 0.5 } };
  const kept = cleanStore({ characters: { 'own/mabc12': c.sheet } }).characters['own/mabc12'];
  assert.deepEqual(kept.skillEdits, { [keen.id]: { pvpScale: 0.5 } });
});

test('a hit on a player keeps about half since 23 December 2026, at the end of the hit', () => {
  const stats = { weaponMin: 500, weaponMax: 600, attack: 1000 };
  const of = (pvp, config = plainConfig()) => context({ stats, situation: { pvp }, config });
  const all = plainConfig();
  all.params['pvp-damage'] = { share: 1 };
  assert.ok(Math.abs(expectedHit(of(true)) / expectedHit(of(true, all)) - 0.5) < 1e-9);
  assert.equal(expectedHit(of(false)), expectedHit(of(false, all)), 'PvE is left alone');
  const stages = pvp => breakdown(of(pvp)).stages.map(s => s.id);
  assert.equal(stages(true).at(-1), 'pvp');
  assert.ok(!stages(false).includes('pvp'));
  // The simulation takes the same stages.
  const halved = simulate(of(true), 2000, 7).mean,
    whole = simulate(of(true, all), 2000, 7).mean;
  assert.ok(Math.abs(halved / whole - 0.5) < 1e-9);
});

test('the skills the patch of 23 December changed moved in PvE by its percentages, not in PvP', () => {
  // The tooltips before it (coefficient, flat damage, flat damage at the highest level), the share of
  // them dealt in PvP then, and what the patch made of the PvE damage.
  const before = {
    'sorcerer.hellfire': [4.411, 1898, 10558, 1, 0.8],
    'sorcerer.bittercold-wind': [12.94, 1329, 28726, 1, 0.8],
    'sorcerer.frost': [0.94, 178, undefined, 1, 1.2],
    'sorcerer.delayed-explosion': [1.89, 1116, 3538, 1, 1.1],
    'sorcerer.flame-arrow': [0.63, 62, undefined, 1, 1.05],
    'cleric.noble-aura': [0.97, 520, undefined, 0.9072, 1.5],
    'brawler.full-force': [3.75, 2283, 9765, 1, 0.85],
    'brawler.ground-smash': [1.5, 294, undefined, 1, 1.2],
    'brawler.roundhouse': [0.75, 71, undefined, 1, 1.1],
  };
  for (const [id, [coefficient, flat, flatMax, share, factor]] of Object.entries(before)) {
    const s = skillData.find(x => x.id === id);
    assert.ok(Math.abs(s.coefficient / coefficient - factor) < 1e-4, id);
    assert.ok(Math.abs(s.flat - flat * factor) <= 0.5, `${id}: flat ${s.flat}`);
    if (flatMax === undefined) assert.equal(s.flatMax, undefined, id);
    else assert.ok(Math.abs(s.flatMax - flatMax * factor) <= 0.5, `${id}: flatMax ${s.flatMax}`);
    assert.ok(Math.abs((s.coefficient * s.pvpScale) / (coefficient * share) - 1) < 1e-3, id);
  }
});

test('the party buffs of Season 2: the values of each level, the caster apart from the party', () => {
  const at = (id, level) =>
    buffAt(
      buffData.find(b => b.id === id),
      level,
    ).effects.map(e => e.value);
  assert.deepEqual(at('gladiator-experienced-counterstrike', 1), [0.004, 0.002, 0.004]);
  assert.deepEqual(at('gladiator-experienced-counterstrike', 20), [0.08, 0.04, 0.08]);
  assert.deepEqual(at('templar-fury', 20).slice(0, 2), [0.1, 0.05]);
  assert.deepEqual(at('chanter-undefeated-mantra', 11), [0.105, 0.105, 0.0525]);
  assert.deepEqual(at('cleric-light-of-protection', 25), [0.175, 0.175, 0.0875]);
  const storm = buffData.find(b => b.id === 'chanter-power-of-the-storm');
  const given = from => changes([{ buff: storm, from, uptime: 1 }]).player.map(c => [c.stat, c.value]);
  assert.deepEqual(given('self'), [
    ['combatSpeed', 0.2],
    ['cooldownReduction', 0.2],
  ]);
  assert.deepEqual(given('m1'), [
    ['combatSpeed', 0.1],
    ['cooldownReduction', 0.1],
  ]);
});

test('a sheet kept before Season 2 still opens, with the skills and buffs that are gone', () => {
  const row = (id, extra) => ({ id, name: id, enabled: true, priority: 0, buff: '', source: 'character', ...extra });
  const old = {
    characters: {
      'own/mabc12': {
        ...ownSheet({ name: 'Old', cls: 'Spiritmaster', level: 45 }),
        window: { values: { attack: 2100, weaponMin: 900, weaponMax: 1100 }, typed: ['attack'] },
        skill: 'spiritmaster.spirit-s-descent',
        skillEdits: {
          'spiritmaster.spirit-s-descent': { coefficient: 3 },
          'spiritmaster.cold-shock': { coefficient: 1.5, canCrit: false },
        },
        own: ['gladiator-ruinous-blow-prepare-for-battle', 'spiritmaster-spirit-strike'],
        party: {
          members: [{ id: 'm1', class: 'Chanter', buffs: ['chanter-sprint-mantra', 'chanter-undefeated-mantra'] }],
        },
        boss: { id: 'afflicted-bakarma', difficulty: 'conquest', overrides: {} },
        rotation: {
          skills: [
            row('spiritmaster.spirit-s-descent'),
            row('spiritmaster.cold-shock', { buff: 'gladiator-ruinous-blow-prepare-for-battle' }),
          ],
          seconds: 60,
        },
      },
    },
  };
  const memory = new Map([['odyle.calc', JSON.stringify(old)]]);
  const store = loadStore({ getItem: k => memory.get(k) ?? null });
  const sheet = store.characters['own/mabc12'];
  assert.ok(sheet, 'the character is still there');
  assert.equal(sheet.name, 'Old');
  assert.deepEqual(
    sheet.rotation.skills.map(s => s.id),
    ['spiritmaster.cold-shock'],
  );
  const own = profileOf(sheet, null, true);
  const catalog = catalogOf(store, own);
  const built = modelSheet(sheet, own, store, catalog);
  assert.ok(built.skill && built.skill.id !== 'spiritmaster.spirit-s-descent', 'another skill stands in');
  assert.equal(built.skills.find(s => s.id === 'spiritmaster.cold-shock').coefficient, 1.5, 'own changes stay');
  assert.equal(built.boss.id, 'afflicted-bakarma');
  const ev = evaluate(built.model, catalog);
  assert.ok(ev.damage.perCast > 0);
  const fight = rotationOf(built.model, catalog);
  assert.ok(Number.isFinite(fight.dps) && fight.dps > 0);
  // An export of those days is read the same way.
  assert.ok(importStore(emptyStore(), exportStore(old)).characters['own/mabc12']);
});

test('the bosses of Season 2 say what is known, and nothing else', () => {
  const catalog = catalogOf(emptyStore());
  const bakarma = catalog.bosses.find(b => b.id === 'afflicted-bakarma'),
    emon = catalog.bosses.find(b => b.id === 'submerged-emon');
  const gates = b => b.difficulties.map(d => d.combatPower);
  assert.deepEqual(gates(bakarma), [180000, 180000, 220000]);
  assert.deepEqual(gates(emon), [180000, 210000, 240000]);
  for (const b of [bakarma, emon])
    for (const d of b.difficulties)
      assert.deepEqual(
        Object.keys(d.stats).filter(k => k !== 'enrageSeconds'),
        [],
      );
  assert.ok(!bossData.some(b => b.difficulties.some(d => 'itemLevel' in d)), 'no gate is an item level');
});
