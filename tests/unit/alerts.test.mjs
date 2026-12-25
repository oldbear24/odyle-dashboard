import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useLanguage, locale } from '../../src/i18n.js';
import {
  affordAlertText,
  shortAlertText,
  entryAlertText,
  capAlertText,
  defaultNotifications,
} from '../../src/notify.js';
import { accountView } from '../../src/account.js';
// The alerts a player chooses (#277): their words as notifications and their part of the
// Notifications card. The server decides when they are due (backend/odyle/playeralerts.go).
const afford = {
  characterId: 'c1',
  characterName: 'Lumina',
  value: 1095,
  estimate: true,
  dungeons: [
    { name: 'Fire Temple', cost: 40 },
    { name: 'Abyssal Forge: Ludra', cost: 80 },
  ],
};
const short = {
  runId: 'r1',
  room: 'Raid',
  dungeon: 'Fire Temple',
  startsAt: '2026-12-26 19:00:00.000Z',
  characterName: 'Lumina',
  cost: 40,
  expected: 15,
  missing: 25,
};
const left = {
  server: 'Siel',
  region: 'GLOBAL_EU',
  resetAt: '2026-12-30T07:00:00.000Z',
  entries: [
    { name: 'daily', left: 6 },
    { name: 'ascension', left: 3 },
    { name: 'ludra', left: 1, characterId: 'c1', characterName: 'Lumina' },
  ],
};

test('enough Odyle for a dungeon is an estimate unless the game showed it just now', async () => {
  await useLanguage('en');
  assert.deepEqual(affordAlertText(afford), {
    title: 'Lumina has enough Odyle',
    body: `An estimate: about ${(1095).toLocaleString(locale())} Odyle now, enough for: Fire Temple (40), Abyssal Forge: Ludra (80).`,
  });
  assert.match(
    affordAlertText({ ...afford, value: 95, estimate: false }).body,
    /^95 Odyle now, enough for: Fire Temple/,
  );
  await useLanguage('cs');
  const cs = affordAlertText({ ...afford, value: 95 });
  assert.equal(cs.title, 'Lumina má dost Odyle');
  assert.equal(cs.body, 'Odhad: teď asi 95 Odyle, to stačí na: Fire Temple (40), Abyssal Forge: Ludra (80).');
  await useLanguage('en');
});

test('a shortfall says how much and when, always as an estimate, and why the cap is smaller', async () => {
  await useLanguage('en');
  const { title, body } = shortAlertText(short);
  assert.equal(title, 'Lumina may be short for Fire Temple');
  assert.match(body, /^An estimate for the start .+: about 25 Odyle missing \(15 of 40\) · Raid\.$/);
  const ends = { ...short, membershipUntil: '2026-12-26T10:00:00.000Z', cap: 560 };
  assert.match(shortAlertText(ends).body, /Raid\. Your membership ends before it, .+ the cap of 560 from then on\.$/);
  await useLanguage('cs');
  assert.equal(shortAlertText(short).title, 'Lumina možná nebude mít dost na Fire Temple');
  assert.match(
    shortAlertText(ends).body,
    /^Odhad na začátek .+: chybí asi 25 Odyle \(15 z 40\) · Raid\. Členství ti skončí dřív, .+ stropem 560\.$/,
  );
  await useLanguage('en');
});

test('unused entries name each count, the character of its own ones, and only so many', async () => {
  await useLanguage('en');
  const { title, body } = entryAlertText(left);
  assert.match(title, /^Siel: unused entries, reset .+/);
  assert.equal(
    body,
    'Left as the game last showed them: Daily Dungeon 6, Ascension Trial 3, Ludra 1 (Lumina). They are lost at the weekly reset; tickets from items stay.',
  );
  const alts = Array.from({ length: 8 }, (_, i) => ({ name: 'ludra', left: 1, characterName: 'Alt' + i }));
  assert.match(entryAlertText({ ...left, entries: alts }).body, /Ludra 1 \(Alt5\), \+2\./);
  await useLanguage('cs');
  assert.match(entryAlertText(left).title, /^Siel: nevyužité vstupy, reset /);
  assert.match(
    entryAlertText(left).body,
    /^Podle hry naposledy zbývá: Daily Dungeon 6, .+ tickety z předmětů ti zůstanou\.$/,
  );
  await useLanguage('en');
});

test('a cap alert says when the membership ends before the pool is full', async () => {
  await useLanguage('en');
  const alert = {
    characterName: 'Lumina',
    state: 'soon',
    cap: 560,
    settled: true,
    tick: 15,
    at: '2026-12-26T10:00:00.000Z',
  };
  assert.doesNotMatch(capAlertText(alert).body, /membership/);
  assert.match(
    capAlertText({ ...alert, membershipUntil: alert.at }).body,
    /by then your membership ends and the cap is 560\. Each tick of 15/,
  );
});

test('the Notifications card offers the alerts, all off until turned on', async () => {
  await useLanguage('en');
  const view = more =>
    accountView({
      account: { displayName: 'L' },
      characters: 0,
      limits: { characters: 30 },
      now: Date.parse('2026-12-25T12:00:00Z'),
      devices: [],
      apps: [],
      ...more,
    });
  const alertChoices = {
    characters: [
      { id: 'c1', characterName: 'Lumina', server: 'Siel', main: false },
      { id: 'c2', characterName: '<b>Kaelen', server: 'Siel', main: true },
    ],
    dungeons: [{ name: 'Fire Temple', cost: 40 }],
  };
  assert.match(view(), /name="short"\s+>/);
  assert.match(view(), /name="entries"\s+>/);
  assert.match(view(), /<option value="24" selected>24 h before the reset/);
  assert.doesNotMatch(view(), /affordCharacter/, 'nothing to choose from yet');
  const offered = view({ alertChoices });
  assert.match(offered, /<option value="c2" selected>&lt;b&gt;Kaelen<\/option>/, 'the main character first');
  assert.match(offered, /Fire Temple · 40<\/option>/);
  assert.doesNotMatch(offered, /afford-chip/);
  const notifications = {
    ...defaultNotifications,
    kinds: { ...defaultNotifications.kinds, short: true, entries: true },
    entryHours: 6,
    affordable: [
      { character: 'c1', dungeon: 'Fire Temple' },
      { character: 'gone', dungeon: 'Fire Temple' },
    ],
  };
  const on = view({ alertChoices, notifications });
  assert.match(on, /name="short" checked/);
  assert.match(on, /name="entries" checked/);
  assert.match(on, /<option value="6" selected>/, 'a time saved elsewhere is offered too');
  assert.equal(on.match(/class="afford-chip"/g).length, 1, 'a deleted character is not listed');
  assert.match(on, /Lumina · Fire Temple · 40/);
  // Said once from which version on the Windows app shows them.
  assert.equal(on.match(/need Odyle for Windows 1\.11\.0 or later/g).length, 1);
  // While a change is saved, neither another one nor the form goes out.
  assert.match(on, /<fieldset class="afford" >/);
  const saving = view({ alertChoices, notifications, affordSaving: true });
  assert.match(saving, /<fieldset class="afford" disabled>/);
  assert.match(saving, /type="submit" disabled>Save notifications/);
  // A dungeon taken off the list shows, to be removed, also when none is left to choose.
  const off = { ...notifications, affordable: [{ character: 'c1', dungeon: 'Old Cave' }] };
  for (const dungeons of [alertChoices.dungeons, []]) {
    const html = view({ alertChoices: { ...alertChoices, dungeons }, notifications: off });
    assert.match(html, /afford-chip is-gone[^>]*>.+Lumina · Old Cave · no longer in the list/);
    assert.equal(html.includes('affordCharacter'), dungeons.length > 0);
  }
  // At 20 it says so instead of offering another; a deleted character's pair counts for nothing.
  const many = n => ({
    ...notifications,
    affordable: [
      { character: 'gone', dungeon: 'Fire Temple' },
      ...Array.from({ length: n }, (_, i) => ({ character: 'c1', dungeon: 'Cave ' + i })),
    ],
  });
  assert.match(view({ alertChoices, notifications: many(19) }), /affordCharacter/);
  const full = view({ alertChoices, notifications: many(20) });
  assert.match(full, /That is all 20 there can be\. Remove one to add another\./);
  assert.doesNotMatch(full, /affordCharacter/);
});
