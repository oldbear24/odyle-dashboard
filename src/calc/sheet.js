// A character's stored sheet (store.js) turned into what the model evaluates (model.js): the base
// layer from its character window (window.js), the active loadout's changes (its item swaps
// included), the enemy from the boss chosen, the skill chosen with the reader's changes, the
// consumables on and the formula settings. Pure; app/calc.js calls it on every change.
import { loadoutChanges } from './stats.js';
import { windowLayer } from './window.js';
import { defaultConfig } from './formulas.js';
import { bossOf, enemyOf, characterSkills } from './catalog.js';

export const loadoutOf = (sheet, id) =>
  sheet.loadouts.find(l => l.id === id) || sheet.loadouts.find(l => l.id === sheet.active) || sheet.loadouts[0];

// The config the reader set, over the defaults (stacking groups included).
export function configOf(store) {
  const d = defaultConfig(),
    c = store?.config;
  return c ? { variants: { ...c.variants }, params: { ...c.params }, stacking: { ...d.stacking, ...c.stacking } } : d;
}

// The skill chosen: the one of the character's skills with that id, else the first.
export function skillOf(skills, id) {
  return skills.find(s => s.id === id) || skills[0] || null;
}

// The profile a sheet works with: the armory's when it was fetched, else one made of the sheet
// (own: a character of the player's own, whose skills are all its class's in the database).
export function profileOf(sheet, profile, own = false) {
  if (profile) return profile;
  return {
    own,
    name: sheet?.name || '',
    class: sheet?.class || '',
    level: sheet?.level || 1,
    server: sheet?.server || '',
    gear: [],
    skills: [],
  };
}

// What model.js evaluates, and the pieces the pages show beside it: { model, skills, skill, boss,
// game, loadout }. loadoutId picks another loadout than the active one (a comparison). The
// character window is the base; values a loadout of 2.5.0 kept as in-game values are left out,
// the window holding them now.
export function modelSheet(sheet, profile, store, catalog, loadoutId = '') {
  const game = windowLayer(sheet.window);
  const loadout = loadoutOf(sheet, loadoutId);
  const skills = characterSkills(profile, catalog, sheet.skillEdits);
  const skill = skillOf(skills, sheet.skill);
  const boss = sheet.boss ? bossOf(catalog, sheet.boss.id) : null;
  const enemy = boss ? enemyOf(boss, sheet.boss.difficulty, sheet.boss.overrides) : { base: {}, known: {} };
  const consumables = catalog.consumables.filter(c => sheet.consumables.includes(c.id)).map(c => ({ ...c, on: true }));
  const rotationSkills = sheet.rotation.skills.map(r => {
    const known = skills.find(s => s.id === r.id);
    return known && r.source !== 'own'
      ? { ...known, enabled: r.enabled, priority: r.priority, buff: r.buff || known.buff }
      : r;
  });
  return {
    model: {
      game,
      loadout: { changes: loadoutChanges(loadout, profile), overrides: {} },
      party: sheet.party,
      own: sheet.own,
      consumables,
      enemy,
      situation: sheet.situation,
      config: configOf(store),
      skill: skill || {},
      rotation: { ...sheet.rotation, skills: rotationSkills },
    },
    skills,
    skill,
    boss,
    game,
    loadout,
  };
}
