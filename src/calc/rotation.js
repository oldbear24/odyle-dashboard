// The DPS rotation simulator (spec 25, 28): a fight of a set length in which the character uses the
// highest-priority skill that is ready and affordable, each cast taking its cast and animation time
// (Combat Speed shortens those a skill lets it), its cooldown starting at the cast (Cooldown
// Reduction shortens it, Combat Speed never does). Buffs are up in windows: the party's from the
// start and again whenever their cooldown allows (or the whole fight), the character's own from
// the casts that apply them. Each cast's damage is its expected damage (engine.js expected) with
// the stats of that moment, or a seeded random roll of it. Pure functions; no texts.
import { configured } from './formulas.js';
import { context, perCast, castOnce, emptyCounts } from './engine.js';
import { combine, layerOf, val } from './stats.js';
import { resolve, changes, debuffed, windows } from './buffs.js';
import { rng } from './random.js';

export const encounterLengths = [30, 60, 180];

// A skill's times with the stats of the moment: { cast, animation, cooldown } in seconds.
export function skillTimes(skill, stats, config) {
  const speed = configured(config, 'combat-speed'),
    cd = configured(config, 'cooldown');
  const scaled = (base, on) => (on ? speed.variant.fn({ base, speed: val(stats, 'combatSpeed') }, speed.params) : base);
  return {
    cast: scaled(Number(skill.castSeconds) || 0, skill.speedCast !== false),
    animation: scaled(Number(skill.animationSeconds) || 0, skill.speedAnimation !== false),
    // Some skills (the Assault stigmas since Season 2) keep their cooldown whatever the reduction.
    cooldown: skill.cooldownFixed
      ? Number(skill.cooldownSeconds) || 0
      : cd.variant.fn(
          { base: Number(skill.cooldownSeconds) || 0, reduction: val(stats, 'cooldownReduction') },
          cd.params,
        ),
  };
}

const minimumStep = 0.05;

// Runs a fight. input: { layers (stats.js layers without party and temporary), overrides, party
// ([{ buff, from }] enabled party buffs and debuffs), selfBuffs ({ id: buff }, those skills apply),
// rules (buffs.js), uptimeMode, enemy, situation, config, skills ([{ id, name, priority, coefficient,
// flat, hits, can…, castSeconds, animationSeconds, cooldownSeconds, speedCast, speedAnimation, cost,
// buff }]), seconds, resource ({ max, start, regen } or null), random (seed, or null for expected) }.
export function runRotation(input) {
  const seconds = Math.max(1, Number(input.seconds) || 60);
  const skills = [...(input.skills || [])]
    .filter(s => s && s.enabled !== false)
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  const mode = input.uptimeMode || 'realistic';
  const partyWindows = (input.party || []).map(x => ({ ...x, windows: windows(x.buff, seconds, mode) }));
  const selfWindows = new Map(); // self buff id → [{ from, to }], merged
  const random = input.random != null ? rng(input.random) : null;
  const ready = new Map(skills.map(s => [s.id, 0]));
  const result = new Map(skills.map(s => [s.id, { id: s.id, name: s.name, casts: 0, damage: 0 }]));
  const timeline = [];
  const contexts = new Map();
  let t = 0,
    casting = 0,
    animating = 0,
    waiting = 0,
    resource = input.resource ? Number(input.resource.start ?? input.resource.max) || 0 : Infinity;
  const regen = input.resource ? Number(input.resource.regen) || 0 : 0,
    resourceMax = input.resource ? Number(input.resource.max) || 0 : Infinity;

  // The stats and enemy of the moment, for the buffs up at t: cached by the set of buffs.
  const momentAt = (time, skill) => {
    const up = partyWindows.filter(x => x.windows.some(w => w.from <= time && time < w.to));
    for (const [id, list] of selfWindows)
      if (list.some(w => w.from <= time && time < w.to)) up.push({ buff: input.selfBuffs[id], from: 'self' });
    const key =
      up
        .map(x => x.buff.id + '@' + x.from)
        .sort()
        .join(',') +
      '|' +
      (skill?.id || '');
    let kept = contexts.get(key);
    if (kept) return kept;
    const { active } = resolve(up, input.rules, 'full');
    const ch = changes(active);
    const fromSelf = ch.player.filter(c => c.note.endsWith('|self')),
      fromParty = ch.player.filter(c => !c.note.endsWith('|self'));
    const stats = combine(
      { ...input.layers, party: layerOf(fromParty, 'party'), temporary: layerOf(fromSelf, 'temporary') },
      input.overrides,
    ).values;
    const enemy = debuffed(input.enemy || {}, ch.enemy);
    const ctx = skill ? context({ stats, enemy, skill, situation: input.situation, config: input.config }) : null;
    kept = { stats, enemy, ctx, buffs: active.map(a => a.buff.id), expected: ctx ? perCast(ctx) : 0 };
    contexts.set(key, kept);
    return kept;
  };

  let guard = 0;
  while (t < seconds - 1e-9 && guard++ < 100000) {
    const affordable = s => !Number.isFinite(resource) || (Number(s.cost) || 0) <= resource + 1e-9;
    const next = skills.find(s => ready.get(s.id) <= t + 1e-9 && affordable(s));
    if (!next) {
      // Wait for the first skill to be ready (or the resource to refill), at least a step.
      const soonest = Math.min(...skills.map(s => ready.get(s.id)).filter(r => r > t), seconds);
      const forResource = skills
        .filter(s => !affordable(s) && regen > 0)
        .map(s => t + ((Number(s.cost) || 0) - resource) / regen);
      const until = Math.min(seconds, Math.max(t + minimumStep, Math.min(soonest, ...forResource, seconds)));
      waiting += until - t;
      if (Number.isFinite(resource)) resource = Math.min(resourceMax, resource + regen * (until - t));
      t = until;
      if (!skills.length) break;
      continue;
    }
    const moment = momentAt(t, next);
    const times = skillTimes(next, moment.stats, input.config);
    const busy = Math.max(minimumStep, times.cast + times.animation);
    const lands = Math.min(seconds, t + times.cast);
    const damage = lands <= seconds - 1e-9 || times.cast === 0 ? castDamage(moment, random) : 0;
    const r = result.get(next.id);
    r.casts++;
    r.damage += damage;
    timeline.push({ at: lands, skill: next.id, damage, buffs: moment.buffs });
    casting += Math.min(times.cast, seconds - t);
    animating += Math.max(0, Math.min(times.animation, seconds - t - times.cast));
    ready.set(next.id, t + Math.max(times.cooldown, 0));
    if (next.buff && input.selfBuffs?.[next.buff]) {
      const list = selfWindows.get(next.buff) || [],
        to = Math.min(seconds, t + (Number(input.selfBuffs[next.buff].durationSeconds) || 0)),
        last = list.at(-1);
      if (last && last.to >= t) last.to = Math.max(last.to, to);
      else list.push({ from: t, to });
      selfWindows.set(next.buff, list);
    }
    if (Number.isFinite(resource)) resource = Math.min(resourceMax, resource - (Number(next.cost) || 0) + regen * busy);
    t += busy;
  }
  const own = [...selfWindows].map(([id, list]) => ({ buff: input.selfBuffs[id], from: 'self', windows: list }));
  return summarizeRotation({
    seconds,
    result,
    timeline,
    casting,
    animating,
    waiting,
    windowed: [...partyWindows, ...own],
  });
}

function castDamage(moment, random) {
  if (!random) return moment.expected;
  return castOnce(moment.ctx, random, emptyCounts());
}

// Buff uptime in a fight: for each buff, the share of the fight its windows cover.
function buffUptimes(seconds, windowed) {
  return windowed.map(x => ({
    id: x.buff.id,
    from: x.from,
    uptime: Math.min(1, x.windows.reduce((n, w) => n + Math.max(0, Math.min(seconds, w.to) - w.from), 0) / seconds),
    windows: x.windows,
  }));
}

function summarizeRotation({ seconds, result, timeline, casting, animating, waiting, windowed }) {
  const total = timeline.reduce((n, e) => n + e.damage, 0);
  // Damage per second of the fight, and the best 5-second stretch (peak DPS).
  const perSecond = new Array(Math.ceil(seconds)).fill(0);
  for (const e of timeline) perSecond[Math.min(perSecond.length - 1, Math.floor(e.at))] += e.damage;
  const span = Math.min(5, perSecond.length);
  let peak = 0,
    run = 0;
  for (let i = 0; i < perSecond.length; i++) {
    run += perSecond[i] - (i >= span ? perSecond[i - span] : 0);
    if (i >= span - 1) peak = Math.max(peak, run / span);
  }
  let cumulative = 0;
  const overTime = perSecond.map((d, i) => {
    cumulative += d;
    return { second: i + 1, damage: d, dps: cumulative / (i + 1) };
  });
  return {
    seconds,
    total,
    dps: total / seconds,
    peak,
    skills: [...result.values()].map(r => ({ ...r, share: total ? r.damage / total : 0 })),
    casting,
    animating,
    waiting,
    timeline,
    overTime,
    uptimes: buffUptimes(seconds, windowed),
  };
}
