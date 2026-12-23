import { t, tn, locale } from './i18n.js';
import { escape as esc, number, timestamp, status, age, regionLabel } from './model.js';
import { icon } from './icons.js';
import { link } from './routes.js';
import { clockOf, ticksAfter } from './clock.js';
import { membershipEndAt } from './membership.js';
import { nextReset } from './tasks.js';
import { localInput } from './runs.js';

// The Odyle planner (/planner): how much a character can spend now and still open the cube of
// every run its player goes to and hold a reserve at a chosen date. From where the Odyle clock
// puts the character now (clock.js) it walks what comes until then in time order: regeneration
// ticks, the end of the game membership (a smaller cap), the runs' cubes and the date. A spend
// takes the natural pool first, as the game does, so spending early can save regeneration a full
// pool would lose. Everything is an estimate made on the page: the server only lists the account's
// own runs (GET /api/odyle/planner), and what the player types is sent and kept nowhere. Rewards
// the player only expects are a scenario of their own and never raise the answer.

const hour = 3600000,
  day = 24 * hour;
// How long after its start a run still needs its cube, and how long before it one counts for it
// (backend planner.go plannerRunLength, weekly.go runSpendWindow).
export const runLength = hour,
  spendWindow = 15 * 60000;
export const rewardsLimit = 5;
// Past this age a reading may miss spends made without the reader.
const oldReading = day;

// The runs that still need a cube: a spend of a run's cost by one of the characters it may take,
// from shortly before its start to an hour after it, paid for it. Each spend pays for one run, the
// earliest first; the server lists runs that are over too, so they take the spends that were theirs.
export function openRuns(runs, spends, now) {
  const left = spends
    .map(s => ({ ...s, time: timestamp(s.at) }))
    .filter(s => s.time <= now)
    .sort((a, b) => a.time - b.time);
  return runs
    .map(r => ({ ...r, at: timestamp(r.startsAt) }))
    .filter(r => Number.isFinite(r.at))
    .sort((a, b) => a.at - b.at)
    .filter(r => {
      const paid = left.findIndex(
        s =>
          s.amount === r.cost &&
          s.time >= r.at - spendWindow &&
          s.time <= r.at + runLength &&
          (!r.characters.length || r.characters.includes(s.character)),
      );
      if (paid >= 0) left.splice(paid, 1);
      return paid < 0 && r.at + runLength > now;
    });
}

// The open runs of one character. counted: the character is picked for it, or is the only one
// shared in its room. unsure: runs that may not take its Odyle, each with why ('waiting' for a
// place, or no 'character' picked among several); `include` lists those the player counts anyway.
export function runsOf(id, runs, include = new Set()) {
  const counted = [],
    unsure = [];
  for (const r of runs) {
    if (r.characters.length ? !r.characters.includes(id) : r.picked) continue;
    const why = r.waiting ? 'waiting' : r.characters.length === 1 ? '' : 'character';
    if (why) unsure.push({ ...r, why, included: include.has(r.id) });
    if (!why || include.has(r.id)) counted.push(r);
  }
  return { counted, unsure };
}

// At the same moment the cap changes first, then the tick comes (a run starting at a tick has it,
// as in runready.js), then rewards, then runs, then the date itself.
const order = { membership: 0, tick: 1, reward: 2, run: 3, target: 4 };

// Walks the events from a character's pools after spending `spend` now. Each step but the ticks is
// kept with what regenerated and was lost at the cap since the one before; a run the balance does
// not cover opens no cube. shortfall is the first run, or the reserve, that is not covered.
export function walk({ base, bonus, cap, tick, bonusCap }, events, spend = 0) {
  const natural = Math.min(base, spend);
  let pool = base - natural,
    items = bonus - (spend - natural),
    limit = cap,
    gained = 0,
    lost = 0,
    lostAll = 0,
    shortfall = null;
  const steps = [];
  for (const e of events) {
    if (e.kind === 'tick') {
      const room = Math.min(tick, Math.max(0, limit - pool));
      pool += room;
      gained += room;
      lost += tick - room;
      lostAll += tick - room;
      continue;
    }
    let missing = 0,
      added = 0;
    if (e.kind === 'membership') limit = e.cap;
    else if (e.kind === 'reward') {
      added = Math.min(e.amount, Math.max(0, bonusCap - items));
      items += added;
    } else {
      missing = Math.max(0, e.need - pool - items);
      if (e.kind === 'run' && !missing) {
        const from = Math.min(pool, e.need);
        pool -= from;
        items -= e.need - from;
      }
      if (missing && !shortfall) shortfall = { event: e, missing };
    }
    steps.push({ event: e, gained, lost, missing, added, balance: pool + items });
    gained = lost = 0;
  }
  return { steps, lost: lostAll, shortfall, balance: pool + items };
}

// The most that can be spent now with every run and the reserve still covered: more spent now never
// leaves more later, so the border is searched for by halves.
function most(pools, events) {
  const total = pools.base + pools.bonus,
    covered = x => !walk(pools, events, x).shortfall;
  if (!covered(0)) return 0;
  let low = 0,
    high = total;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (covered(middle)) low = middle;
    else high = middle - 1;
  }
  return low;
}

// The dates the planner takes: ahead, up to as far as runs are planned.
export const goodDate = (target, now) => target > now && target <= now + 60 * day;

// The plan of a character until `target` (ms), or null when nothing can be said: no reading with
// the game's two numbers, or the Odyle clock is paused. rewards: [{ id, amount, at }], a scenario.
export function planOf({
  character: c,
  now,
  target,
  reserve = 0,
  runs = [],
  rewards = [],
  rules,
  membershipUntil = '',
}) {
  const clock = clockOf(c, now, rules);
  if (!clock || !goodDate(target, now)) return null;
  const live = status({ ...c, sharing: true }, now) === 'live',
    least = Math.min(...rules.caps),
    end = membershipEndAt(membershipUntil),
    bigger = clock.cap > least;
  const pools = {
    base: live ? c.parts.base : clock.base,
    bonus: c.parts.bonus,
    // The server switches the account a moment after the end (membership.go); the plan does not wait.
    cap: bigger && end <= now ? least : clock.cap,
    tick: clock.tick,
    bonusCap: rules.bonusCap,
  };
  const ends = pools.cap > least && end > now && end <= target;
  const events = [
    ...ticksAfter(now, target, rules.tickHours).map(at => ({ kind: 'tick', at })),
    ...(ends ? [{ kind: 'membership', at: end, cap: least, before: pools.cap }] : []),
    // A run that started and still needs its cube needs it now.
    ...runs.filter(r => r.at <= target).map(r => ({ kind: 'run', at: Math.max(r.at, now), run: r, need: r.cost })),
    { kind: 'target', at: target, need: reserve },
  ];
  const sorted = list => [...list].sort((a, b) => a.at - b.at || order[a.kind] - order[b.kind]);
  const real = sorted(events),
    total = pools.base + pools.bonus,
    usable = most(pools, real);
  const expected = rewards
    .filter(r => r.at <= target)
    .map(r => ({ kind: 'reward', at: Math.max(r.at, now), amount: r.amount }));
  const scenario = expected.length ? sorted([...events, ...expected]) : null;
  const inTime = runs.filter(r => r.at <= target);
  return {
    now,
    target,
    reserve,
    pools,
    total,
    live,
    settled: clock.settled,
    readingAt: c.lastReadingAt,
    // Known to hold the bigger cap, but not until when.
    endUnknown: pools.cap > least && clock.settled && !Number.isFinite(end),
    usable,
    // What stops one more from being spent: the first run, or the reserve, it would leave short.
    limit: usable < total ? walk(pools, real, usable + 1).shortfall : null,
    nothing: walk(pools, real),
    spending: walk(pools, real, usable),
    counted: inTime.length,
    later: runs.length - inTime.length,
    unconfirmed: inTime.some(r => r.unconfirmed),
    // Runs less than an hour apart: one character can hardly be at both, both are counted.
    overlaps: inTime.flatMap((r, i) => (i && r.at - inTime[i - 1].at < runLength ? [[inTime[i - 1], r]] : [])),
    scenario: scenario && {
      usable: most(pools, scenario),
      nothing: walk(pools, scenario),
      amount: expected.reduce((sum, r) => sum + r.amount, 0),
    },
  };
}

// The character the page opens on: the main one, else a live one, else the last one read.
export function firstCharacter(characters, now) {
  const known = characters.filter(c => c.characterName);
  const read = c => (c.lastReadingAt ? timestamp(c.lastReadingAt) : 0);
  return (
    known.find(c => c.main) ||
    known.find(c => status({ ...c, sharing: true }, now) === 'live') ||
    [...known].sort((a, b) => read(b) - read(a))[0] ||
    null
  );
}
// The dates offered with one click: the next weekly reset (the one after within its last day),
// three days and a week ahead. The first is where the page starts.
export function dateChoices(now, resets) {
  const reset = nextReset('weekly', now, resets);
  return {
    reset: reset - now < day ? reset + 7 * day : reset,
    three: now + 3 * day,
    week: now + 7 * day,
  };
}

// ---------------------------------------------------------------- the page

const when = at =>
  new Date(at).toLocaleString(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const cubes = (amount, perCube) => tn(Math.floor(amount / perCube), '{n} cube', '{n} cubes');
// What falls short, in words: the reserve, or a run by its dungeon and start.
const shortName = ({ event: e }) =>
  e.kind === 'target'
    ? t('your reserve on {when}', { when: when(e.at) })
    : t('{dungeon} on {when}', { dungeon: e.run.dungeon, when: when(e.run.at) });

function metric(label, value, small, main = false) {
  return `<div class="metric${main ? ' is-main' : ''}"><span class="metric-label">${label}</span><strong>${value}</strong><small>${small || '&nbsp;'}</small></div>`;
}

// The answer in one sentence, also read out when an input changes.
export function answerText(plan, perCube) {
  const { usable, total, limit, nothing } = plan;
  if (nothing.shortfall)
    return t('Nothing to spare: even if you spend nothing now, {what} is about {n} Odyle short.', {
      what: shortName(nothing.shortfall),
      n: number(nothing.shortfall.missing),
    });
  if (usable >= total)
    return t('You can spend all {n} Odyle now ({cubes}) and still cover everything until {when}.', {
      n: number(total),
      cubes: cubes(total, perCube),
      when: when(plan.target),
    });
  if (!usable) return t('Nothing to spare: all of it is needed for {what}.', { what: shortName(limit) });
  return t('You can spend about {n} Odyle now ({cubes}). More would leave you short for {what}.', {
    n: number(usable),
    cubes: cubes(usable, perCube),
    what: shortName(limit),
  });
}

function tiles(plan, perCube) {
  const { usable, nothing, spending, target } = plan,
    short = nothing.shortfall;
  const saved = nothing.lost - spending.lost;
  return `<section class="metric-panel planner-tiles"><div class="party-metrics">${metric(
    t('You can spend now'),
    `≈${number(usable)}`,
    esc(t('{cubes} at {cost} Odyle', { cubes: cubes(usable, perCube), cost: perCube })),
    true,
  )}${metric(
    t('Left at the date'),
    `≈${number(spending.balance)}`,
    esc(
      usable
        ? t('≈{n} if you spend nothing now', { n: number(nothing.balance) })
        : t('on {when}', { when: when(target) }),
    ),
  )}${metric(
    t('Wasted at the cap'),
    nothing.lost ? `≈${number(nothing.lost)}` : '0',
    esc(
      !nothing.lost
        ? t('no tick is lost')
        : saved
          ? t('if you spend nothing · ≈{n} after spending {spent}', {
              n: number(spending.lost),
              spent: number(usable),
            })
          : t('if you spend nothing'),
    ),
  )}${metric(
    t('First shortfall'),
    short ? `−${number(short.missing)}` : '–',
    esc(short ? shortName(short) : t('everything is covered')),
  )}</div></section>`;
}

const change = s =>
  [
    s.gained ? t('+{n} regenerated', { n: number(s.gained) }) : '',
    s.lost ? t('{n} lost at the cap', { n: number(s.lost) }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
function what({ event: e }) {
  if (e.kind === 'membership')
    return [
      t('Your membership ends'),
      t('the cap drops from {from} to {to}', { from: number(e.before), to: number(e.cap) }),
    ];
  if (e.kind === 'target') return [t('Your date'), e.need ? t('reserve {n}', { n: number(e.need) }) : t('no reserve')];
  const cost = e.run.unconfirmed
    ? t('{cost} Odyle (unconfirmed)', { cost: number(e.need) })
    : t('{cost} Odyle', { cost: number(e.need) });
  return [e.run.dungeon, `${e.run.room} · ${cost}`];
}
function cell(s) {
  const parts = [
    s.missing ? `<span class="planner-short">${esc(t('{n} short', { n: number(s.missing) }))}</span>` : '',
    esc(change(s)),
  ].filter(Boolean);
  return `<td${s.missing ? ' class="is-short"' : ''}>${number(s.balance)}${parts.length ? `<small>${parts.join(' · ')}</small>` : ''}</td>`;
}
// What happens until the date, with the balance after each step, spending nothing and the most.
function timeline(plan) {
  const { nothing, spending, usable, total } = plan,
    both = usable > 0;
  const rows = nothing.steps
    .map((s, i) => {
      const [title, line] = what(s);
      return `<tr><th scope="row">${esc(title)}<small>${esc(when(s.event.kind === 'run' ? s.event.run.at : s.event.at))} · ${esc(line)}</small></th>${cell(s)}${both ? cell(spending.steps[i]) : ''}</tr>`;
    })
    .join('');
  const first = `<tr><th scope="row">${t('Now')}<small>${esc(t('{natural} natural + {items} from items', { natural: number(plan.pools.base), items: number(plan.pools.bonus) }))}</small></th><td>${number(total)}</td>${both ? `<td>${number(total - usable)}<small>${esc(t('{n} spent', { n: number(usable) }))}</small></td>` : ''}</tr>`;
  return `<section class="party-section"><div class="section-heading"><h2>${t('Until your date')}</h2></div><div class="wish-panel"><div class="table-scroll"><table class="timers-table planner-table"><thead><tr><th scope="col">${t('What happens')}</th><th scope="col">${t('Spending nothing')}</th>${both ? `<th scope="col">${esc(t('Spending {n}', { n: number(usable) }))}</th>` : ''}</tr></thead><tbody>${first}${rows}</tbody></table></div></div></section>`;
}

// Runs that may not take this character's Odyle, apart from the plan until the player counts them.
function unsureRuns(unsure, target) {
  const shown = unsure.filter(r => r.at <= target);
  if (!shown.length) return '';
  const why = {
    waiting: () => t('You are waiting for a place.'),
    character: () => t('You have not picked the character you bring.'),
  };
  return `<section class="party-section planner-unsure"><div class="section-heading"><h2>${t('Not certain')} <span>${shown.length}</span></h2></div><div class="wish-panel">${shown
    .map(
      r =>
        `<label class="planner-run"><input type="checkbox" data-planner-include="${esc(r.id)}"${r.included ? ' checked' : ''}><span><strong>${esc(r.dungeon)}</strong><small>${esc(`${when(r.at)} · ${r.room} · ${t('{cost} Odyle', { cost: number(r.cost) })}`)}</small><small>${esc(why[r.why]())}</small></span><b>${r.included ? t('Counted') : t('Not counted')}</b></label>`,
    )
    .join('')}</div></section>`;
}

// What the plan rests on, and what would make it wrong.
function assumptions(plan, now) {
  const lines = [];
  const stale = !plan.live && now - timestamp(plan.readingAt) > oldReading;
  if (plan.live) lines.push(t('The reader reads this character now.'));
  else
    lines.push(
      t('Estimated from the reading {age}. Odyle spent since then on a PC without the reader is not counted.', {
        age: age(plan.readingAt, now),
      }) + (stale ? ' ' + t('Log in with the character while Odyle is running for a surer answer.') : ''),
    );
  if (!plan.settled)
    lines.push(
      t('Whether this character has the bigger cap is not known, so the plan counts with {cap}.', {
        cap: number(plan.pools.cap),
      }),
    );
  if (plan.endUnknown)
    lines.push(
      t('When your membership ends is not known, so the plan counts with a cap of {cap} all the way.', {
        cap: number(plan.pools.cap),
      }),
    );
  for (const [a, b] of plan.overlaps)
    lines.push(
      t('{a} and {b} are less than an hour apart. Both are counted.', {
        a: `${a.dungeon} (${when(a.at)})`,
        b: `${b.dungeon} (${when(b.at)})`,
      }),
    );
  if (plan.later)
    lines.push(tn(plan.later, '{n} run after your date is not counted.', '{n} runs after your date are not counted.'));
  lines.push(
    t(
      'Every run you go to counts as one cube at its dungeon’s cost, and a cube takes natural Odyle before Odyle from items.',
    ),
  );
  if (plan.unconfirmed) lines.push(t('A cost marked unconfirmed has not been checked in the game yet.'));
  return `<section class="party-section"><div class="info-panel planner-notes${stale ? ' is-old' : ''}"><h3>${t('An estimate, not a promise')}</h3><ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div></section>`;
}

// Rewards the player expects: a scenario apart from the plan, typed here and kept nowhere.
function scenarioBox(plan, rewards, target, perCube) {
  const list = rewards
    .map(
      r =>
        `<li><span>+${number(r.amount)} · ${esc(when(r.at))}${r.at > target ? ` · ${esc(t('after your date, not counted'))}` : ''}</span><button class="text-button" type="button" data-planner-drop="${esc(r.id)}" aria-label="${esc(t('Remove +{n} on {when}', { n: number(r.amount), when: when(r.at) }))}">${t('Remove')}</button></li>`,
    )
    .join('');
  const s = plan?.scenario;
  const result = s
    ? `<p class="planner-scenario-result"><strong>${esc(t('If you get them, you can spend about {n} Odyle now ({cubes}).', { n: number(s.usable), cubes: cubes(s.usable, perCube) }))}</strong> ${esc(
        s.nothing.shortfall
          ? t('Even then {what} is about {n} Odyle short.', {
              what: shortName(s.nothing.shortfall),
              n: number(s.nothing.shortfall.missing),
            })
          : t('Spending nothing now would leave about {n} at your date.', { n: number(s.nothing.balance) }),
      )}</p>`
    : '';
  return `${list ? `<ul class="planner-rewards">${list}</ul>` : ''}${result}`;
}

const option = (c, chosen) =>
  `<option value="${esc(c.id)}"${c.id === chosen ? ' selected' : ''}>${esc(c.characterName)} · ${esc(c.server)} (${esc(regionLabel(c.region))})</option>`;

// The part of the page the inputs and new readings change (app/pages.js redraws only it, so the
// forms keep what is being typed).
export function plannerResult({ plan, unsure = [], choice, character, now, perCube, paused = false }) {
  if (!plan) {
    const [title, line] = paused
      ? [
          t('The Odyle clock is paused.'),
          t(
            "The server's operators paused it, most likely after a game patch. The planner works again once the regeneration is checked.",
          ),
        ]
      : !goodDate(choice.target, now)
        ? [t('Pick a date ahead.'), t('The planner looks from now up to 60 days ahead.')]
        : [
            t('{name} has no reading to plan from.', { name: character.characterName }),
            t(
              'Log in with the character while Odyle for Windows is running: the plan needs its natural Odyle and its Odyle from items.',
            ),
          ];
    return `<section class="party-section"><div class="info-panel"><h3>${esc(title)}</h3><p>${esc(line)}</p></div></section>`;
  }
  return `<p class="planner-answer${plan.nothing.shortfall ? ' is-short' : ''}">${esc(answerText(plan, perCube))}</p>${tiles(plan, perCube)}${unsureRuns(unsure, choice.target)}${timeline(plan)}${assumptions(plan, now)}`;
}
export const plannerScenario = ({ plan, choice, perCube }) => scenarioBox(plan, choice.rewards, choice.target, perCube);

// The page. choice: { character, target, reserve, rewards, include }, what the player picked.
export function plannerView({ data, characters, choice, now, perCube, failed = false, ...result }) {
  const heading = `<section class="heading"><div><div class="eyebrow"><span class="tiny-diamond"></span> ${t('ODYLE PLANNER')}</div><h1>${t('Planner')}<span class="mint">.</span></h1><p>${t('How much you can spend now and still have enough for your runs. Only you see it.')}</p></div></section>`;
  const page = body => `<main class="dashboard planner-page">${heading}${body}</main>`;
  if (!data)
    return page(
      `<p class="intro">${failed ? t('Your runs could not be loaded. Try again in a moment.') : t('Loading…')}</p>`,
    );
  if (!characters.length)
    return page(
      `<section class="party-section"><div class="info-panel"><h3>${t('No character to plan for yet.')}</h3><p>${t('Characters appear here once the Windows reader sees them in game.')}</p><a class="button secondary" href="${link('/')}">${t('My rooms & characters')}</a></div></section>`,
    );
  const dates = dateChoices(now, data.resets),
    range = `min="${localInput(now)}" max="${localInput(now + 60 * day)}"`;
  const chip = (key, label) =>
    `<button class="text-button" type="button" data-planner-date="${key}" title="${esc(when(dates[key]))}">${label}</button>`;
  const form = `<form id="planner-form" class="planner-form setup-card"><label>${t('Character')}<select name="character" data-planner-field="character">${characters.map(c => option(c, choice.character)).join('')}</select></label><label>${t('Until')}<input name="target" type="datetime-local" required ${range} value="${localInput(choice.target)}" data-planner-field="target"></label><label>${t('Reserve to keep')}<input name="reserve" type="number" inputmode="numeric" min="0" max="9999" step="1" value="${choice.reserve}" data-planner-field="reserve"></label><div class="planner-dates" role="group" aria-label="${esc(t('Until'))}">${chip('reset', t('Weekly reset'))}${chip('three', t('In 3 days'))}${chip('week', t('In a week'))}</div></form>`;
  const full = choice.rewards.length >= rewardsLimit;
  const scenario = `<section class="party-section planner-scenario"><div class="section-heading"><h2>${t('What if you got more?')}</h2></div><div class="setup-card"><p>${t('A scenario for Odyle you only expect, such as a pass reward. It never changes the plan above, your readings or your history.')}</p><form id="planner-reward-form" class="planner-reward"><label>${t('Odyle')}<input name="amount" type="number" inputmode="numeric" min="1" max="2000" step="1" required${full ? ' disabled' : ''}></label><label>${t('When')}<input name="at" type="datetime-local" required ${range} value="${localInput(Math.min(choice.target, now + day))}"${full ? ' disabled' : ''}></label><button class="button secondary" type="submit"${full ? ' disabled' : ''}>${icon('plus')} ${t('Add to the scenario')}</button></form><div id="planner-scenario">${plannerScenario({ plan: result.plan, choice, perCube })}</div></div></section>`;
  return page(`${form}<div id="planner-result">${plannerResult({ ...result, choice, now, perCube })}</div>${scenario}`);
}
