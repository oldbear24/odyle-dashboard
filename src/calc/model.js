// The calculator's state evaluated (spec 3, 20, 26): one function turns everything the reader set up
// (the character's game stats, a loadout's changes, the party's buffs, consumables, the character's
// own buffs, the enemy, the skill and the rotation) into final stats with their sources, the enemy's
// stats after debuffs, a skill's expected damage and the rotation's DPS. Every page and the optimizer
// read results from here, so no page computes damage on its own (spec 2). Pure functions.
//
// sheet: {
//   game:        stats.js gameLayer() of the profile
//   loadout:     { changes: [{ stat, value, note }], overrides: { key: value } }
//   party:       { members: [{ id, class, buffs: [buff ids] }], rules, uptimeMode }
//   own:         [buff ids] the character's own buffs switched on (temporary)
//   consumables: [{ id, name, effects: [{ stat, value }], on }]
//   enemy:       { base: { stat: value }, accuracyTarget, criticalTarget } (bosses.js enemyOf)
//   situation, config, skill (engine.js), rotation: { skills, seconds, resource } }
// catalog: { buffs: { id: buff } } (data/buffs.js plus the reader's own)
import { combine, layerOf, gameLayer } from './stats.js';
import { resolve, changes, debuffed } from './buffs.js';
import { context, expected, perCast } from './engine.js';
import { runRotation } from './rotation.js';

// The enabled buffs of the party and the character's own as resolve() takes them.
export function enabledBuffs(sheet, catalog) {
  const list = [];
  for (const m of sheet.party?.members || [])
    for (const id of m.buffs || []) if (catalog.buffs[id]) list.push({ buff: catalog.buffs[id], from: m.id });
  const own = [];
  for (const id of sheet.own || []) if (catalog.buffs[id]) own.push({ buff: catalog.buffs[id], from: 'self' });
  return { party: list, own };
}

// The layers before the party's and the character's own buffs: game, the loadout, consumables, and
// extra (a what-if change the optimizer tries, as part of the equipment layer).
export function baseLayers(sheet, extra = []) {
  const consumables = [];
  for (const c of sheet.consumables || [])
    if (c.on) for (const e of c.effects || []) consumables.push({ ...e, note: c.id });
  return {
    game: sheet.game || gameLayer(null),
    equipment: layerOf([...(sheet.loadout?.changes || []), ...extra], 'equipment'),
    consumables: layerOf(consumables, 'consumables'),
  };
}

// Everything at once, with the buffs at their average uptime (spec 19: full or realistic) or all up
// together (burst): { stats, by, entries, enemy, buffs: { active, dropped }, ctx, damage }.
export function evaluate(sheet, catalog, { extra = [], skill = sheet.skill, mode, damage = true } = {}) {
  const uptimeMode = mode || sheet.party?.uptimeMode || 'realistic';
  const { party, own } = enabledBuffs(sheet, catalog);
  const resolved = resolve([...party, ...own], sheet.party?.rules, uptimeMode);
  const ch = changes(resolved.active);
  const isOwn = c => c.note.endsWith('|self');
  const layers = {
    ...baseLayers(sheet, extra),
    party: layerOf(
      ch.player.filter(c => !isOwn(c)),
      'party',
    ),
    temporary: layerOf(ch.player.filter(isOwn), 'temporary'),
  };
  const final = combine(layers, sheet.loadout?.overrides);
  const enemy = debuffed(enemyStats(sheet.enemy), ch.enemy);
  const ctx = context({ stats: final.values, enemy, skill, situation: sheet.situation, config: sheet.config });
  return { ...final, layers, enemy, buffs: resolved, ctx, damage: damage ? expected(ctx) : null };
}

// The enemy's stats as the engine reads them: the profile's base values and its accuracy target.
export function enemyStats(enemy) {
  const base = { ...(enemy?.base || {}) };
  if (Number(enemy?.accuracyTarget) > 0 && !base.accuracyTarget) base.accuracyTarget = Number(enemy.accuracyTarget);
  return base;
}

// The rotation's fight with this sheet (spec 25): runRotation's answer, or null without skills.
export function rotationOf(sheet, catalog, { extra = [], random = null, mode } = {}) {
  const skills = sheet.rotation?.skills || [];
  if (!skills.some(s => s.enabled !== false)) return null;
  const { party, own } = enabledBuffs(sheet, catalog);
  const selfBuffs = {};
  for (const s of skills) if (s.buff && catalog.buffs[s.buff]) selfBuffs[s.buff] = catalog.buffs[s.buff];
  // The character's own buffs switched on outside the rotation are up the whole fight.
  const always = own.map(x => ({ ...x, buff: { ...x.buff, cooldownSeconds: 0 } }));
  return runRotation({
    layers: baseLayers(sheet, extra),
    overrides: sheet.loadout?.overrides,
    party: [...party, ...always],
    selfBuffs,
    rules: sheet.party?.rules,
    uptimeMode: mode || sheet.party?.uptimeMode || 'realistic',
    enemy: enemyStats(sheet.enemy),
    situation: sheet.situation,
    config: sheet.config,
    skills,
    seconds: sheet.rotation?.seconds || 60,
    resource: sheet.rotation?.resource || null,
    random,
  });
}

// The number the optimizer works for (spec 26: for the selected character, boss, party and
// rotation): the rotation's DPS when it has skills, else the selected skill's expected damage per
// cast. { value, kind: 'dps' | 'damage' }.
export function score(sheet, catalog, options = {}) {
  const fight = rotationOf(sheet, catalog, options);
  if (fight) return { value: fight.dps, kind: 'dps', fight };
  return { value: perCast(evaluate(sheet, catalog, { ...options, damage: false }).ctx), kind: 'damage' };
}
