import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  openRuns,
  runsOf,
  walk,
  planOf,
  firstCharacter,
  dateChoices,
  goodDate,
  answerText,
  plannerResult,
  plannerScenario,
  plannerView,
} from '../../src/planner.js';
import { clockOf, defaultClock } from '../../src/clock.js';
import { useLanguage } from '../../src/i18n.js';

// The Odyle planner (src/planner.js): what a character can spend now and still cover its runs and
// a reserve. Ticks of 15 come at 01, 04, … 22 UTC.
before(() => useLanguage('en'));
const at = text => Date.parse(text);
const now = at('2026-12-23T12:00:00Z');
const iso = ms => new Date(ms).toISOString();
const character = (base, bonus, more = {}) => ({
  id: 'c1',
  characterName: 'Lumina',
  server: 'Lumiel',
  region: 'GLOBAL_EU',
  parts: { base, bonus },
  value: base + bonus,
  confirmed: true,
  answeredCap: 560,
  lastReadingAt: iso(now),
  lastSeenAt: iso(now),
  ...more,
});
const run = (id, start, cost = 40, more = {}) => ({
  id,
  roomId: 'r1',
  room: 'Raid night',
  dungeon: 'Sanctuary',
  startsAt: start,
  at: at(start),
  cost,
  unconfirmed: false,
  picked: true,
  characters: ['c1'],
  waiting: false,
  ...more,
});
const plan = (c, target, more = {}) => planOf({ character: c, now, target: at(target), rules: defaultClock, ...more });

test('the worked example: two runs, a reserve and the ticks between them', () => {
  // 100 now. By 19:00 three ticks (13, 16, 19): 145, the run of 80 leaves 65. By 11:00 the next day
  // four more (22, 01, 04, 07) and 10: five, 140; the run of 40 leaves 100. Ticks 13, 16: 130 at 18:00.
  const runs = [run('a', '2026-12-23T19:00:00Z', 80), run('b', '2026-12-24T11:00:00Z', 40)];
  const p = plan(character(100, 0), '2026-12-24T18:00:00Z', { runs, reserve: 90 });
  assert.deepEqual(
    p.nothing.steps.map(s => [s.event.kind, s.gained, s.balance]),
    [
      ['run', 45, 65],
      ['run', 75, 100],
      ['target', 30, 130],
    ],
  );
  // 40 more than the reserve is left at the date, and each run stays covered with 40 less.
  assert.equal(p.usable, 40);
  assert.deepEqual([p.nothing.shortfall, p.spending.shortfall], [null, null]);
  assert.equal(p.spending.balance, 90);
  assert.equal(p.limit.event.kind, 'target');
  assert.equal(p.counted, 2);
  assert.match(
    answerText(p, 40),
    /^You can spend about 40 Odyle now \(1 cube\)\. More would leave you short for your reserve/,
  );
});

test('an earlier run sets the limit even when plenty comes back after it', () => {
  const p = plan(character(100, 0), '2026-12-30T12:00:00Z', { runs: [run('a', '2026-12-23T13:00:00Z', 80)] });
  // One tick comes before it: 115 for 80.
  assert.equal(p.usable, 35);
  assert.equal(p.limit.event.run.id, 'a');
  assert.equal(p.spending.shortfall, null);
});

test('never more than there is now, however much regenerates until the date', () => {
  const p = plan(character(30, 10), '2027-01-02T12:00:00Z');
  assert.equal(p.usable, 40);
  assert.equal(p.total, 40);
  assert.equal(p.limit, null);
  assert.match(answerText(p, 40), /all 40 Odyle now \(1 cube\)/);
});

test('regeneration is lost at the cap, and spending first saves it', () => {
  // A day has eight ticks: 550 takes 10 of the first and loses the other 110.
  const p = plan(character(550, 100), '2026-12-24T12:00:00Z', { reserve: 500 });
  assert.equal(p.nothing.lost, 110);
  assert.equal(p.nothing.balance, 660);
  // Spent from the natural pool: every tick has room again.
  assert.equal(p.spending.lost, 0);
  assert.equal(p.usable, 270);
  assert.equal(p.spending.balance, 500);
  // A pool above its cap stays as it is and gains nothing.
  const over = plan(character(700, 0), '2026-12-24T12:00:00Z');
  assert.deepEqual([over.nothing.balance, over.nothing.lost], [700, 120]);
});

test('a spend takes natural Odyle first, then Odyle from items', () => {
  const pools = { base: 50, bonus: 100, cap: 560, tick: 15, bonusCap: 2000 };
  const events = [
    { kind: 'run', at: 1, need: 80, run: {} },
    { kind: 'tick', at: 2 },
    { kind: 'target', at: 3, need: 0 },
  ];
  assert.deepEqual(
    walk(pools, events).steps.map(s => s.balance),
    [70, 85],
  );
  assert.deepEqual(
    walk(pools, events, 60).steps.map(s => [s.balance, s.missing]),
    [
      [10, 0],
      [25, 0],
    ],
  );
});

test('a membership that ends lowers the cap from its end on', () => {
  const c = character(700, 0, { answeredCap: 840 }),
    until = '2026-12-24T00:00:00Z';
  const p = plan(c, '2026-12-24T12:00:00Z', { membershipUntil: until });
  // Four ticks before the end (13, 16, 19, 22), then 760 is over 560: four more are lost.
  assert.deepEqual(
    p.nothing.steps.map(s => [s.event.kind, s.gained, s.lost, s.balance]),
    [
      ['membership', 60, 0, 760],
      ['target', 0, 60, 760],
    ],
  );
  assert.equal(p.endUnknown, false);
  // A tick at the very end already falls under the smaller cap.
  const sharp = plan(c, '2026-12-23T14:00:00Z', { membershipUntil: '2026-12-23T13:00:00Z' });
  assert.equal(sharp.nothing.lost, 15);
  // It ends after the date, or nobody knows when: the bigger cap all the way, which the page says.
  assert.equal(plan(c, '2026-12-24T12:00:00Z', { membershipUntil: '2027-02-01T00:00:00Z' }).nothing.lost, 0);
  assert.equal(plan(c, '2026-12-24T12:00:00Z').endUnknown, true);
  // Ended a moment ago, before the server switched the account.
  assert.equal(plan(c, '2026-12-24T12:00:00Z', { membershipUntil: '2026-12-23T11:59:00Z' }).pools.cap, 560);
  // Without the membership there is no bigger cap to lose.
  assert.equal(plan(character(100, 0), '2026-12-24T12:00:00Z', { membershipUntil: until }).nothing.steps.length, 1);
});

test('a cap that is not known counts as the smaller one', () => {
  const p = plan(character(550, 0, { answeredCap: 0 }), '2026-12-24T12:00:00Z');
  assert.equal(p.settled, false);
  assert.equal(p.pools.cap, 560);
  assert.equal(p.nothing.lost, 110);
});

test('runs at once both count, and the page says they overlap', () => {
  const runs = [run('a', '2026-12-23T19:00:00Z'), run('b', '2026-12-23T19:30:00Z'), run('c', '2026-12-23T21:00:00Z')];
  const p = plan(character(100, 0), '2026-12-23T21:30:00Z', { runs });
  assert.deepEqual(
    p.overlaps.map(pair => pair.map(r => r.id)),
    [['a', 'b']],
  );
  // 100 + 45 by 19:00, then three cubes of 40.
  assert.equal(p.nothing.balance, 25);
  assert.equal(p.usable, 25);
});

test('too little for a run: nothing to spare, and the first shortfall is named', () => {
  const runs = [run('a', '2026-12-23T13:30:00Z', 80), run('b', '2026-12-23T20:00:00Z', 40)];
  const p = plan(character(20, 0), '2026-12-24T12:00:00Z', { runs });
  assert.equal(p.usable, 0);
  assert.equal(p.nothing.shortfall.event.run.id, 'a');
  assert.equal(p.nothing.shortfall.missing, 45);
  // The cube that is not opened costs nothing: the later run is covered.
  assert.deepEqual(
    p.nothing.steps.map(s => [s.balance, s.missing]),
    [
      [35, 45],
      [25, 0],
      [100, 0],
    ],
  );
  assert.match(
    answerText(p, 40),
    /^Nothing to spare: even if you spend nothing now, Sanctuary on .* is about 45 Odyle short\.$/,
  );
  // Only the reserve is out of reach.
  const reserve = plan(character(20, 0), '2026-12-23T14:00:00Z', { reserve: 100 });
  assert.deepEqual([reserve.usable, reserve.nothing.shortfall.missing], [0, 65]);
  // Just enough for the run: nothing to spare either, without a shortfall.
  const exact = plan(character(25, 0), '2026-12-23T14:00:00Z', { runs: [run('a', '2026-12-23T13:30:00Z')] });
  assert.deepEqual([exact.usable, exact.nothing.shortfall], [0, null]);
  assert.match(answerText(exact, 40), /^Nothing to spare: all of it is needed for Sanctuary/);
});

test('ticks on the edge: one at the date and one at a start count, one at this very moment does not', () => {
  const c = character(100, 0);
  assert.equal(plan(c, '2026-12-23T13:00:00Z').nothing.balance, 115);
  assert.equal(plan(c, '2026-12-23T12:59:00Z').nothing.balance, 100);
  assert.equal(
    plan(c, '2026-12-23T13:30:00Z', { runs: [run('a', '2026-12-23T13:00:00Z', 115)] }).nothing.shortfall,
    null,
  );
  const atTick = at('2026-12-23T13:00:00Z'),
    read = { ...c, lastReadingAt: iso(atTick), lastSeenAt: iso(atTick) };
  assert.equal(
    planOf({ character: read, now: atTick, target: atTick + 60000, rules: defaultClock }).nothing.balance,
    100,
  );
});

test('an old reading starts where the Odyle clock puts it, a live one where it is', () => {
  const old = character(100, 20, { lastReadingAt: '2026-12-21T12:00:00Z', lastSeenAt: '2026-12-21T12:00:00Z' });
  const p = plan(old, '2026-12-23T12:30:00Z');
  assert.equal(p.live, false);
  assert.equal(p.total, clockOf(old, now, defaultClock).total);
  assert.equal(p.total, 100 + 16 * 15 + 20);
  // Live: the value the game shows, though its last change is older than a tick.
  const live = character(560, 0, { lastReadingAt: '2026-12-23T03:00:00Z' });
  assert.deepEqual([plan(live, '2026-12-23T12:30:00Z').live, plan(live, '2026-12-23T12:30:00Z').total], [true, 560]);
});

test('nothing is made up: no reading, no two numbers, a paused clock or a bad date give no plan', () => {
  assert.equal(plan(character(1, 1, { parts: null }), '2026-12-24T12:00:00Z'), null);
  assert.equal(plan(character(1, 1, { lastReadingAt: '' }), '2026-12-24T12:00:00Z'), null);
  assert.equal(plan(character(1, 1), '2026-12-24T12:00:00Z', { rules: { ...defaultClock, paused: true } }), null);
  assert.equal(plan(character(1, 1), '2026-12-23T12:00:00Z'), null);
  assert.equal(plan(character(1, 1), '2028-12-23T12:00:00Z'), null);
  assert.equal(goodDate(NaN, now), false);
});

test('expected rewards are a scenario and never raise the answer', () => {
  const runs = [run('a', '2026-12-23T19:00:00Z', 80)],
    c = character(40, 0),
    rewards = [
      { id: '1', amount: 200, at: at('2026-12-23T18:00:00Z') },
      { id: '2', amount: 500, at: at('2026-12-28T18:00:00Z') },
    ];
  const without = plan(c, '2026-12-24T12:00:00Z', { runs }),
    p = plan(c, '2026-12-24T12:00:00Z', { runs, rewards });
  assert.deepEqual([p.usable, p.nothing.balance], [without.usable, without.nothing.balance]);
  assert.equal(without.scenario, null);
  // 85 at 19:00 for a run of 80 leaves 5 to spend; with 200 before it everything there is now.
  assert.equal(p.usable, 5);
  assert.equal(p.scenario.usable, 40);
  assert.equal(p.scenario.nothing.balance, without.nothing.balance + 200);
  assert.equal(p.scenario.amount, 200, 'the one after the date is left out');
  // Odyle from items holds at most its own cap.
  const full = plan(character(0, 1900), '2026-12-23T18:30:00Z', { rewards });
  assert.equal(full.scenario.nothing.balance - full.nothing.balance, 100);
});

test('a run is certain with its pick or its room’s only character; others are listed apart', () => {
  const runs = [
    run('picked', '2026-12-23T19:00:00Z'),
    run('other', '2026-12-23T19:00:00Z', 40, { characters: ['c2'] }),
    run('only', '2026-12-23T20:00:00Z', 40, { picked: false }),
    run('several', '2026-12-23T21:00:00Z', 40, { picked: false, characters: ['c1', 'c2'] }),
    run('elsewhere', '2026-12-23T21:00:00Z', 40, { picked: false, characters: ['c2'] }),
    run('nobody', '2026-12-23T22:00:00Z', 40, { picked: false, characters: [] }),
    run('queue', '2026-12-23T23:00:00Z', 40, { waiting: true }),
  ];
  const mine = runsOf('c1', runs);
  assert.deepEqual(
    mine.counted.map(r => r.id),
    ['picked', 'only'],
  );
  assert.deepEqual(
    mine.unsure.map(r => [r.id, r.why, r.included]),
    [
      ['several', 'character', false],
      ['nobody', 'character', false],
      ['queue', 'waiting', false],
    ],
  );
  // Counted on the player's word, once, in the order of their starts.
  const asked = runsOf('c1', runs, new Set(['queue', 'several']));
  assert.deepEqual(
    asked.counted.map(r => r.id),
    ['picked', 'only', 'several', 'queue'],
  );
  assert.equal(asked.unsure.length, 3);
});

test('a run whose cube is taken is not counted again, and one spend pays for one run', () => {
  const runs = [
    run('started', '2026-12-23T11:40:00Z'),
    run('next', '2026-12-23T12:10:00Z'),
    run('over', '2026-12-23T10:30:00Z'),
  ];
  const ids = spends => openRuns(runs, spends, now).map(r => r.id);
  assert.deepEqual(ids([]), ['started', 'next'], 'a run needs its cube for an hour from its start');
  const spend = (time, amount = 40, who = 'c1') => ({ character: who, amount, at: `2026-12-23 ${time}:00.000Z` });
  assert.deepEqual(ids([spend('11:58')]), ['next'], 'the earlier run takes the spend both could');
  assert.deepEqual(ids([spend('11:45'), spend('11:58')]), []);
  assert.deepEqual(ids([spend('11:58', 80)]), ['started', 'next'], 'another cost');
  assert.deepEqual(ids([spend('11:58', 40, 'c2')]), ['started', 'next'], 'another character');
  assert.deepEqual(ids([spend('11:20')]), ['started', 'next'], 'too long before the start');
  assert.deepEqual(
    openRuns([run('over', '2026-12-23T10:30:00Z'), run('soon', '2026-12-23T11:30:00Z')], [spend('11:20')], now).map(
      r => r.id,
    ),
    ['soon'],
    'the spend of a run that is over is not taken for the next one',
  );
  // The run that started and still needs its cube needs it now, before the next tick.
  const p = plan(character(50, 0), '2026-12-23T14:00:00Z', { runs: openRuns([runs[0]], [], now) });
  assert.deepEqual([p.usable, p.nothing.steps[0].balance], [10, 10]);
});

test('spending one more than the answer leaves something short, spending less never does', () => {
  // 400 made-up plans against trying every amount.
  let seed = 7;
  const random = n => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) % n;
  };
  const kinds = { all: 0, some: 0, none: 0 };
  for (let i = 0; i < 400; i++) {
    const hours = 6 + random(96),
      runs = Array.from({ length: random(5) }, (_, k) =>
        run('r' + k, iso(now + random(hours * 60) * 60000), [40, 80, 60][random(3)]),
      ).sort((a, b) => a.at - b.at);
    const answered = [560, 840][random(2)],
      p = planOf({
        character: character(random(answered + 60), random(3) ? 0 : random(300), { answeredCap: answered }),
        now,
        target: now + hours * 3600000,
        reserve: random(2) * random(500),
        runs,
        rules: defaultClock,
        membershipUntil: random(2) ? iso(now + random(hours * 60) * 60000) : '',
      });
    const events = [
      ...p.nothing.steps.map(s => s.event),
      ...Array.from({ length: hours + 1 }, (_, h) => ({
        kind: 'tick',
        at: Math.floor(now / 3600000 + h) * 3600000,
      })).filter(e => e.at > now && e.at <= p.target && defaultClock.tickHours.includes(new Date(e.at).getUTCHours())),
    ].sort(
      (a, b) =>
        a.at - b.at ||
        ['membership', 'tick', 'run', 'target'].indexOf(a.kind) -
          ['membership', 'tick', 'run', 'target'].indexOf(b.kind),
    );
    let best = 0;
    for (let x = 0; x <= p.total; x++) if (!walk(p.pools, events, x).shortfall) best = x;
    assert.equal(p.usable, best, `plan ${i}`);
    kinds[best === 0 ? 'none' : best === p.total ? 'all' : 'some']++;
  }
  // The plans were not all of one kind, which would prove little.
  assert.ok(Math.min(...Object.values(kinds)) >= 40, JSON.stringify(kinds));
});

test('the page opens on the main character and the next weekly reset', () => {
  const a = { ...character(1, 1), id: 'a', lastReadingAt: '2026-12-01T00:00:00Z', lastSeenAt: '' },
    b = { ...a, id: 'b', lastReadingAt: '2026-12-02T00:00:00Z' };
  assert.equal(firstCharacter([a, b], now).id, 'b');
  assert.equal(firstCharacter([{ ...a, main: true }, b], now).id, 'a');
  assert.equal(firstCharacter([], now), null);
  // Wednesday 07:00 UTC; on its last day the one after.
  const resets = { dailyResetHour: 7, weeklyResetDay: 'wednesday' };
  assert.equal(iso(dateChoices(now, resets).reset), '2026-12-30T07:00:00.000Z');
  assert.equal(iso(dateChoices(at('2026-12-29T12:00:00Z'), resets).reset), '2027-01-06T07:00:00.000Z');
});

test('the page shows the plan, keeps names as text and says what it rests on, in both languages', async () => {
  const c = character(100, 0, { characterName: '<b>Lumina', lastReadingAt: '2026-12-20T12:00:00Z', lastSeenAt: '' }),
    unsure = [{ ...run('q', '2026-12-23T20:00:00Z', 40, { dungeon: '<i>Fire' }), why: 'waiting', included: false }],
    runs = [
      run('a', '2026-12-23T19:00:00Z', 80, { unconfirmed: true, room: '<u>Raid' }),
      run('z', '2027-01-05T19:00:00Z'),
    ];
  const choice = {
    character: 'c1',
    target: at('2026-12-24T18:00:00Z'),
    reserve: 90,
    rewards: [{ id: '1', amount: 100, at: at('2026-12-24T09:00:00Z') }],
    include: new Set(),
  };
  const p = plan(c, '2026-12-24T18:00:00Z', { runs, reserve: 90, rewards: choice.rewards });
  const all = { data: { resets: {} }, characters: [c], character: c, choice, now, perCube: 40, plan: p, unsure };
  const html = plannerView(all);
  for (const text of [
    '&lt;b&gt;Lumina',
    '&lt;i&gt;Fire',
    '&lt;u&gt;Raid',
    '80 Odyle (unconfirmed)',
    'You are waiting for a place.',
    'Not counted',
    'An estimate, not a promise',
    '1 run after your date is not counted.',
    'for a surer answer',
    'If you get them, you can spend',
  ])
    assert.ok(html.includes(text), text);
  assert.ok(!/<b>Lumina|<i>Fire|<u>Raid|NaN|undefined/.test(html));
  assert.ok(plannerScenario(all).includes('+100'));
  // Without a plan it says why.
  const why = more => plannerResult({ ...all, plan: null, ...more });
  assert.match(why({}), /has no reading to plan from/);
  assert.match(why({ paused: true }), /The Odyle clock is paused/);
  assert.match(why({ choice: { ...choice, target: now - 1 } }), /Pick a date ahead/);
  assert.match(plannerView({ ...all, characters: [] }), /No character to plan for yet/);
  assert.match(plannerView({ ...all, data: null, failed: true }), /could not be loaded/);
  await useLanguage('cs');
  try {
    assert.match(plannerView(all), /Teď můžeš utratit/);
    assert.ok(!/You can|Spending|Not counted/.test(plannerView(all)));
  } finally {
    await useLanguage('en');
  }
});
