// Party buffs and enemy debuffs (spec 17–20): which of the enabled ones apply after the stacking and
// replacement rules, how much of the time (uptime), and the layers they make (stats.js): the party's
// and the character's own on the character, debuffs on the enemy. Pure functions; no texts.
//
// A buff (data/buffs.js, or one the reader made): { id, class, skill, target: 'self' | 'party' |
// 'enemy', effects: [{ stat, value, appliesTo: 'player' | 'enemy' }] (percents as decimals),
// durationSeconds, cooldownSeconds, stackCategory, replaces: [ids], conditions, confidence }.
//
// Stacking (data/buffs.js stackingRules, reader may change rules):
//   sameSkill: the same buff from two casters counts once (true) or for each (false);
//   category:  buffs that share a stackCategory: only the strongest applies;
//   replaces:  a buff that replaces another switches it off while both are enabled.

export const defaultRules = () => ({ sameSkill: true, category: true, replaces: true });
export const uptimeModes = ['full', 'realistic', 'burst'];

// How much of the time a buff is up: 1 always on (full, burst, or no cooldown); else
// duration / max(duration, cooldown).
export function uptime(buff, mode = 'realistic') {
  if (mode !== 'realistic') return 1;
  const d = Number(buff.durationSeconds) || 0,
    c = Number(buff.cooldownSeconds) || 0;
  if (!d || !c) return 1;
  return Math.min(1, d / Math.max(d, c));
}

// A buff's strength, to pick the strongest of a category: the sum of its effects' absolute values,
// percents counted ×1000 so a 5 % boost outweighs 30 flat points.
const strength = b =>
  (b.effects || []).reduce((n, e) => n + Math.abs(Number(e.value) || 0) * (Math.abs(e.value) < 2 ? 1000 : 1), 0);

// Which enabled buffs apply. enabled: [{ buff, from }] (from names the caster: 'self' or a party
// member's id). Answers { active: [{ buff, from, uptime }], dropped: [{ buff, from, reason, by }] },
// reason 'same' (the same buff from another caster), 'category' (a stronger one of its category) or
// 'replaced' (a buff that replaces it).
export function resolve(enabled, rules = defaultRules(), mode = 'realistic') {
  const r = { ...defaultRules(), ...rules };
  let list = (enabled || []).filter(x => x?.buff?.id);
  const dropped = [];
  const drop = (x, reason, by) => dropped.push({ buff: x.buff, from: x.from, reason, by: by?.buff?.id || '' });
  if (r.sameSkill) {
    const seen = new Map();
    for (const x of list) {
      const kept = seen.get(x.buff.id);
      if (!kept) seen.set(x.buff.id, x);
      else if (uptime(x.buff, mode) > uptime(kept.buff, mode)) {
        drop(kept, 'same', x);
        seen.set(x.buff.id, x);
      } else drop(x, 'same', kept);
    }
    list = [...seen.values()];
  }
  if (r.replaces) {
    const byId = new Map(list.map(x => [x.buff.id, x])),
      gone = new Map();
    for (const x of list)
      for (const id of x.buff.replaces || []) {
        const y = byId.get(id);
        if (!y || y === x || gone.has(x.buff.id)) continue;
        // Two that replace each other: the stronger stays.
        if ((y.buff.replaces || []).includes(x.buff.id) && strength(y.buff) > strength(x.buff)) gone.set(x.buff.id, y);
        else gone.set(id, x);
      }
    list = list.filter(x => {
      const by = gone.get(x.buff.id);
      if (by) drop(x, 'replaced', by);
      return !by;
    });
  }
  if (r.category) {
    const best = new Map();
    for (const x of list) {
      const cat = x.buff.stackCategory;
      if (!cat) continue;
      const kept = best.get(cat);
      if (!kept || strength(x.buff) * uptime(x.buff, mode) > strength(kept.buff) * uptime(kept.buff, mode))
        best.set(cat, x);
    }
    list = list.filter(x => {
      const cat = x.buff.stackCategory,
        kept = cat ? best.get(cat) : null;
      if (!kept || kept === x) return true;
      drop(x, 'category', kept);
      return false;
    });
  }
  return { active: list.map(x => ({ ...x, uptime: uptime(x.buff, mode) })), dropped };
}

// The changes the active buffs make, scaled by their uptime: { player: [{ stat, value, note }], enemy: […] },
// note naming the buff (its id) and its caster.
export function changes(active) {
  const player = [],
    enemy = [];
  for (const { buff, from, uptime: up } of active || [])
    for (const e of buff.effects || []) {
      // only: 'self' reaches the caster alone, 'party' everyone but the caster.
      if ((e.only === 'self' && from !== 'self') || (e.only === 'party' && from === 'self')) continue;
      const v = (Number(e.value) || 0) * (up ?? 1);
      if (!v || !e.stat) continue;
      (e.appliesTo === 'enemy' || buff.target === 'enemy' ? enemy : player).push({
        stat: e.stat,
        value: v,
        note: `${buff.id}|${from}`,
      });
    }
  return { player, enemy };
}

// The value an active set loses to stacking: each dropped buff's effects at its uptime
// (spec 21: lost value due to non-stacking buffs).
export function lost(dropped, mode = 'realistic') {
  return (dropped || []).map(d => ({
    ...d,
    effects: (d.buff.effects || []).map(e => ({ ...e, value: (Number(e.value) || 0) * uptime(d.buff, mode) })),
  }));
}

// The enemy's stats after debuffs: base values plus every enemy change. Ratings and resists cannot go
// below 0; a tolerance or a % Defense change can (a debuff below a boss's own tolerance still adds).
const floored = new Set([
  'defense',
  'evasion',
  'block',
  'criticalResist',
  'perfectResist',
  'doubleResist',
  'multiHitResist',
]);
export function debuffed(enemy, enemyChanges) {
  const out = { ...enemy };
  for (const c of enemyChanges || []) out[c.stat] = (Number(out[c.stat]) || 0) + c.value;
  for (const k of Object.keys(out)) if (floored.has(k) && typeof out[k] === 'number' && out[k] < 0) out[k] = 0;
  return out;
}

// Windows in which a buff is up during a fight of `seconds`, cast at `start` and again whenever its
// cooldown allows (realistic), or for the whole fight (full or burst, or no cooldown).
export function windows(buff, seconds, mode = 'realistic', start = 0) {
  const d = Number(buff.durationSeconds) || 0,
    c = Number(buff.cooldownSeconds) || 0;
  if (mode !== 'realistic' || !d || !c) return [{ from: 0, to: seconds }];
  const out = [];
  for (let t = start; t < seconds; t += Math.max(d, c)) out.push({ from: t, to: Math.min(seconds, t + d) });
  return out;
}
