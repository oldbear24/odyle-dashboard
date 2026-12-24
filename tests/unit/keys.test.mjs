import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useLanguage } from '../../src/i18n.js';
import { keyText, keysOf, keysLine, serverCounts, countsBody } from '../../src/keysline.js';
const now = Date.parse('2026-12-24T16:00:00Z');
const count = (base, bonus, at = '2026-12-24T14:00:00.000Z') => ({ base, bonus, at });
// The owner's two characters as the game showed them on 24 Dec 2026.
const main = {
  id: 'c1',
  characterName: 'DaveCZ',
  server: 'Lumiel',
  region: 'GLOBAL_EU',
  keys: {
    ascension: count(3, 25),
    daily: count(14, 15),
    invasion: count(1, 0, '2026-12-23T16:00:00.000Z'),
    shugo: count(0, 4),
    ludra: count(0, 1),
    nightmare: count(8, 19),
    abyss: count(9, 0),
  },
};
const alt = {
  ...main,
  id: 'c2',
  characterName: 'DaveTheChant',
  keys: {
    nightmare: count(14, 8),
    ludra: count(1, 0),
    shugo: count(0, 4),
    invasion: count(1, 0),
    daily: count(14, 15),
    ascension: count(3, 25),
  },
};
const text = html =>
  html
    .replace(/<svg.*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

test('a count reads as the game shows it', () => {
  assert.equal(keyText({ base: 3, bonus: 3 }), '3+3');
  assert.equal(keyText({ base: 6, bonus: 0 }), '6');
  assert.equal(keyText({ base: 6 }), '6');
  assert.equal(keyText({ base: 0, bonus: 2 }), '0+2');
  assert.equal(keyText({ base: '4', bonus: null }), '4');
  assert.equal(keyText({ base: -1, bonus: 2.7 }), '0+2');
  assert.equal(keyText(null), '0');
});

test("only the known counts are listed, in the order of the game's character selection", () => {
  assert.deepEqual(
    keysOf(main).map(k => k.name),
    ['nightmare', 'ludra', 'shugo', 'invasion', 'daily', 'ascension'],
  );
  assert.deepEqual(
    keysOf(main)
      .filter(k => k.server)
      .map(k => k.name),
    ['shugo', 'invasion', 'daily', 'ascension'],
  );
  for (const none of [{}, { keys: null }, { keys: {} }, { keys: 'x' }, { keys: { shugo: 3 } }, null]) {
    assert.deepEqual(keysOf(none), []);
    assert.equal(keysLine(none, now), '');
  }
});

test('a card lists every count, a row of the own characters only those of the character', async () => {
  await useLanguage('en');
  try {
    const card = keysLine(main, now);
    assert.equal(text(card), 'Nightmare 8 +19 Ludra 0 +1 Shugo 0 +4 Invasion 1 Daily Dungeon 14 +15 Ascension 3 +25');
    assert.match(card, /^<button class="place-line entries-line" type="button" data-entries="c1"/);
    // On a card the names are for screen readers and the tooltip only.
    assert.equal(card.match(/class="sr-only"/g).length, 6);
    assert.match(
      card,
      /title="Entries of DaveCZ as the game last showed them\nNightmare entries: 8 \+ 19 from items · changed 2h ago\n/,
    );
    assert.match(card, /\nDimensional Invasion keys: 1 · changed 1d ago\n/);
    const row = keysLine(main, now, { own: true, named: true });
    assert.equal(text(row), 'Nightmare 8 +19 Ludra 0 +1');
    assert.doesNotMatch(row, /sr-only/);
    assert.equal(keysLine({ ...main, keys: { shugo: count(1, 0) } }, now, { own: true }), '');
    // Nothing left is drawn fainter.
    assert.match(keysLine({ id: 'c', keys: { ludra: count(0, 0) } }, now), /entry-count is-empty/);
    await useLanguage('cs');
    assert.match(keysLine(main, now), /title="Vstupy postavy DaveCZ, jak je hra naposledy ukázala\n/);
  } finally {
    await useLanguage('en');
  }
});

test("a server's counts stand once above its characters", () => {
  const rows = html =>
    html
      .split('<div class="server-counts"')
      .slice(1)
      .map(r => text('<div' + r));
  assert.deepEqual(rows(serverCounts([main, alt], now)), [
    'Lumiel EU shared by your 2 characters Shugo 0 +4 Invasion 1 Daily Dungeon 14 +15 Ascension 3 +25',
  ]);
  // Another server or region has a line of its own, and counts that differ are the latest shown.
  const away = { ...main, id: 'c3', region: 'GLOBAL_NA', keys: { shugo: count(7, 0) } },
    late = { ...alt, keys: { shugo: count(0, 3, '2026-12-24T15:00:00.000Z') } };
  assert.deepEqual(rows(serverCounts([main, late, away], now)), [
    'Lumiel EU shared by your 2 characters Shugo 0 +3 Invasion 1 Daily Dungeon 14 +15 Ascension 3 +25',
    'Lumiel NA-E shared by your 1 character Shugo 7',
  ]);
  assert.equal(
    serverCounts(
      [
        { ...main, keys: { nightmare: count(1, 0) } },
        { ...main, keys: null },
      ],
      now,
    ),
    '',
  );
  assert.equal(serverCounts([], now), '');
});

test("the dialog lists the character's own counts apart from its server's", () => {
  const [own, shared] = countsBody({ ...main, characterName: '<b>' }, now).split(
    'Shared by every character on Lumiel EU',
  );
  assert.match(text(own), /^Only &lt;b&gt; Nightmare entries changed 2h ago 8 \+19 .*Ludra rewards/);
  assert.doesNotMatch(text(own), /Ascension/);
  assert.match(
    text(shared),
    /Shugo Festival keys .*Dimensional Invasion keys changed 1d ago 1 .*Daily Dungeon entries .*Ascension Trial entries/,
  );
  assert.doesNotMatch(countsBody({ ...main, keys: { ludra: count(1, 0) } }, now), /Shared by every/);
});
