// The calculator's game data in one place: the built-in databases (data/*.js, each value with its
// source and confidence) merged with what the reader made in this browser (store.js custom), and
// what the pages ask of them: a class's buffs, a boss's stats as the engine reads them, a
// character's skills with the database's values and the reader's changes.
import { bosses as builtInBosses } from './data/bosses.js';
import { buffs as builtInBuffs } from './data/buffs.js';
import { skills as builtInSkills } from './data/skills.js';
import { classes } from './data/classes.js';

export { classes };

// { buffs: { id: buff }, skills: { id: skill }, bosses: [boss], consumables: [consumable] }. With a
// profile, the buffs of its class are at the character's skill levels (buffAt).
export function catalogOf(store, profile = null) {
  const custom = store?.custom || {};
  const levels = new Map((profile?.skills || []).map(s => [s.name, Number(s.level) || 0]));
  const buffs = {};
  for (const b of builtInBuffs)
    buffs[b.id] =
      profile?.class && b.class === profile.class && levels.get(b.skillName) ? buffAt(b, levels.get(b.skillName)) : b;
  for (const b of custom.buffs || []) buffs[b.id] = b;
  const skills = {};
  for (const s of [...builtInSkills, ...(custom.skills || [])]) skills[s.id] = s;
  const customBosses = (custom.bosses || []).map(b => ({
    id: b.id,
    name: b.name,
    location: b.location,
    type: 'custom',
    custom: true,
    difficulties: [
      {
        id: 'custom',
        name: '',
        stats: Object.fromEntries(Object.entries(b.stats || {}).map(([k, v]) => [k, { value: v, confidence: 'USER' }])),
        mechanics: [],
      },
    ],
  }));
  return { buffs, skills, bosses: [...builtInBosses, ...customBosses], consumables: custom.consumables || [] };
}

// A buff at a skill level: its effects between the published levels (linear, as the game's
// passive values rise; data/buffs.js), the lowest and highest published level outside them.
export function buffAt(buff, level) {
  const list = buff.levels;
  if (!list?.length || !level) return buff;
  const low = [...list].reverse().find(l => l.level <= level) || list[0],
    high = list.find(l => l.level >= level) || list.at(-1);
  const share = high.level === low.level ? 0 : (level - low.level) / (high.level - low.level);
  const effects = low.effects.map((e, i) => {
    const to = high.effects[i]?.stat === e.stat ? high.effects[i].value : e.value;
    return { ...e, value: Math.round((e.value + (to - e.value) * share) * 1e7) / 1e7 };
  });
  return { ...buff, effects, level: Math.min(Math.max(level, list[0].level), list.at(-1).level) };
}

// What reaches others: a buff counts for a party member's class when an effect reaches beyond the
// caster, for the character's own class when one reaches the caster.
const reaches = (b, who) => (b.effects || []).some(e => e.only !== who);
// The buffs a class brings to its party (its party and enemy ones) and those of the character's own
// class that work on its own damage (its self buffs, auras and debuffs).
export const partyBuffsOf = (catalog, cls) =>
  Object.values(catalog.buffs).filter(b => b.class === cls && b.target !== 'self' && reaches(b, 'self'));
export const ownBuffsOf = (catalog, cls) =>
  Object.values(catalog.buffs).filter(b => b.class === cls && reaches(b, 'party'));

export const bossOf = (catalog, id) => catalog.bosses.find(b => b.id === id) || null;
export function difficultyOf(boss, id) {
  if (!boss) return null;
  return boss.difficulties.find(d => d.id === id) || boss.difficulties[0] || null;
}

// The enemy as the engine reads it (model.js sheet.enemy) from a boss's difficulty and the reader's
// own values for it: { base, accuracyTarget, criticalTarget, known: { stat: confidence } }. Unknown
// values are left out (0 to the engine) and named in known as UNKNOWN.
export function enemyOf(boss, difficulty, overrides = {}) {
  const d = difficultyOf(boss, difficulty);
  const base = {},
    known = {};
  let accuracyTarget = 0,
    criticalTarget = 0;
  for (const [k, s] of Object.entries(d?.stats || {})) {
    const v = s && Number.isFinite(Number(s.value)) && s.value !== null ? Number(s.value) : null;
    known[k] = v === null ? 'UNKNOWN' : s.confidence || 'UNKNOWN';
    if (v === null) continue;
    if (k === 'accuracyTarget') accuracyTarget = v;
    else if (k === 'criticalTarget') criticalTarget = v;
    else base[k] = v;
  }
  for (const [k, v] of Object.entries(overrides || {})) {
    known[k] = 'USER';
    if (k === 'accuracyTarget') accuracyTarget = v;
    else if (k === 'criticalTarget') criticalTarget = v;
    else base[k] = v;
  }
  return { base, accuracyTarget, criticalTarget, known };
}

const slug = text =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
export const skillId = (cls, name) => `${slug(cls)}.${slug(name)}`;

// The defaults of a skill the database knows nothing of: one hit at 100 % of attack, every special
// hit possible, a 1-second animation, no cooldown. All UNKNOWN: the reader is meant to change them.
export const unknownSkill = () => ({
  coefficient: 1,
  flat: 0,
  hits: 1,
  castSeconds: 0,
  animationSeconds: 1,
  cooldownSeconds: 0,
  speedCast: true,
  speedAnimation: true,
  cost: 0,
  canCrit: true,
  canPerfect: true,
  canDouble: true,
  canMultiHit: true,
  pvpScale: 1,
  confidence: 'UNKNOWN',
});

// The character's skills for the calculator: the active skills PLAYNC lists as learned (equipped
// first), each with the database's values when it knows the skill, else unknownSkill(), then the
// reader's custom skills (of the class or of none), the reader's changes over all of them. Each
// { id, name, level, icon, equipped, …values, confidence, edited }.
export function characterSkills(profile, catalog, edits = {}) {
  const cls = profile?.class || '';
  const out = [];
  // A character of the player's own: every skill of its class the database knows, at the level
  // the player set (the database's own level until then).
  if (profile?.own)
    for (const known of Object.values(catalog.skills)) {
      if (known.custom || known.class !== cls) continue;
      const level = Number(edits[known.id]?.level) || known.flatLevel || 1;
      out.push(
        withEdits({ ...unknownSkill(), ...known, flat: flatAt(known, level), level, equipped: false }, edits[known.id]),
      );
    }
  // Active skills, and stigmas (PLAYNC's category Dp) that the database knows as damage skills.
  const learned = (profile?.skills || [])
    .filter(
      s => s.acquired && (s.category === 'Active' || (s.category === 'Dp' && catalog.skills[skillId(cls, s.name)])),
    )
    .sort((a, b) => Number(b.equipped) - Number(a.equipped));
  for (const s of learned) {
    const id = skillId(cls, s.name);
    const known = catalog.skills[id];
    const base = { ...unknownSkill(), ...(known || {}) };
    const level = Number(edits[id]?.level) || Number(s.level) || 1;
    if (known) base.flat = flatAt(known, level);
    out.push(
      withEdits({ ...base, id, name: s.name, class: cls, level, icon: s.icon, equipped: s.equipped }, edits[id]),
    );
  }
  for (const s of Object.values(catalog.skills))
    if (s.custom && (!s.class || s.class === cls) && !out.some(o => o.id === s.id))
      out.push(withEdits({ ...s }, edits[s.id]));
  return out;
}
// A skill's flat damage at a level: the published value of that level, else between level 1 and the
// highest level published (linear: an estimate, the real steps are not even), else level 1's.
export function flatAt(skill, level) {
  if (skill.flatByLevel?.length) return skill.flatByLevel[Math.min(skill.flatByLevel.length, Math.max(1, level)) - 1];
  if (skill.flatMax && skill.maxLevel > (skill.flatLevel || 1)) {
    const from = skill.flatLevel || 1,
      at = Math.min(skill.maxLevel, Math.max(from, level));
    return Math.round(skill.flat + ((skill.flatMax - skill.flat) * (at - from)) / (skill.maxLevel - from));
  }
  return skill.flat || 0;
}
function withEdits(skill, edit) {
  if (!edit || !Object.keys(edit).length) return { ...skill, edited: false };
  return { ...skill, ...edit, edited: true };
}
