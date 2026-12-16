import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modesOf, modesText, shortPower, reach, powerBadge, powerLine, powerPlan } from '../../src/power.js';
import { dungeonFacts } from '../../src/catalog.js';
import { runsSection } from '../../src/runs.js';
import { timersView } from '../../src/timers.js';
import { useLanguage } from '../../src/i18n.js';
// The combat power a dungeon's modes ask for (src/power.js): on the wishlist, in planned runs,
// under the run form and on the timers page.
const nest = {
  name: 'Submerged Life Temple',
  cost: 0,
  partySize: 5,
  category: 'Transcendence',
  unconfirmed: true,
  modes: [
    { name: 'Hard', combatPower: 220000 },
    { name: 'Normal', combatPower: 180000 },
  ],
};
const plain = { name: 'Fire <Temple>', cost: 40, partySize: 5, category: '', unconfirmed: false };
const who = (characterName, combatPower) => ({ characterName, combatPower });
const text = html =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

test('a character meets the modes its combat power reaches', async () => {
  await useLanguage('en');
  assert.deepEqual(modesOf(plain), []);
  assert.deepEqual(modesOf(null), []);
  assert.equal(modesOf({ modes: [{ name: 'Normal', combatPower: 0 }] }).length, 0);
  // Rounded down: 179,999 is not shown as the 180k the mode asks for.
  assert.deepEqual([950, 1000, 179999, 220000].map(shortPower), ['950', '1k', '179k', '220k']);
  const names = power => Object.values(reach(nest, power)).map(m => m?.name || null);
  assert.deepEqual(names(179999), [null, 'Normal']);
  assert.deepEqual(names(180000), ['Normal', 'Hard']);
  assert.deepEqual(names(220000), ['Hard', null]);
  // A dungeon that asks for none and a character the armory does not know show no badge.
  assert.equal(powerBadge(plain, 200000), '');
  assert.equal(powerBadge(nest, 0), '');
  assert.equal(powerBadge(null, 200000), '');
  assert.match(
    powerBadge(nest, 171200),
    /power-badge is-short" title="Combat power 171,200 · 8,800 short of Normal 180,000"><span aria-hidden="true">171k ↓</,
  );
  assert.match(
    powerBadge(nest, 190000),
    /is-met" title="Combat power 190,000 · enough for Normal · 30,000 short of Hard 220,000"/,
  );
  // A combat power read days ago says so; one of yesterday does not.
  const ago = days => new Date(Date.now() - days * 86400000).toISOString().replace('T', ' ');
  assert.match(powerBadge(nest, 171200, ago(5)), /read 5d ago"><span aria-hidden="true">~171k ↓</);
  assert.doesNotMatch(powerBadge(nest, 171200, ago(1)), /~|read/);
  assert.match(
    text(powerPlan(nest, [{ ...who('Lumina', 230000), combatPowerAt: ago(5) }, who('Sora', 100000)])),
    /Lumina 230,000 \(5d ago\).*Too lowSora 100,000$/,
  );
  // One mode without a name of its own.
  assert.match(powerBadge({ modes: [{ name: '', combatPower: 50000 }] }, 60000), /enough for this dungeon/);
});

test('a run counts who meets each mode and the form lists them', async () => {
  await useLanguage('en');
  const party = [who('Lumina', 230000), who('Ka', 190000), who('New <one>', 0), who('Sora', 100000)];
  assert.equal(text(powerLine(nest, party)), 'Combat power: Hard 220,000 1/4 · Normal 180,000 2/4 · 1 not known');
  assert.match(powerLine(nest, party), /title="Below it: Sora 100,000"/);
  assert.equal(powerLine(plain, party), '');
  // Nobody's is known, or nobody goes yet: what the dungeon asks for alone.
  assert.equal(text(powerLine(nest, [who('Ka', 0)])), 'Combat power: Hard 220,000 · Normal 180,000');
  assert.equal(text(powerLine(nest, [])), 'Combat power: Hard 220,000 · Normal 180,000');
  const plan = powerPlan(nest, party);
  assert.match(plan, /Normal 180,000 <b>2\/4<\/b><\/dt><dd>Lumina 230,000, Ka 190,000<\/dd>/);
  assert.match(plan, /<dt>Not known<\/dt><dd>New &lt;one&gt;<\/dd>/);
  assert.equal(powerPlan(plain, party), '');
  assert.equal(powerPlan(null, party), '');
  assert.match(powerPlan(nest, [who('Sora', 1)]), /nobody in this room yet/);
  try {
    await useLanguage('cs');
    assert.match(text(powerLine(nest, party)), /^Bojová síla: .* · 1 neznámá$/);
  } finally {
    await useLanguage('en');
  }
});

test('the wishlist, planned runs and the timers page name what a dungeon asks for', async () => {
  await useLanguage('en');
  const party = () => ({ players: [] });
  assert.equal(modesText(plain), '');
  assert.match(
    dungeonFacts(nest, { perCube: 40, party }),
    /5 players · combat power Hard 220,000, Normal 180,000<\/small>/,
  );
  assert.doesNotMatch(dungeonFacts(nest, { perCube: 40, party, power: false }), /combat power/);
  const character = { id: 'c1', user: 'u1', characterName: 'Lumina', displayName: 'L', value: 80, combatPower: 190000 };
  const now = Date.parse('2026-12-17T12:00:00Z');
  const html = runsSection({
    runs: [
      {
        id: 'r1',
        dungeon: nest.name,
        startsAt: '2026-12-17 19:00:00.000Z',
        note: '',
        planner: 'u1',
        attendees: ['u1'],
      },
    ],
    members: [{ user: 'u1', displayName: 'L' }],
    myId: 'u1',
    viewer: false,
    owner: false,
    live: new Set(),
    now,
    suggestions: [],
    catalog: [nest],
    perCube: 40,
    facts: () => '',
    demo: false,
    readiness: () => ({
      rows: [{ user: 'u1', character, cubes: 2, cubesAtStart: 2, claims: true }],
      claiming: 1,
      going: 1,
      missing: [],
    }),
  });
  assert.match(html, /class="power-badge is-met"/);
  assert.match(html, /class="run-power"/);
  assert.match(html, /<div id="run-power"/);
  const timers = catalog => timersView({ game: { odylePerCube: 40, catalog, clock: null }, now, signedIn: false });
  assert.match(timers([nest, plain]), /<th scope="col">Combat power<\/th>/);
  assert.match(
    timers([nest, plain]),
    /<td class="timers-power"><span>Hard <b>220,000<\/b><\/span><span>Normal <b>180,000<\/b><\/span><\/td>/,
  );
  // The column leaves with the last dungeon that asks for any.
  assert.doesNotMatch(timers([plain]), /Combat power/);
});
