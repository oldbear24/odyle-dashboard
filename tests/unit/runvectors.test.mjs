import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cubeCost, entryOf } from '../../src/catalog.js';
import { capLevel, clockOf } from '../../src/clock.js';
import { runReadiness, valueAt } from '../../src/runready.js';
import { runParty } from '../../src/runs.js';
import { openRuns, planOf, runsOf } from '../../src/planner.js';
import { timestamp } from '../../src/model.js';

// The cases the dashboard, the server (backend/odyle/runvectors_test.go) and the Windows app
// (tests/Odyle.Core.Checks/SharedCaseChecks.cs) share: ../run-vectors.json, whose `clients` says
// who runs what. The dashboard runs every case; what only the page does (words, buttons) is tested
// in runready, runroster, clock and planner.test.mjs.
const vectors = JSON.parse(readFileSync(new URL('../run-vectors.json', import.meta.url), 'utf8'));
const sections = ['costs', 'clock', 'runs', 'promotions', 'forecasts'];
const iso = at => (at === null ? null : new Date(at).toISOString());
// One test per case, so a failure prints its name.
const each = (section, check) => {
  for (const c of vectors[section])
    test(`shared ${section}: ${c.name}`, { skip: c.skip?.dashboard || false }, () => check(c));
};

test('every section has shared cases, with names of their own and a reason where a client skips one', () => {
  for (const s of sections) assert.ok(vectors[s]?.length > 0, `no shared cases of ${s}`);
  const names = sections.flatMap(s => vectors[s].map(c => c.name));
  assert.equal(new Set(names).size, names.length, 'a name is used twice');
  assert.deepEqual(Object.keys(vectors), ['about', 'clients', ...sections], 'a section no client runs');
  for (const c of sections.flatMap(s => vectors[s]))
    for (const [client, reason] of Object.entries(c.skip || {}))
      assert.ok(['dashboard', 'server', 'windows'].includes(client) && reason.length > 10, `${c.name}: skip ${client}`);
});

// As the room page takes it: the dungeon's cost, else the room's, else the server's (src/app/room.js).
const costOf = ({ catalog, room, odylePerCube }, dungeon) =>
  cubeCost(entryOf(catalog, dungeon), room.cost || odylePerCube);

each('costs', c => {
  assert.equal(costOf(c, c.dungeon), c.expect.cost);
  assert.equal(entryOf(c.catalog, c.dungeon)?.unconfirmed ?? false, c.expect.unconfirmed);
});

each('clock', ({ character, clock: rules, expect, ...c }) => {
  const now = Date.parse(c.now),
    state = clockOf(character, now, rules);
  // Nobody reads the character right now, so its value is the estimate, or the saved one without.
  assert.equal(valueAt({ ...character, sharing: true }, now, now, rules), expect?.estimated.total ?? character.value);
  if (!expect) return assert.equal(state, null);
  assert.deepEqual(
    {
      cap: state.cap,
      settled: state.settled,
      tick: state.tick,
      estimated: {
        base: state.base,
        total: state.total,
        projected: state.projected,
        full: state.full,
        next: iso(state.next),
        fills: state.fills.map(f => ({ cap: f.cap, at: iso(f.at) })),
        level: capLevel(state, now),
      },
    },
    expect,
  );
});

// A snapshot's members as the room page lists them (src/app/cards.js flattened).
const entriesOf = members =>
  members.flatMap(({ user, role, characters }) =>
    characters.length
      ? characters.map(c => ({ ...c, user, role, sharing: true }))
      : [{ id: '', user, role, characterName: '', value: 0, confirmed: false, sharing: false }],
  );

each('runs', ({ snapshot, clock: rules, expect, ...c }) => {
  const now = Date.parse(c.now),
    [run] = snapshot.runs,
    entries = entriesOf(snapshot.members);
  const cost = costOf({ ...snapshot, odylePerCube: c.odylePerCube }, run.dungeon),
    { party, waiting } = runParty(run, snapshot.catalog);
  const ready = runReadiness({ ...run, attendees: party }, entries, now, cost, rules),
    start = Math.max(timestamp(run.startsAt), now);
  assert.deepEqual(
    {
      cost,
      account: waiting.includes(c.account) ? 'waiting' : 'going',
      party,
      waiting,
      rows: ready.rows.map(r => ({
        user: r.user,
        character: r.character?.id ?? null,
        picked: r.picked,
        state: r.state,
        observed: { value: r.character?.value ?? null, cubes: r.cubes },
        estimated: {
          value: r.character ? valueAt(r.character, start, now, rules) : null,
          cubes: r.cubesAtStart,
          claims: r.claims,
        },
      })),
      claim: ready.claim,
      of: ready.of,
    },
    expect,
  );
});

each('promotions', ({ before, after, promoted }) => {
  const seats = ({ dungeon, partySize, attendees }) => {
    const { party, waiting } = runParty({ dungeon, attendees }, [{ name: dungeon, cost: 0, partySize }]);
    return { party, waiting };
  };
  assert.deepEqual([seats(before), seats(after)], [before.expect, after.expect]);
  // The page shows the lists alone; the Windows app tells who was promoted.
  assert.deepEqual(
    seats(after).party.filter(user => seats(before).waiting.includes(user)),
    promoted,
  );
});

each('forecasts', ({ character, clock: rules, membershipUntil, reserve, runs, expect, ...c }) => {
  const now = Date.parse(c.now),
    { counted } = runsOf(character.id, openRuns(runs, [], now));
  const plan = planOf({
    character,
    now,
    target: Date.parse(c.target),
    reserve,
    runs: counted,
    rules,
    membershipUntil,
  });
  const what = event => event.run?.id ?? 'reserve',
    short = plan.nothing.shortfall;
  assert.deepEqual(
    {
      counted: counted.map(r => r.id),
      estimated: {
        total: plan.total,
        usable: plan.usable,
        limit: plan.limit && what(plan.limit.event),
        unspent: {
          balance: plan.nothing.balance,
          lost: plan.nothing.lost,
          shortfall: short && { by: what(short.event), missing: short.missing },
        },
        spent: { balance: plan.spending.balance, lost: plan.spending.lost },
      },
    },
    expect,
  );
});
