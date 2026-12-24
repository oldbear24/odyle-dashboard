import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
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
  previewStack,
  lineColours,
  accentColours,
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

test('deck colours map ids to CSS properties, fall back to the defaults and take any line and accent', () => {
  assert.deepEqual(deckKinds, ['face', 'texture', 'pattern', 'frame', 'main', 'line', 'accent']);
  const plain = deckTheme(undefined);
  assert.equal(plain['--deck-face'], 'linear-gradient(160deg, #F6EEDB, #E7DABD)');
  assert.equal(plain['--deck-line'], '#23201A');
  assert.equal(plain['--deck-accent'], '#8A6A1F');
  assert.equal(plain['--deck-main-outer'], 'linear-gradient(160deg, #EED9A0, #B8954E 45%, #7A5C16)');
  assert.deepEqual(
    deckTheme({ face: 'nope', line: 'x', main: '"><script>', frame: 'face-ivory', texture: 'nope' }),
    plain,
  );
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
  // A line or accent of the player's own, only as #rrggbb, on light and dark faces alike.
  assert.equal(deckTheme({ line: '#C0A0FF', accent: 'red;x' })['--deck-line'], '#c0a0ff');
  assert.equal(deckTheme({ line: '#C0A0FF', accent: 'red;x' })['--deck-accent'], '#8A6A1F');
  assert.equal(deckTheme({ face: 'face-night', accent: '#e0569b' })['--deck-accent'], '#e0569b');
  assert.doesNotMatch(deckStyle({ line: '#000000;background:url(x)' }), /url/);
  assert.match(deckStyle({}), /^--deck-face:linear-gradient\(160deg, #F6EEDB, #E7DABD\);--deck-face-stale:/);
  // No pattern by default; a pattern is drawn in the line colour, the player's own too.
  assert.equal(plain['--deck-pattern'], 'none');
  assert.match(
    deckTheme({ pattern: 'pattern-pinstripe' })['--deck-pattern'],
    /^repeating-linear-gradient\(90deg, rgba\(35, 32, 26, 0\.160\)/,
  );
  assert.match(deckTheme({ pattern: 'pattern-pinstripe', line: '#c0a0ff' })['--deck-pattern'], /rgba\(192, 160, 255, /);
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

test('frames are drawn in the line and accent, the strips take their top, and textures lie under them', () => {
  const plain = deckTheme(undefined);
  for (const key of ['--deck-frame', '--deck-frame-strip', '--deck-texture']) assert.equal(plain[key], 'none', key);
  assert.equal(plain['--deck-frame-hair'], 'rgba(35, 32, 26, 0.45)');
  // A frame with lines of its own hides the inner hair line; one of corners keeps it.
  const double = deckTheme({ frame: 'frame-double', line: 'line-teal' });
  assert.match(
    double['--deck-frame'],
    /^linear-gradient\(rgba\(29, 107, 106, 1\), rgba\(29, 107, 106, 1\)\) left 3px top 3px/,
  );
  assert.equal(double['--deck-frame-hair'], 'transparent');
  assert.equal(deckTheme({ frame: 'frame-brackets' })['--deck-frame-hair'], 'rgba(35, 32, 26, 0.45)');
  // A strip is a card's top: no bottom edge or bottom corners, and its corners smaller.
  for (const frame of ['frame-double', 'frame-brackets', 'frame-royal', 'frame-celestial', 'frame-crest']) {
    const theme = deckTheme({ frame });
    assert.match(theme['--deck-frame'], /\bbottom -?[\d.]+px/, frame);
    assert.doesNotMatch(theme['--deck-frame-strip'], /\bbottom -?[\d.]+px/, frame);
  }
  assert.match(deckTheme({ frame: 'frame-brackets' })['--deck-frame'], /left 3\.5px top 3\.5px \/ 20px 2px/);
  assert.match(deckTheme({ frame: 'frame-brackets' })['--deck-frame-strip'], /left 1\.93px top 1\.93px \/ 11px 1\.1px/);
  // The main character's card draws it in the deck's line and accent as the others do: its band
  // changes the edge only (2026-12-12, a band's dark line was lost on a dark face).
  const copper = deckTheme({ frame: 'frame-royal', main: 'main-copper', accent: 'accent-ember' });
  assert.equal(copper['--deck-frame-main'], undefined);
  assert.equal(copper['--deck-frame'], deckTheme({ frame: 'frame-royal', accent: 'accent-ember' })['--deck-frame']);
  assert.match(copper['--deck-frame'], /rgba\(163, 53, 11, 1\)/);
  assert.doesNotMatch(copper['--deck-frame'], /rgba\(74, 36, 16/);
  // Textures: the dashboard's own noise tiles, light or dark for the face, or gradients.
  assert.equal(
    deckTheme({ texture: 'texture-grain' })['--deck-texture'],
    'url(/deck/grain-light.svg) 0 0 / 180px repeat',
  );
  assert.match(
    deckTheme({ face: 'face-night', texture: 'texture-marble' })['--deck-texture'],
    /^url\(\/deck\/marble-dark\.svg\)/,
  );
  assert.match(
    deckTheme({ texture: 'texture-flakes', accent: 'accent-teal' })['--deck-texture'],
    /rgba\(29, 100, 99, 0\.85\)/,
  );
});

test('deck colour swatches and names for the card reading', async () => {
  await useLanguage('en');
  assert.equal(deckSwatch('line-gold'), '#B8954E');
  assert.equal(deckSwatch('face-sage'), 'linear-gradient(160deg, #E4EBDD, #C9D4BF)');
  assert.match(deckSwatch('main-double'), /#B8954E 0 2px/);
  // custom (any line and accent, won before 2.7) still names and shows in old readings.
  assert.match(deckSwatch('custom'), /^conic-gradient/);
  assert.equal(deckSwatch('unknown'), null);
  // Patterns, frames and textures show on ivory, in the deck's line and accent, else ink and gold.
  const ivory = /linear-gradient\(160deg, #F6EEDB, #E7DABD\)$/;
  assert.equal(deckSwatch('pattern-none'), 'linear-gradient(160deg, #F6EEDB, #E7DABD)');
  assert.match(deckSwatch('pattern-astrolabe'), /^radial-gradient\(circle at 29% 28%, .*rgba\(138, 106, 31, /);
  assert.match(deckSwatch('pattern-astrolabe'), ivory);
  assert.match(deckSwatch('frame-royal'), /rgba\(138, 106, 31, 1\)/);
  assert.match(deckSwatch('frame-royal'), ivory);
  assert.match(deckSwatch('frame-double', { line: '#123456' }), /rgba\(18, 52, 86, 1\)/);
  assert.match(deckSwatch('frame-double', { line: 'line-teal' }), /rgba\(29, 107, 106, 1\)/);
  assert.match(deckSwatch('texture-marble'), /^url\(\/deck\/marble-light\.svg\) 0 0 \/ 120px repeat, linear-gradient/);
  assert.equal(deckSwatch('frame-plain'), 'linear-gradient(160deg, #F6EEDB, #E7DABD)');
  assert.equal(deckItemName('pattern-scales'), 'Dragon scales');
  assert.equal(deckItemName('frame-celestial'), 'Celestial');
  assert.equal(deckItemName('texture-holo'), 'Holographic foil');
  assert.equal(catalogVisual('pattern-dots').kind, 'pattern');
  assert.equal(catalogVisual('frame-deco').kind, 'frame');
  assert.equal(catalogVisual('texture-pearl').kind, 'texture');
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
  assert.equal(lineColours.length, 15);
  assert.equal(accentColours.length, 15);
  await useLanguage('cs');
  assert.equal(deckItemName('main-runic'), 'Runová zeleň');
  assert.equal(deckItemName('frame-crest'), 'Erb Odyle');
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
  assert.ok(items.length >= 196, `${items.length} colours read from deckcolors.go`);
  assert.equal(new Set(items.map(i => i.id)).size, items.length, 'no id twice');
  // Every named line and accent is free, and every free one is a line or accent.
  for (const { id, kind, rarity } of items)
    assert.equal(
      rarity === 'free' || (rarity === 'default' && /^(line|accent)-/.test(id)),
      kind === 'line' || kind === 'accent',
      id,
    );
  assert.deepEqual(
    items
      .filter(i => i.kind === 'line')
      .map(i => i.id)
      .sort(),
    [...lineColours].sort(),
  );
  assert.deepEqual(
    items
      .filter(i => i.kind === 'accent')
      .map(i => i.id)
      .sort(),
    [...accentColours].sort(),
  );
  await useLanguage('en');
  const english = new Map(items.map(i => [i.id, deckItemName(i.id)]));
  await useLanguage('cs');
  for (const { id, kind } of items) {
    const look = catalogVisual(id);
    assert.ok(look, `${id} has no look in src/deckcolors.js`);
    assert.equal(look.kind, kind, `${id} is a ${kind}`);
    assert.ok(look.swatch, `${id} has a swatch`);
    assert.ok(english.get(id), `${id} has an English name`);
    if (id !== 'frame-deco') assert.notEqual(deckItemName(id), english.get(id), `${id} has a Czech name`);
  }
  await useLanguage('en');
  // Patterned faces keep their pattern in every state and stay valid CSS backgrounds: no quotes
  // and no url() but the dashboard's own texture tiles, which exist.
  const stars = deckTheme({ face: 'face-starfield', main: 'main-aurora' });
  assert.equal(stars['--deck-ink'], '#F2E9D4');
  for (const key of ['--deck-face', '--deck-face-stale', '--deck-face-off']) {
    assert.match(stars[key], /^radial-gradient\(circle, rgba\(255, 250, 235, 0\.\d\d\) 0 0\.9px/);
    assert.match(stars[key], /linear-gradient\(160deg, #1[0-9A-D]{5}, #0[0-9A-F]{5}\)$/);
  }
  assert.match(deckTheme({ face: 'face-linen' })['--deck-face-off'], /^repeating-linear-gradient\(0deg/);
  const tiles = new Set();
  for (const { id, kind } of items)
    for (const face of ['face-ivory', 'face-night'])
      for (const value of Object.values(deckTheme({ face, [kind]: id }))) {
        assert.doesNotMatch(
          value.replace(/url\(\/deck\/[a-z]+-(light|dark)\.svg\)/g, m => (tiles.add(m), '')),
          /["'<>;]|url\(/,
          id,
        );
      }
  assert.equal(tiles.size, 20, [...tiles].join(' '));
  for (const tile of tiles)
    assert.ok(existsSync(new URL(`../../public${tile.slice(4, -1)}`, import.meta.url)), `${tile} is in public/`);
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

test('a place and PvP share a line of the card, and each has its own without the other', async () => {
  await useLanguage('en');
  const o = { position: 1, now, cost: 40, rules: defaultClock, maps: [{ id: 1110, name: 'Altgard' }] },
    location = { map: 1110, at: iso(now - 120000) },
    pvp = { kills: 104, assists: 9, deaths: 165 };
  const both = deckCard(character({ location, pvp }), o);
  assert.match(both, /<div class="deck-lines"><div class="deck-facts"><button [^>]*data-location="c1"[^]*?>104\/165</);
  assert.doesNotMatch(both, /104 kills<\/span><span class="place-age"/);
  const place = deckCard(character({ location }), o),
    fights = deckCard(character({ pvp }), o);
  assert.doesNotMatch(place + fights, /deck-facts/);
  assert.match(place, /class="place-age"[^>]*>2m ago</);
  assert.match(fights, />104 kills<.*>165 deaths</);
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
  // Four digits and more take a smaller size beside the ring (deck.css).
  assert.match(html, /<div class="deck-hero"><span class="deck-ring/);
  const sized = value =>
    deckCard(character({ value }), { position: 1, now, cost: 40, rules: defaultClock }).match(
      /class="deck-hero([^"]*)"/,
    )[1];
  assert.deepEqual([999, 1000, 2165, 9999, 12345].map(sized), ['', ' is-wide', ' is-wide', ' is-wide', ' is-wider']);
  assert.match(alt, /deck-pips is-empty">no cube</);
  assert.match(alt, />Templar · Lv 45 · alt</);
  const strip = deckStrip(character({ id: 'c2' }), { position: 2, now, cost: 40, user: 'u1' });
  assert.match(strip, /^<button type="button" class="deck-strip state-live" data-deck-pick="c2" data-deck-user="u1"/);
  assert.match(strip, /aria-label="Show Tomixus · 265 Odyle"/);
  // Its text is the name and the value, as in its label: the initials and numeral are CSS (WCAG 2.5.3).
  assert.equal(strip.replace(/<[^>]*>/g, ''), 'Tomixus 265');
  assert.match(strip, /data-initials="TO".*data-roman="II"/);
});

// The card reading previews the deck as rooms show it: the player's name with You and the count,
// the strips of the other sample characters in each state over the main one in front, its class,
// level, clock, cubes, party stamp and keys, and none of the buttons that open dialogs.
test('the card reading previews a whole deck of sample characters as rooms show it', async () => {
  await useLanguage('en');
  const html = deckPreview({ face: 'face-rose' }, { name: 'Lumina' }, now);
  assert.match(html, /^<div class="deck is-preview" style="--deck-face:linear-gradient\(160deg, #F4E1DC, #E0C3BB\);/);
  assert.match(html, /<span class="group-name">Lumina<\/span><span class="deck-you">You<\/span>/);
  assert.match(html, /4 characters · \d ready/);
  const strips = [...html.matchAll(/class="deck-strip state-(\w+)( is-main)?" data-preview-pick="([\w-]+)"/g)].map(
    m => [m[1], m[3]],
  );
  assert.deepEqual(strips, [
    ['live', 'preview-cleric'],
    ['stale', 'preview-sorcerer'],
    ['offline', 'preview-ranger'],
  ]);
  assert.doesNotMatch(html, /data-deck-pick/, 'a room does not take its strips');
  assert.match(html, /state-live is-ready is-main/);
  assert.match(html, /Templar · Lv 45 · main/);
  assert.match(html, /class="deck-stamp is-party"/);
  assert.match(html, /class="deck-pips"/);
  assert.match(html, /entries-line/);
  assert.match(html, /deck-clock energy-clock/);
  assert.doesNotMatch(html, /data-history|data-share|data-location|data-pvp/);
  // A strip brings its card to the front; the main one is a strip then.
  const back = previewStack('Lumina', 'preview-ranger', now);
  assert.match(back, /state-offline is-offline/);
  assert.match(back, /class="deck-strip state-live is-main" data-preview-pick="preview-main"/);
  assert.match(back, /Ranger · Lv 45 · alt/);
  // Without a name the deck is Odyle's.
  assert.match(deckPreview({}, {}, now), /<span class="group-name">Odyle<\/span>/);
});
