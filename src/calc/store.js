// What the calculator keeps in this browser (spec 30): the reader's formula settings, their own
// skills, buffs, bosses and consumables, and per character (one loaded from the armory, keyed
// region/server/id, or one of the player's own, keyed own/<id>) its character window, loadouts,
// party, boss, rotation and checks against the game. Nothing leaves the browser (localStorage, key odyle.calc); export and
// import move it as JSON. Every value read back is checked, so a hand-edited or old file cannot break
// a page: what does not fit is left out.
import { statKeys } from './stats.js';
import { formulaOf } from './formulas.js';
import { isWindowKey, windowFromProfile } from './window.js';
import { removedSkills } from './data/skills.js';

export const storeKey = 'odyle.calc';
export const storeVersion = 1;
const maxLoadouts = 20,
  maxCustom = 200,
  maxChanges = 200,
  maxChecks = 200;

const statSet = new Set(statKeys);
const text = (v, n = 80) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v, low = -1e9, high = 1e9) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : null;
};
const id = v => (typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(v) ? v : '');
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

export const emptyStore = () => ({ v: storeVersion, config: null, custom: emptyCustom(), characters: {} });
export const emptyCustom = () => ({ buffs: [], skills: [], bosses: [], consumables: [] });

// A stat change { stat, value, note }, or null.
function cleanChange(c) {
  if (!c || !statSet.has(c.stat)) return null;
  const value = num(c.value);
  return value === null ? null : { stat: c.stat, value, note: text(c.note, 120) };
}
const cleanChanges = v => list(v, maxChanges).map(cleanChange).filter(Boolean);
function cleanOverrides(v) {
  const out = {};
  for (const [k, x] of Object.entries(v && typeof v === 'object' ? v : {})) {
    const n = num(x);
    if (statSet.has(k) && n !== null) out[k] = n;
  }
  return out;
}

const slotName = /^[A-Za-z0-9]{2,20}$/;
export function cleanLoadout(l) {
  if (!l || !id(l.id)) return null;
  const items = list(l.items, 32)
    .map(x =>
      x && slotName.test(x.slot)
        ? { slot: x.slot, name: text(x.name), lines: cleanChanges(x.lines).map(({ stat, value }) => ({ stat, value })) }
        : null,
    )
    .filter(Boolean);
  return {
    id: l.id,
    name: text(l.name) || l.id,
    changes: cleanChanges(l.changes),
    overrides: cleanOverrides(l.overrides),
    items,
  };
}

export function cleanBuff(b) {
  if (!b || !id(b.id)) return null;
  const effects = list(b.effects, 20)
    .map(e => {
      if (!e || !(statSet.has(e.stat) || e.stat === 'damageTaken')) return null;
      const value = num(e.value);
      return value === null ? null : { stat: e.stat, value, appliesTo: e.appliesTo === 'enemy' ? 'enemy' : 'player' };
    })
    .filter(Boolean);
  return {
    id: b.id,
    class: text(b.class, 30),
    skill: text(b.skill),
    target: ['self', 'party', 'enemy', 'raid'].includes(b.target) ? b.target : 'party',
    effects,
    durationSeconds: num(b.durationSeconds, 0, 86400),
    cooldownSeconds: num(b.cooldownSeconds, 0, 86400),
    stackCategory: text(b.stackCategory, 60) || null,
    replaces: list(b.replaces, 20).map(id).filter(Boolean),
    conditions: list(b.conditions, 10)
      .map(c => text(c, 200))
      .filter(Boolean),
    confidence: 'USER',
    custom: true,
  };
}

export const skillFields = [
  'level',
  'coefficient',
  'flat',
  'hits',
  'castSeconds',
  'animationSeconds',
  'cooldownSeconds',
  'speedCast',
  'speedAnimation',
  'cost',
  'canCrit',
  'canPerfect',
  'canDouble',
  'canMultiHit',
  'pvpScale',
];
export function cleanSkill(s) {
  if (!s || !id(s.id)) return null;
  const bool = (v, d = true) => (typeof v === 'boolean' ? v : d);
  return {
    id: s.id,
    name: text(s.name) || s.id,
    class: text(s.class, 30),
    level: num(s.level, 1, 99) === null ? null : Math.round(num(s.level, 1, 99)),
    coefficient: num(s.coefficient, 0, 1000) ?? 1,
    flat: num(s.flat, 0, 1e9) ?? 0,
    hits: Math.round(num(s.hits, 1, 50) ?? 1),
    castSeconds: num(s.castSeconds, 0, 60) ?? 0,
    animationSeconds: num(s.animationSeconds, 0, 60) ?? 1,
    cooldownSeconds: num(s.cooldownSeconds, 0, 3600) ?? 0,
    speedCast: bool(s.speedCast),
    speedAnimation: bool(s.speedAnimation),
    cost: num(s.cost, 0, 1e6) ?? 0,
    buff: id(s.buff) || '',
    canCrit: bool(s.canCrit),
    canPerfect: bool(s.canPerfect),
    canDouble: bool(s.canDouble),
    canMultiHit: bool(s.canMultiHit),
    pvpScale: num(s.pvpScale, 0, 10) ?? 1,
    confidence: 'USER',
    custom: true,
  };
}

const enemyKeys = new Set([...statKeys, 'damageTaken', 'accuracyTarget', 'criticalTarget', 'enrageSeconds', 'hp']);
export function cleanBoss(b) {
  if (!b || !id(b.id)) return null;
  const stats = {};
  for (const [k, v] of Object.entries(b.stats && typeof b.stats === 'object' ? b.stats : {})) {
    const n = num(v);
    if (enemyKeys.has(k) && n !== null) stats[k] = n;
  }
  return { id: b.id, name: text(b.name) || b.id, location: text(b.location, 120), stats, custom: true };
}

export function cleanConsumable(c) {
  if (!c || !id(c.id)) return null;
  return { id: c.id, name: text(c.name) || c.id, effects: cleanChanges(c.effects), custom: true };
}

// The formula settings: known formulas and variants only, numeric parameters.
export function cleanConfig(c) {
  if (!c || typeof c !== 'object') return null;
  const out = { variants: {}, params: {}, stacking: {} };
  for (const [fid, v] of Object.entries(c.variants || {})) if (formulaOf(fid)?.variants[v]) out.variants[fid] = v;
  for (const [fid, ps] of Object.entries(c.params || {})) {
    if (!formulaOf(fid) || !ps || typeof ps !== 'object') continue;
    for (const [k, x] of Object.entries(ps)) {
      const n = num(x);
      if (n !== null && /^[A-Za-z0-9]{1,40}$/.test(k)) (out.params[fid] ||= {})[k] = n;
    }
  }
  for (const [k, g] of Object.entries(c.stacking || {})) if (id(k) && id(g)) out.stacking[k] = g;
  return out;
}

// The character window: values of the window's stats (window.js), and which of them the player typed.
export function cleanWindow(w) {
  const values = {};
  for (const [k, x] of Object.entries(w?.values && typeof w.values === 'object' ? w.values : {})) {
    const n = num(x);
    if (isWindowKey(k) && n !== null) values[k] = n;
  }
  const typed = list(w?.typed, 80).filter(k => typeof k === 'string' && k in values);
  return { values, typed: [...new Set(typed)] };
}

const situations = { position: ['front', 'back', 'side'] };
function cleanSheet(c) {
  if (!c || typeof c !== 'object') return null;
  const loadouts = list(c.loadouts, maxLoadouts).map(cleanLoadout).filter(Boolean);
  const members = list(c.party?.members, 7)
    .map(m =>
      m && id(m.id) ? { id: m.id, class: text(m.class, 30), buffs: list(m.buffs, 40).map(id).filter(Boolean) } : null,
    )
    .filter(Boolean);
  const rotationSkills = list(c.rotation?.skills, 40)
    .map(s =>
      s && id(s.id) && !removedSkills.includes(s.id)
        ? {
            ...cleanSkill(s),
            custom: undefined,
            confidence: undefined,
            enabled: s.enabled !== false,
            priority: num(s.priority, 0, 1000) ?? 0,
            source: text(s.source, 20),
          }
        : null,
    )
    .filter(Boolean);
  return {
    name: text(c.name),
    class: text(c.class, 30),
    level: Math.round(num(c.level, 1, 99) ?? 1),
    server: text(c.server, 40),
    window: cleanWindow(c.window),
    loadouts,
    active: id(c.active) || loadouts[0]?.id || '',
    compare: id(c.compare) || '',
    party: {
      members,
      uptimeMode: ['full', 'realistic', 'burst'].includes(c.party?.uptimeMode) ? c.party.uptimeMode : 'realistic',
      rules: {
        sameSkill: c.party?.rules?.sameSkill !== false,
        category: c.party?.rules?.category !== false,
        replaces: c.party?.rules?.replaces !== false,
      },
      saved: list(c.party?.saved, 20)
        .map(p =>
          p && text(p.name) ? { name: text(p.name), classes: list(p.classes, 7).map(x => text(x, 30)) } : null,
        )
        .filter(Boolean),
    },
    own: list(c.own, 40).map(id).filter(Boolean),
    consumables: list(c.consumables, 40).map(id).filter(Boolean),
    boss:
      c.boss && id(c.boss.id)
        ? { id: c.boss.id, difficulty: id(c.boss.difficulty) || '', overrides: cleanOverridesEnemy(c.boss.overrides) }
        : null,
    situation: {
      pvp: Boolean(c.situation?.pvp),
      boss: c.situation?.boss !== false,
      species: Boolean(c.situation?.species),
      position: situations.position.includes(c.situation?.position) ? c.situation.position : 'back',
    },
    skill: id(c.skill) || '',
    // Changes the reader made to skills of the database (coefficient, hits, times …), by skill id.
    skillEdits: Object.fromEntries(
      Object.entries(c.skillEdits && typeof c.skillEdits === 'object' ? c.skillEdits : {})
        .slice(0, 100)
        .filter(([k]) => id(k))
        .map(([k, v]) => {
          const full = cleanSkill({ ...v, id: k });
          const keep = {};
          for (const f of skillFields) if (v && v[f] !== undefined) keep[f] = full[f];
          return [k, keep];
        }),
    ),
    rotation: {
      skills: rotationSkills,
      seconds: num(c.rotation?.seconds, 5, 3600) ?? 60,
      resource: c.rotation?.resource
        ? {
            max: num(c.rotation.resource.max, 0, 1e7) ?? 0,
            start: num(c.rotation.resource.start, 0, 1e7) ?? 0,
            regen: num(c.rotation.resource.regen, 0, 1e6) ?? 0,
          }
        : null,
    },
    checks: list(c.checks, maxChecks)
      .map(k =>
        k && text(k.label)
          ? {
              at: text(k.at, 30),
              label: text(k.label, 120),
              kind: text(k.kind, 20),
              observed: num(k.observed),
              computed: num(k.computed),
              note: text(k.note, 300),
            }
          : null,
      )
      .filter(Boolean),
  };
}
function cleanOverridesEnemy(v) {
  const out = {};
  for (const [k, x] of Object.entries(v && typeof v === 'object' ? v : {})) {
    const n = num(x);
    if (enemyKeys.has(k) && n !== null) out[k] = n;
  }
  return out;
}

const characterKey = /^(?:[a-z]{2,4}\/[12]\d{3}\/[A-Za-z0-9_-]{8,90}={0,2}|own\/[a-z0-9]{4,24})$/;
export const isSheetKey = key => characterKey.test(String(key || ''));
export const keyOf = answer => `${answer.region}/${answer.serverId}/${answer.characterId}`;
// Where an armory character's sheet came from ({ region, serverId, characterId }), or null for one
// of the player's own.
export function sourceOf(key) {
  const parts = String(key || '').split('/');
  return parts.length === 3 && parts[0] !== 'own'
    ? { region: parts[0], serverId: parts[1], characterId: parts[2] }
    : null;
}

// A store as read back: everything checked.
export function cleanStore(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const custom = s.custom || {};
  const characters = {};
  for (const [k, c] of Object.entries(s.characters && typeof s.characters === 'object' ? s.characters : {})) {
    if (!characterKey.test(k)) continue;
    const sheet = cleanSheet(c);
    if (sheet) characters[k] = sheet;
    if (Object.keys(characters).length >= 100) break;
  }
  return {
    v: storeVersion,
    config: cleanConfig(s.config),
    custom: {
      buffs: list(custom.buffs, maxCustom).map(cleanBuff).filter(Boolean),
      skills: list(custom.skills, maxCustom).map(cleanSkill).filter(Boolean),
      bosses: list(custom.bosses, maxCustom).map(cleanBoss).filter(Boolean),
      consumables: list(custom.consumables, maxCustom).map(cleanConsumable).filter(Boolean),
    },
    characters,
  };
}

export function loadStore(storage) {
  try {
    return cleanStore(JSON.parse(storage.getItem(storeKey) || 'null'));
  } catch {
    return emptyStore();
  }
}
// Saves the store; false when the browser would not keep it.
export function saveStore(storage, store) {
  try {
    storage.setItem(storeKey, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

// An export: the whole store, or one character's sheet with the reader's own catalog.
export function exportStore(store, key = '') {
  const data = key ? { ...store, characters: store.characters[key] ? { [key]: store.characters[key] } : {} } : store;
  return JSON.stringify({ odyleCalc: storeVersion, exportedAt: new Date().toISOString(), ...data }, null, 2);
}
// An import merged into a store: its characters replace those of the same key, its own skills,
// buffs, bosses and consumables replace those of the same id, its formula settings replace the
// store's when it has any. Throws on text that is no calculator export.
export function importStore(store, textValue) {
  const raw = JSON.parse(textValue);
  if (!raw || typeof raw !== 'object' || raw.odyleCalc !== storeVersion)
    throw new Error('This file is no calculator export of Odyle.');
  const incoming = cleanStore(raw);
  const merge = (a, b) => [...a.filter(x => !b.some(y => y.id === x.id)), ...b].slice(0, maxCustom);
  return {
    v: storeVersion,
    config: incoming.config || store.config,
    custom: {
      buffs: merge(store.custom.buffs, incoming.custom.buffs),
      skills: merge(store.custom.skills, incoming.custom.skills),
      bosses: merge(store.custom.bosses, incoming.custom.bosses),
      consumables: merge(store.custom.consumables, incoming.custom.consumables),
    },
    characters: { ...store.characters, ...incoming.characters },
  };
}

// A new sheet for a character from the armory: its character window from PLAYNC's values (window.js),
// one loadout as the window has it ("Game"), nothing else.
export function newSheet(profile) {
  return cleanSheet({
    name: profile?.name || '',
    class: profile?.class || '',
    level: profile?.level || 1,
    server: profile?.server || '',
    window: { values: windowFromProfile(profile), typed: [] },
    loadouts: [{ id: 'game', name: 'Game', changes: [], overrides: {} }],
    active: 'game',
  });
}
// A character of the player's own: a name, a class and a level, its window still empty.
export function ownSheet({ name, cls, level }) {
  return cleanSheet({
    name,
    class: cls,
    level,
    window: { values: {}, typed: [] },
    loadouts: [{ id: 'game', name: 'Game', changes: [], overrides: {} }],
    active: 'game',
  });
}
export const ownKey = () => `own/${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
