import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useLanguage } from '../../src/i18n.js';
import { keyText, keysOf, keysLine } from '../../src/keysline.js';
const now = Date.parse('2026-12-03T20:00:00Z');
const both = {
  id: 'c1',
  characterName: 'Keybearer',
  keys: {
    invasion: { base: 6, bonus: 0, at: '2026-12-02T20:00:00.000Z' },
    shugo: { base: 3, bonus: 3, at: '2026-12-03T18:00:00.000Z' },
    abyss: { base: 9, bonus: 0, at: '2026-12-03T18:00:00.000Z' },
  },
};

test('a count reads as the game shows it', () => {
  assert.equal(keyText({ base: 3, bonus: 3 }), '3+3');
  assert.equal(keyText({ base: 6, bonus: 0 }), '6');
  assert.equal(keyText({ base: 6 }), '6');
  assert.equal(keyText({ base: 0, bonus: 2 }), '0+2');
  assert.equal(keyText({ base: '4', bonus: null }), '4');
  assert.equal(keyText({ base: -1, bonus: 2.7 }), '0+2');
  assert.equal(keyText(null), '0');
});

test('only the known counts are listed, Shugo first', () => {
  assert.deepEqual(
    keysOf(both).map(k => k.name),
    ['shugo', 'invasion'],
  );
  assert.deepEqual(
    keysOf({ keys: { invasion: { base: 1 } } }).map(k => k.name),
    ['invasion'],
  );
  for (const none of [{}, { keys: null }, { keys: {} }, { keys: 'x' }, { keys: { shugo: 3 } }, null])
    assert.deepEqual(keysOf(none), []);
});

test('the row shows the counts compactly and says in its tooltip when they changed', async () => {
  try {
    await useLanguage('en');
    const line = keysLine(both, now);
    assert.match(line, /class="place-line keys-line"/);
    assert.match(line, /<span class="keys-counts">Shugo 3\+3 · Invasion 6<\/span>/);
    assert.match(
      line,
      /title="Keys of Keybearer as the game last showed them\nShugo Festival keys: 3 \+ 3 from items · changed 2h ago\nDimensional Invasion keys: 6 · changed 1d ago"/,
    );
    assert.doesNotMatch(line, /abyss|Abyss|· 9|: 9/);
    assert.match(
      keysLine({ characterName: 'A', keys: { shugo: { base: 2, bonus: 0, at: '2026-12-03T19:59:30.000Z' } } }, now),
      /Shugo 2</,
    );
    assert.equal(keysLine({ characterName: 'A' }, now), '');
    assert.equal(keysLine({ characterName: 'A', keys: {} }, now), '');
    // Names are escaped.
    assert.match(keysLine({ ...both, characterName: '<b>"x"</b>' }, now), /Keys of &lt;b&gt;&quot;x&quot;&lt;\/b&gt;/);
    await useLanguage('cs');
    const cs = keysLine(both, now);
    assert.match(cs, /Shugo 3\+3 · Invaze 6/);
    assert.match(
      cs,
      /Klíče postavy Keybearer, jak je hra naposledy ukázala\nKlíče Shugo festivalu: 3 \+ 3 z předmětů · změna před 2 h/,
    );
  } finally {
    await useLanguage('en');
  }
});
