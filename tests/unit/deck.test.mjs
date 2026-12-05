import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { useLanguage } from '../../src/i18n.js';
import { roman, frontIndex, deckStatus, deckCard, deckStrip } from '../../src/deck.js';
import {
  deckKinds,
  deckTheme,
  deckStyle,
  deckSwatch,
  deckItemName,
  catalogVisual,
  deckPreview,
} from '../../src/deckcolors.js';
import { defaultClock } from '../../src/clock.js';

const now = Date.parse('2026-12-05T12:30:00Z'),
  iso = ms => new Date(ms).toISOString();
const character = (fields = {}) => ({
  id: 'c1',
  user: 'u1',
  displayName: 'Tomixus',
  characterName: 'Tomixus',
  className: 'Templar',
  level: 45,
  sharing: true,
  confirmed: true,
  valid: true,
  source: 'packet',
  value: 265,
  lastSeenAt: iso(now - 2000),
  lastReadingAt: iso(now - 60000),
  ...fields,
});

test('deck colours map ids to CSS properties, fall back to the defaults and validate custom colours', () => {
  assert.deepEqual(deckKinds, ['face', 'pattern', 'line', 'accent', 'main', 'custom']);
  const plain = deckTheme(undefined);
  assert.equal(plain['--deck-face'], 'linear-gradient(160deg, #F6EEDB, #E7DABD)');
  assert.equal(plain['--deck-line'], '#23201A');
  assert.equal(plain['--deck-accent'], '#8A6A1F');
  assert.equal(plain['--deck-main-outer'], 'linear-gradient(160deg, #EED9A0, #B8954E 45%, #7A5C16)');
  assert.deepEqual(deckTheme({ face: 'nope', line: 'x', main: '"><script>' }), plain);
  // A dark face takes the lines' and accents' dark colours and light ink.
  const night = deckTheme({ face: 'face-night', line: 'line-silver', accent: 'accent-silver', main: 'main-black' });
  assert.equal(night['--deck-line'], '#C9D2DC');
  assert.equal(night['--deck-accent'], '#C9D2DC');
  assert.equal(night['--deck-ink'], '#F2E9D4');
  assert.equal(night['--deck-face-off'], 'linear-gradient(160deg, #1A242C, #11171D)');
  // The double line keeps the face: no outer band of its own.
  const band = deckTheme({ main: 'main-double' });
  assert.equal(band['--deck-main-outer'], undefined);
  assert.equal(band['--deck-main-edge'], '2px');
  // Custom colours only as #rrggbb.
  assert.equal(deckTheme({ custom: { line: '#c0a0ff', accent: 'red;x' } })['--deck-line'], '#c0a0ff');
  assert.equal(deckTheme({ custom: { line: '#c0a0ff', accent: 'red;x' } })['--deck-accent'], '#8A6A1F');
  assert.doesNotMatch(deckStyle({ custom: { line: '#000000;background:url(x)' } }), /url/);
  assert.match(deckStyle({}), /^--deck-face:linear-gradient\(160deg, #F6EEDB, #E7DABD\);--deck-face-stale:/);
  // No pattern by default; a pattern is drawn in the line colour, the custom one too.
  assert.equal(plain['--deck-pattern'], 'none');
  assert.match(
    deckTheme({ pattern: 'pattern-pinstripe' })['--deck-pattern'],
    /^repeating-linear-gradient\(90deg, rgba\(35, 32, 26, 0\.160\)/,
  );
  assert.match(
    deckTheme({ pattern: 'pattern-pinstripe', custom: { line: '#c0a0ff', accent: '#000000' } })['--deck-pattern'],
    /rgba\(192, 160, 255, /,
  );
  // On a dark face in the line's dark colour; the patterns around a point have it at the ring.
  const wheel = deckTheme({ face: 'face-night', pattern: 'pattern-wheel', line: 'line-gold', accent: 'accent-ember' })[
    '--deck-pattern'
  ];
  assert.match(wheel, /rgba\(216, 189, 126, /);
  assert.match(wheel, /rgba\(255, 158, 107, /);
  assert.match(wheel, /at 50px 67px/);
  assert.deepEqual(deckTheme({ pattern: 'face-night' }), plain);
  // Achievement items have their stale and offline faces too.
  assert.equal(deckTheme({ face: 'face-midnight' })['--deck-face-stale'], 'linear-gradient(160deg, #1A2038, #0F1225)');
});

test('deck colour swatches and names for the card reading', async () => {
  await useLanguage('en');
  assert.equal(deckSwatch('line-gold'), '#B8954E');
  assert.equal(deckSwatch('face-sage'), 'linear-gradient(160deg, #E4EBDD, #C9D4BF)');
  assert.match(deckSwatch('main-double'), /#B8954E 0 2px/);
  assert.equal(deckSwatch('custom', { line: '#123456' }), '#123456');
  assert.match(deckSwatch('custom', { line: 'red' }), /^conic-gradient/);
  assert.equal(deckSwatch('unknown'), null);
  // Patterns show on ivory, in the default deck's ink and gold.
  assert.equal(deckSwatch('pattern-none'), 'linear-gradient(160deg, #F6EEDB, #E7DABD)');
  assert.match(
    deckSwatch('pattern-astrolabe'),
    /^radial-gradient\(circle at 29% 28%, .*rgba\(138, 106, 31, .*linear-gradient\(160deg, #F6EEDB, #E7DABD\)$/,
  );
  assert.equal(deckItemName('pattern-scales'), 'Dragon scales');
  assert.equal(catalogVisual('pattern-dots').kind, 'pattern');
  assert.equal(deckItemName('accent-starlight'), 'Starlight accent');
  assert.equal(deckItemName('custom'), 'Your own colours');
  assert.equal(deckItemName('nope'), '');
  assert.deepEqual(catalogVisual('face-night'), {
    id: 'face-night',
    kind: 'face',
    name: 'Night face',
    swatch: 'linear-gradient(160deg, #22313C, #141D25)',
    dark: true,
  });
  assert.equal(catalogVisual('nope'), null);
  await useLanguage('cs');
  assert.equal(deckItemName('main-runic'), 'Runová zeleň');
  await useLanguage('en');
});

// The backend keeps ids, kinds and rarities only (backend/odyle/deckcolors.go): every colour it can
// give needs a look here, of the same kind, with its name in both languages.
test('every deck colour of the backend has a look of its kind and a name in both languages', async () => {
  const source = readFileSync(new URL('../../backend/odyle/deckcolors.go', import.meta.url), 'utf8');
  const items = [...source.matchAll(/\{Id: "([a-z-]+)", Kind: "([a-z]+)", Rarity: "([a-z]+)"/g)].map(m => ({
    id: m[1],
    kind: m[2],
    rarity: m[3],
  }));
  assert.ok(items.length >= 86, `${items.length} colours read from deckcolors.go`);
  assert.equal(new Set(items.map(i => i.id)).size, items.length, 'no id twice');
  await useLanguage('en');
  const english = new Map(items.map(i => [i.id, deckItemName(i.id)]));
  await useLanguage('cs');
  for (const { id, kind } of items) {
    const look = catalogVisual(id);
    assert.ok(look, `${id} has no look in src/deckcolors.js`);
    assert.equal(look.kind, kind, `${id} is a ${kind}`);
    assert.ok(look.swatch, `${id} has a swatch`);
    assert.ok(english.get(id), `${id} has an English name`);
    if (id !== 'custom') assert.notEqual(deckItemName(id), english.get(id), `${id} has a Czech name`);
  }
  await useLanguage('en');
  // Patterned faces keep their pattern in every state and stay valid CSS backgrounds: no quotes,
  // no url(), only the deck's own layers.
  const stars = deckTheme({ face: 'face-starfield', main: 'main-aurora' });
  assert.equal(stars['--deck-ink'], '#F2E9D4');
  for (const key of ['--deck-face', '--deck-face-stale', '--deck-face-off']) {
    assert.match(stars[key], /^radial-gradient\(circle, rgba\(255, 250, 235, 0\.\d\d\) 0 0\.9px/);
    assert.match(stars[key], /linear-gradient\(160deg, #1[0-9A-D]{5}, #0[0-9A-F]{5}\)$/);
  }
  assert.match(deckTheme({ face: 'face-linen' })['--deck-face-off'], /^repeating-linear-gradient\(0deg/);
  for (const { id, kind } of items)
    if (kind !== 'custom')
      for (const value of Object.values(deckTheme({ [kind]: id }))) assert.doesNotMatch(value, /["'<>;]|url\(/);
});

test('a deck numbers its cards and puts the picked, else the first live, else the main character in front', () => {
  assert.deepEqual([1, 2, 3, 4, 9, 14, 40].map(roman), ['I', 'II', 'III', 'IV', 'IX', 'XIV', 'XL']);
  const off = { lastSeenAt: iso(now - 3 * 3600000) },
    main = character({ id: 'a', main: true, ...off }),
    stale = character({ id: 'b', lastSeenAt: iso(now - 60000) }),
    live = character({ id: 'c' });
  assert.equal(frontIndex([main, stale, live], now), 2);
  assert.equal(frontIndex([main, stale], now), 1);
  assert.equal(frontIndex([character({ id: 'x', ...off }), { ...main }], now), 1);
  assert.equal(frontIndex([main, stale, live], now, 'a'), 0);
  assert.equal(frontIndex([main, stale, live], now, 'gone'), 2);
});

test('the status line follows the readiness and the Odyle clock', async () => {
  await useLanguage('en');
  const status = c => deckStatus(c, now, 40, defaultClock);
  assert.deepEqual(status(character()), { tone: 'ok', html: 'Ready', title: '' });
  // 35 live: the tick at 13:00 UTC makes it a cube.
  const low = status(character({ value: 35, parts: { base: 35, bonus: 0 } }));
  assert.equal(low.tone, 'warn');
  assert.match(low.html, /^A cube at \d\d:\d\d$/);
  assert.equal(status(character({ value: 10 })).html, 'Low energy');
  // Full and settled: red, and why in the tooltip.
  const full = status(character({ value: 610, parts: { base: 560, bonus: 50 }, answeredCap: 560 }));
  assert.equal(full.tone, 'full');
  assert.equal(full.html, 'Full');
  assert.match(full.title, /each tick after that is lost/);
  const soon = status(character({ value: 470, parts: { base: 470, bonus: 0 }, answeredCap: 560 }));
  assert.deepEqual([soon.tone, soon.html], ['warn', 'Nearly full']);
  // Not live: why, with an age that ticks in place.
  const offline = status(character({ lastSeenAt: iso(now - 7200000) }));
  assert.equal(offline.tone, 'off');
  assert.match(offline.html, /^Last in game <span data-age="[^"]+">2h ago<\/span>$/);
  const stale = status(character({ lastSeenAt: iso(now - 50000) }));
  assert.equal(stale.tone, 'old');
  assert.match(stale.html, /^Stale reading · <span data-age=/);
  assert.equal(stale.title, 'The reader has not been heard from for 50s');
  assert.equal(status(character({ valid: false })).html, 'Reading ended');
  assert.equal(status(character({ confirmed: false })).html, 'No confirmed reading yet');
});

test('the front card and its strips carry the row classes, actions and escaped text', async () => {
  await useLanguage('en');
  const c = character({
      main: true,
      parts: { base: 215, bonus: 50 },
      gameGroup: { party: 'p' },
      characterName: '<b>Tom</b>',
    }),
    html = deckCard(c, {
      position: 1,
      now,
      cost: 40,
      rules: defaultClock,
      counted: new Set(['c1']),
      stamp: 'party',
      mains: true,
      actions: '<button data-history="c1"></button>',
    });
  assert.match(html, /^<article class="member-card deck-card state-live is-ready is-main"/);
  assert.match(html, /data-deck-card="c1"/);
  assert.match(html, /<span class="deck-roman">I<\/span><span class="deck-stamp is-party">Party<\/span>/);
  assert.match(html, /class="counts-for deck-mark" title="Counts for Tomixus"/);
  assert.match(html, /<button data-history="c1"><\/button><\/div>/);
  assert.match(html, /title="natural 215 · items 50">265/);
  assert.match(html, /aria-label="6 cubes">(<i><\/i>){6}<\/span>/);
  assert.match(html, /class="deck-clock energy-clock" data-clock="c1" data-fresh/);
  assert.match(html, /&lt;b&gt;Tom&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>Tom/);
  assert.match(html, />Templar · Lv 45 · main</);
  // 5 % of the ring per 28 Odyle: 265 of 560.
  assert.match(html, /stroke-dasharray="101\.1 213\.6"/);
  const alt = deckCard(character({ id: 'c2', value: 0, lastSeenAt: iso(now - 86400000) }), {
    position: 3,
    now,
    cost: 40,
    rules: defaultClock,
    mains: true,
  });
  assert.match(alt, /state-offline is-offline"/);
  assert.match(alt, /deck-pips is-empty">no cube</);
  assert.match(alt, />Templar · Lv 45 · alt</);
  const strip = deckStrip(character({ id: 'c2' }), { position: 2, now, cost: 40, user: 'u1' });
  assert.match(strip, /^<button type="button" class="deck-strip state-live" data-deck-pick="c2" data-deck-user="u1"/);
  assert.match(strip, /aria-label="Show Tomixus · 265 Odyle"/);
  // Its text is the name and the value, as in its label: the initials and numeral are CSS (WCAG 2.5.3).
  assert.equal(strip.replace(/<[^>]*>/g, ''), 'Tomixus 265');
  assert.match(strip, /data-initials="TO".*data-roman="II"/);
});

test('the card reading previews a deck from a sample character', async () => {
  await useLanguage('en');
  const html = deckPreview({ face: 'face-rose' }, { name: 'Lumina', className: 'Cleric', value: 180 }, now);
  assert.match(html, /^<div class="deck is-preview" style="--deck-face:linear-gradient\(160deg, #F4E1DC, #E0C3BB\);/);
  assert.match(html, /state-live is-ready is-main/);
  assert.match(html, /LUMINA|Lumina/);
  assert.doesNotMatch(html, /data-history|data-share/);
  assert.match(deckPreview({}, { name: 'X', value: 0, state: 'offline' }, now), /state-offline/);
});
