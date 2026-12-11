import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useLanguage } from '../../src/i18n.js';
import {
  chanceOf,
  scoreOf,
  pool,
  tierOdds,
  wheelTurn,
  fortuneView,
  defaultRules,
  cardName,
} from '../../src/fortune.js';
import deck from '../../src/fortune/deck.json' with { type: 'json' };

const catalog = [
  { id: 'face-ivory', kind: 'face', rarity: 'default' },
  { id: 'face-parchment', kind: 'face', rarity: 'common' },
  { id: 'face-pearl', kind: 'face', rarity: 'common' },
  { id: 'frame-beads', kind: 'frame', rarity: 'uncommon' },
  { id: 'main-double', kind: 'main', rarity: 'legendary' },
  { id: 'texture-holo', kind: 'texture', rarity: 'legendary' },
  { id: 'line-ink', kind: 'line', rarity: 'default' },
  { id: 'line-gold', kind: 'line', rarity: 'free' },
  { id: 'accent-ember', kind: 'accent', rarity: 'free' },
  { id: 'face-amber', kind: 'face', rarity: 'common', achievement: true },
];
const state = (extra = {}) => ({
  readings: 2,
  perCharacter: 1,
  deck: { owned: ['face-ivory', 'face-parchment'], worn: { face: 'face-parchment' } },
  catalog,
  rules: defaultRules,
  stats: { total: 0 },
  history: [],
  ...extra,
});

test('the deck has 78 cards in order, each with its texts in both languages', () => {
  assert.equal(deck.length, 78);
  deck.forEach((card, i) => {
    assert.equal(card.index, i);
    assert.ok(card.fortuneScore >= -2 && card.fortuneScore <= 2, card.file);
    for (const place of ['past', 'present', 'challenge', 'advice', 'future'])
      assert.ok(card.positions[place].en && card.positions[place].cs, `${card.file} ${place}`);
  });
});

test('the chance follows the curve, doubled, and the score weighs the five places', () => {
  assert.deepEqual(
    [-2, -1, 0, 1, 2].map(s => chanceOf(s)),
    [0, 5, 10, 37.5, 80],
  );
  assert.equal(chanceOf(2, 3), 100, 'never above 100 %');
  assert.equal(chanceOf(0, 1), 5);
  // The Sun (+2) in the future alone: 0.3 × 2.
  const sun = deck.findIndex(c => c.file === '19-the-sun');
  const neutral = deck.findIndex(c => c.fortuneScore === 0);
  assert.equal(scoreOf([neutral, neutral, neutral, neutral, sun]), 0.6);
  assert.equal(scoreOf([sun, sun, sun, sun, sun]), 2);
});

test('the pool leaves out owned, default, free and achievement colours and splits each rarity', () => {
  const { items, total } = pool(state());
  assert.deepEqual(
    items.map(i => [i.id, i.weight]),
    [
      ['face-pearl', 25],
      ['frame-beads', 30],
      ['main-double', 0.5],
      ['texture-holo', 0.5],
    ],
  );
  assert.equal(total, 56);
  const odds = tierOdds(state(), 50);
  assert.equal(Math.round(odds.reduce((s, o) => s + o.share, 0)), 100);
  assert.equal(odds.find(o => o.tier === 'epic').left, 0);
  // The wheel stops with the roll under the pointer.
  assert.equal(wheelTurn(0), 1800);
  assert.equal(wheelTurn(50), 1620);
});

test('the page lays out the cards, the odds, the wheel and what was won', async () => {
  await useLanguage('en');
  const fresh = fortuneView({ state: state() });
  assert.match(fresh, /data-action="fortune-read">Lay out the cards/);
  assert.match(fresh, /<strong>2<\/strong><small>readings<\/small>/);
  assert.equal((fresh.match(/class="fortune-slot"/g) || []).length, 5, 'five empty places');
  const reading = {
    id: 'r',
    at: '2026-12-05 10:00:00.000Z',
    cards: [0, 1, 2, 3, 19],
    score: 1,
    chance: 37.5,
    roll: 12.34,
    win: true,
    prize: 'face-pearl',
  };
  const won = fortuneView({ state: state(), reading });
  assert.equal((won.match(/fortune-slot has-card is-dealt is-open/g) || []).length, 5);
  assert.match(won, new RegExp(`<strong>${cardName(19)}</strong>`));
  assert.match(won, /Fortune smiles on you/);
  assert.match(won, /data-fortune-wear="face-pearl" data-kind="face">Wear/);
  assert.match(won, /--turn:1755.576deg/);
  assert.match(won, /data-action="fortune-read">New reading/);
  // While it plays the outcome waits hidden, and the collection and history are still the ones
  // before the reading: nothing tells the result before the wheel stops.
  const after = state({
    deck: { owned: ['face-ivory', 'face-parchment', 'face-pearl'], worn: {} },
    history: [{ ...reading, chance: 37.5 }],
    stats: { total: 1, wins: 1, average: 37.5, highest: 37.5, lowest: 37.5, prizes: [{ id: 'face-pearl', n: 1 }] },
  });
  const playing = fortuneView({ state: after, before: state(), reading, open: false, busy: true });
  assert.match(playing, /<div class="fate-outcome" hidden>/);
  assert.match(playing, /<strong>2<\/strong><small>collection<\/small>/);
  assert.doesNotMatch(playing, /fortune-history|fortune-stats/);
  assert.match(
    playing,
    /swatch-item rarity-common is-locked"><span class="swatch" [^>]*>\?<\/span><span class="swatch-name">Pearl/,
  );
  const shown = fortuneView({ state: after, before: state(), reading });
  assert.match(shown, /<strong>3<\/strong><small>collection<\/small>/);
  assert.match(shown, /fortune-history/);
  // The odds are those the reading had: the pearl face still in the pool.
  assert.match(shown, /<tr class="rarity-common"><th scope="row">Common colours<\/th><td>44[.,]6 %/);
  const lost = fortuneView({ state: state(), reading: { ...reading, win: false, prize: '', roll: 80 } });
  assert.match(lost, /No fortune/);
  // Out of readings, or every colour owned: no button.
  assert.match(
    fortuneView({ state: state({ readings: 0 }) }),
    /Another reading comes tomorrow with the first character the reader reads/,
  );
  const all = state({ deck: { owned: catalog.map(c => c.id), worn: {} } });
  assert.match(fortuneView({ state: all }), /There is no deck colour left for you to win/);
  assert.doesNotMatch(fortuneView({ state: all }), /data-action="fortune-read"/);
  // The line and accent are free: every named colour and one of your own, owned or not; the
  // collection counts only what the Wheel gives.
  const free = fortuneView({ state: state({ deck: { owned: ['face-ivory'], worn: { line: '#1d6b8a' } } }) });
  assert.match(free, /class="colour-chip" style="background:#B8954E" data-fortune-wear="line-gold" data-kind="line"/);
  assert.match(free, /data-fortune-wear="accent-gold" data-kind="accent" aria-pressed="true"/);
  assert.match(free, /class="colour-own is-worn"[^>]*><input type="color" data-fortune-colour="line" value="#1d6b8a">/);
  assert.match(free, /<h2>Deck colours <span>1 \/ 7<\/span><\/h2>/);
  assert.doesNotMatch(
    free,
    /swatch-item[^"]*"><span class="swatch"[^>]*>[^<]*<\/span><span class="swatch-name">Gold line/,
  );
  // Signed out: what it is and how to start.
  assert.match(fortuneView({ state: null, signedIn: false }), /data-action="discord"/);
});

// The odds table has headings of its own: in Czech, "Share" and "Left" elsewhere are a button
// (Sdílet) and a side (Vlevo).
test('the odds table names its columns in Czech as a share of wins and the colours left', async () => {
  await useLanguage('cs');
  const html = fortuneView({ state: state() });
  assert.match(html, /<th>Podíl výher<\/th><th>Šance teď<\/th><th>Zbývá barev<\/th>/);
  assert.doesNotMatch(html, /Sdílet|Vlevo/);
  await useLanguage('en');
  assert.match(fortuneView({ state: state() }), /<th>Share of wins<\/th><th>Chance now<\/th><th>Colours left<\/th>/);
});
