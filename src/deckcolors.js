// Deck colours (2.0): the face, pattern (2.4), frame line, accent and main character's band a
// player's deck of cards wears in rooms, won in the card reading. The server sends ids only; this table turns them
// into CSS custom properties (deckTheme), so no string from the server reaches a style attribute
// unless it is a validated #rrggbb colour (custom). The room's decks (deck.js, deck.css) and the
// card reading's collection and preview use it.
import { t } from './i18n.js';
import { escape as esc } from './model.js';
import { deckCard } from './deck.js';
import { defaultClock } from './clock.js';

const ivory = 'linear-gradient(160deg, #F6EEDB, #E7DABD)',
  gold = 'linear-gradient(160deg, #EED9A0, #B8954E 45%, #7A5C16)';
const shades = (...pairs) => pairs.map(([from, to]) => `linear-gradient(160deg, ${from}, ${to})`);
// Patterned faces lay a texture over each of the three shades.
const woven = (...pairs) =>
  shades(...pairs).map(
    v =>
      `repeating-linear-gradient(0deg, rgba(110, 90, 60, 0.06) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(110, 90, 60, 0.05) 0 1px, transparent 1px 3px), ${v}`,
  );
const sheen = (layer, pairs) => shades(...pairs).map(v => `${layer}, ${v}`);
// Three layers of small stars, a brightness a (0 to 1) for each state.
const stars = a =>
  [
    [0.9, 1.4, '255, 250, 235', 0.95, '11px 17px / 89px 83px'],
    [0.7, 1.2, '255, 250, 235', 0.7, '47px 61px / 71px 97px'],
    [0.6, 1, '255, 250, 235', 0.55, '29px 7px / 53px 59px'],
    [1.1, 1.7, '230, 215, 255', 0.85, '67px 41px / 113px 131px'],
  ]
    .map(
      ([dot, edge, rgb, alpha, place]) =>
        `radial-gradient(circle, rgba(${rgb}, ${(a * alpha).toFixed(2)}) 0 ${dot}px, transparent ${edge}px) ${place}`,
    )
    .join(', ');
// Each face has its live, stale and offline variants: the older the reading, the duller the card.
const faces = {
  'face-ivory': { name: () => t('Ivory face'), v: [ivory, ...shades(['#EFE6D0', '#DFD2B6'], ['#E6DDC8', '#D3C7AC'])] },
  'face-parchment': {
    name: () => t('Parchment face'),
    v: shades(['#F3E3C3', '#DCC59A'], ['#EADBBC', '#D3BC92'], ['#E0D3B8', '#CBB690']),
  },
  'face-pearl': {
    name: () => t('Pearl face'),
    v: shades(['#F4F1EA', '#DCD8CE'], ['#EBE8E1', '#D3CFC5'], ['#E1DED7', '#C9C5BB']),
  },
  'face-sage': {
    name: () => t('Sage face'),
    v: shades(['#E4EBDD', '#C9D4BF'], ['#DCE3D5', '#C1CCB7'], ['#D3DACC', '#B9C3AF']),
  },
  'face-rose': {
    name: () => t('Rose face'),
    v: shades(['#F4E1DC', '#E0C3BB'], ['#EBD9D4', '#D7BBB3'], ['#E1D1CC', '#CDB3AB']),
  },
  'face-night': {
    name: () => t('Night face'),
    dark: true,
    v: shades(['#22313C', '#141D25'], ['#1E2A33', '#131A21'], ['#1A242C', '#11171D']),
  },
  'face-emerald': {
    name: () => t('Emerald face'),
    dark: true,
    v: shades(['#1B4334', '#0F271D'], ['#183B2E', '#0E241B'], ['#153328', '#0D2018']),
  },
  'face-linen': {
    name: () => t('Linen face'),
    v: woven(['#F1EBDF', '#DDD3C1'], ['#E8E2D6', '#D4CAB8'], ['#DEDAD0', '#CAC2B2']),
  },
  'face-ash': {
    name: () => t('Ash face'),
    v: shades(['#ECEBE7', '#D2D0C9'], ['#E3E2DE', '#C9C7C0'], ['#D9D8D4', '#BFBDB6']),
  },
  'face-lavender': {
    name: () => t('Lavender face'),
    v: shades(['#EEE6F3', '#D5C8E0'], ['#E5DEEA', '#CCC0D7'], ['#DBD5E0', '#C2B8CC']),
  },
  'face-sky': {
    name: () => t('Sky face'),
    v: shades(['#E6EEF5', '#C9D8E6'], ['#DEE6ED', '#C1D0DE'], ['#D5DCE3', '#B9C6D3']),
  },
  'face-velvet': {
    name: () => t('Velvet face'),
    dark: true,
    v: sheen('radial-gradient(ellipse at 30% 18%, rgba(255, 255, 255, 0.08), transparent 60%)', [
      ['#3E2050', '#1F0F2B'],
      ['#371D47', '#1C0E27'],
      ['#2F1A3C', '#190D22'],
    ]),
  },
  'face-burgundy': {
    name: () => t('Burgundy face'),
    dark: true,
    v: shades(['#4E1A22', '#2A0C12'], ['#45171F', '#260B10'], ['#3B1519', '#210A0E']),
  },
  'face-obsidian': {
    name: () => t('Obsidian face'),
    dark: true,
    v: sheen('linear-gradient(115deg, transparent 34%, rgba(255, 255, 255, 0.08) 48%, transparent 62%)', [
      ['#1F1E26', '#09090C'],
      ['#1C1B22', '#09090B'],
      ['#19181E', '#08080A'],
    ]),
  },
  'face-starfield': {
    name: () => t('Starry sky face'),
    dark: true,
    v: [0.9, 0.65, 0.45].map(
      (a, i) =>
        `${stars(a)}, radial-gradient(ellipse at 78% 22%, rgba(150, 120, 230, ${(0.24 - i * 0.06).toFixed(2)}), transparent 58%), ${shades(['#1D1A4A', '#0A0920'], ['#1A1842', '#0A091D'], ['#17163A', '#09081A'])[i]}`,
    ),
  },
  // Achievement items.
  'face-amber': {
    name: () => t('Amber face'),
    v: shades(['#F2DDB0', '#D9B97A'], ['#EAD5A8', '#D1B172'], ['#DDCAA2', '#C2A66E']),
  },
  'face-wax': {
    name: () => t('Wax face'),
    v: shades(['#F4ECD0', '#E3D3A2'], ['#ECE4C8', '#DBCB9A'], ['#E0D9C1', '#CEC095']),
  },
  'face-map': {
    name: () => t('Old map face'),
    v: shades(['#E8D6AA', '#C9AE76'], ['#E0CEA2', '#C1A66E'], ['#D3C39C', '#B39B6A']),
  },
  'face-midnight': {
    name: () => t('Midnight face'),
    dark: true,
    v: shades(['#1E2440', '#11152A'], ['#1A2038', '#0F1225'], ['#171C32', '#0D1021']),
  },
};
// Card patterns (2.4): drawn over the face inside the frame line, in the deck's line colour (c) and,
// for the legendary ones, its accent (a), both 'r, g, b'. k scales how strong they are (the small
// swatches take more). hub is where the patterns that turn around a point have it: the middle of
// the Odyle ring on a card, which a strip (the top of a card) has below it.
const pattern = draw => (c, a, k, hub) => {
  const p = (rgb, alpha) => `rgba(${rgb}, ${Math.min(1, alpha * k).toFixed(3)})`;
  return draw(
    alpha => p(c, alpha),
    alpha => p(a, alpha),
    hub,
  );
};
const patterns = {
  'pattern-none': { name: () => t('No pattern'), draw: () => 'none' },
  'pattern-pinstripe': {
    name: () => t('Pinstripe'),
    draw: pattern(c => `repeating-linear-gradient(90deg, ${c(0.16)} 0 1px, transparent 1px 7px)`),
  },
  'pattern-dots': {
    name: () => t('Polka dots'),
    draw: pattern(
      c =>
        `radial-gradient(circle, ${c(0.2)} 0 1px, transparent 1.5px) 0 0 / 10px 10px, radial-gradient(circle, ${c(0.2)} 0 1px, transparent 1.5px) 5px 5px / 10px 10px`,
    ),
  },
  'pattern-diagonal': {
    name: () => t('Diagonal lines'),
    draw: pattern(c => `repeating-linear-gradient(135deg, ${c(0.15)} 0 1px, transparent 1px 7px)`),
  },
  'pattern-grid': {
    name: () => t('Grid'),
    draw: pattern(
      c =>
        `repeating-linear-gradient(0deg, ${c(0.13)} 0 1px, transparent 1px 11px), repeating-linear-gradient(90deg, ${c(0.13)} 0 1px, transparent 1px 11px)`,
    ),
  },
  'pattern-trellis': {
    name: () => t('Trellis'),
    draw: pattern(
      c =>
        `repeating-linear-gradient(60deg, ${c(0.13)} 0 1px, transparent 1px 12px), repeating-linear-gradient(-60deg, ${c(0.13)} 0 1px, transparent 1px 12px)`,
    ),
  },
  'pattern-harlequin': {
    name: () => t('Harlequin'),
    draw: pattern(
      c =>
        `conic-gradient(from -45deg, ${c(0.09)} 0 25%, transparent 0 50%, ${c(0.09)} 0 75%, transparent 0) 0 0 / 14px 22px`,
    ),
  },
  'pattern-zigzag': {
    name: () => t('Zigzag'),
    draw: pattern(c =>
      [
        ['135deg', '-8px 0'],
        ['225deg', '-8px 0'],
        ['315deg', '0 0'],
        ['45deg', '0 0'],
      ]
        .map(([angle, at]) => `linear-gradient(${angle}, ${c(0.08)} 25%, transparent 25%) ${at} / 16px 16px`)
        .join(', '),
    ),
  },
  'pattern-waves': {
    name: () => t('Waves'),
    draw: pattern(
      c =>
        `radial-gradient(circle at 50% 0, transparent 6.4px, ${c(0.15)} 6.6px 7.6px, transparent 8px) 0 0 / 16px 9px`,
    ),
  },
  'pattern-tartan': {
    name: () => t('Tartan'),
    draw: pattern(
      (c, a) =>
        `repeating-linear-gradient(0deg, ${c(0.07)} 0 7px, transparent 7px 13px, ${a(0.22)} 13px 14px, transparent 14px 20px), repeating-linear-gradient(90deg, ${c(0.07)} 0 7px, transparent 7px 13px, ${a(0.22)} 13px 14px, transparent 14px 20px)`,
    ),
  },
  'pattern-scales': {
    name: () => t('Dragon scales'),
    draw: pattern(
      c =>
        `radial-gradient(circle at 50% 0, transparent 7.2px, ${c(0.16)} 7.4px 8.4px, ${c(0.05)} 8.8px 11.5px, transparent 12px) 0 0 / 16px 16px, radial-gradient(circle at 50% 0, transparent 7.2px, ${c(0.16)} 7.4px 8.4px, ${c(0.05)} 8.8px 11.5px, transparent 12px) 8px 8px / 16px 16px`,
    ),
  },
  'pattern-chainmail': {
    name: () => t('Chainmail'),
    draw: pattern(
      c =>
        `radial-gradient(circle, transparent 4.6px, ${c(0.14)} 4.8px 5.8px, transparent 6.2px) 0 0 / 12px 12px, radial-gradient(circle, transparent 4.6px, ${c(0.14)} 4.8px 5.8px, transparent 6.2px) 6px 6px / 12px 12px`,
    ),
  },
  'pattern-ripples': {
    name: () => t('Ripples'),
    draw: pattern((c, a, hub) => `repeating-radial-gradient(circle at ${hub}, transparent 0 8px, ${c(0.17)} 8px 9px)`),
  },
  'pattern-sunburst': {
    name: () => t('Sunburst'),
    draw: pattern(
      (c, a, hub) => `repeating-conic-gradient(from 0deg at ${hub}, ${c(0.1)} 0 5deg, transparent 5deg 15deg)`,
    ),
  },
  'pattern-sparkles': {
    name: () => t('Sparkles'),
    draw: pattern(c =>
      [
        [0.9, 5, '0 0 / 36px 36px', 0.42],
        [5, 0.9, '0 0 / 36px 36px', 0.42],
        [0.7, 3, '18px 18px / 36px 36px', 0.3],
        [3, 0.7, '18px 18px / 36px 36px', 0.3],
        [1, 1, '8px 26px / 36px 36px', 0.28],
      ]
        .map(([w, h, at, alpha]) => `radial-gradient(${w}px ${h}px at 50% 50%, ${c(alpha)}, transparent) ${at}`)
        .join(', '),
    ),
  },
  'pattern-fans': {
    name: () => t('Art deco fans'),
    draw: pattern(
      c => `repeating-radial-gradient(circle at 50% 100%, ${c(0.15)} 0 1px, transparent 1px 3.5px) 0 0 / 20px 10px`,
    ),
  },
  'pattern-astrolabe': {
    name: () => t('Astrolabe'),
    draw: pattern(
      (c, a, hub) =>
        `radial-gradient(circle at ${hub}, transparent 0 44px, ${a(0.35)} 44px 45px, transparent 45px 49px, ${c(0.22)} 49px 50px, transparent 50px 86px, ${c(0.2)} 86px 87px, transparent 87px 92px, ${a(0.28)} 92px 93px, transparent 93px 150px, ${c(0.16)} 150px 151px, transparent 151px), repeating-conic-gradient(from 0deg at ${hub}, ${a(0.2)} 0 0.7deg, transparent 0.7deg 7.5deg), repeating-conic-gradient(from 3.75deg at ${hub}, ${c(0.08)} 0 0.5deg, transparent 0.5deg 7.5deg)`,
    ),
  },
  'pattern-wheel': {
    name: () => t('Wheel of fate'),
    draw: pattern(
      (c, a, hub) =>
        `radial-gradient(circle at ${hub}, transparent 0 43px, ${a(0.4)} 43px 45px, transparent 45px 96px, ${c(0.24)} 96px 97.5px, transparent 97.5px 101px, ${a(0.3)} 101px 102px, transparent 102px), repeating-conic-gradient(from 22.5deg at ${hub}, ${c(0.18)} 0 1.4deg, transparent 1.4deg 45deg), repeating-conic-gradient(from 0deg at ${hub}, ${a(0.08)} 0 22.5deg, transparent 22.5deg 45deg)`,
    ),
  },
};
// Lines and accents: one colour for light faces (l) and one for dark faces (d).
const lines = {
  'line-ink': { name: () => t('Ink line'), l: '#23201A', d: '#D8BD7E' },
  'line-gold': { name: () => t('Gold line'), l: '#B8954E', d: '#D8BD7E' },
  'line-silver': { name: () => t('Silver line'), l: '#8E98A3', d: '#C9D2DC' },
  'line-copper': { name: () => t('Copper line'), l: '#A0522D', d: '#E0A27A' },
  'line-emerald': { name: () => t('Emerald line'), l: '#1F5A41', d: '#7FC8A4' },
  'line-blue': { name: () => t('Blue line'), l: '#2F5F8A', d: '#8FC3EA' },
  'line-wine': { name: () => t('Wine line'), l: '#7A2632', d: '#E7A1A9' },
  'line-sepia': { name: () => t('Sepia line'), l: '#6B4423', d: '#D9B48A' },
  'line-slate': { name: () => t('Slate line'), l: '#4A5560', d: '#B7C2CC' },
  'line-plum': { name: () => t('Plum line'), l: '#6A2E63', d: '#D9A8D3' },
  'line-teal': { name: () => t('Teal line'), l: '#1D6B6A', d: '#86D2CF' },
  'line-rosegold': { name: () => t('Rose gold line'), l: '#B0656F', d: '#F0B8AE' },
  'line-indigo': { name: () => t('Indigo line'), l: '#3B3F91', d: '#AEB2F5' },
  'line-amethyst': { name: () => t('Amethyst line'), l: '#6B3FA0', d: '#CDA8F5' },
  'line-bronze': { name: () => t('Bronze line'), l: '#8C6A3A', d: '#D2AE78' },
};
const accents = {
  'accent-gold': { name: () => t('Gold accent'), l: '#8A6A1F', d: '#D8BD7E' },
  'accent-copper': { name: () => t('Copper accent'), l: '#A0522D', d: '#E0A27A' },
  'accent-silver': { name: () => t('Silver accent'), l: '#5F6B78', d: '#C9D2DC' },
  'accent-emerald': { name: () => t('Emerald accent'), l: '#1F5A41', d: '#7FC8A4' },
  'accent-blue': { name: () => t('Blue accent'), l: '#2F5F8A', d: '#8FC3EA' },
  'accent-wine': { name: () => t('Wine accent'), l: '#7A2632', d: '#E7A1A9' },
  'accent-slate': { name: () => t('Slate accent'), l: '#46525E', d: '#B7C2CC' },
  'accent-olive': { name: () => t('Olive accent'), l: '#535E18', d: '#C9D38A' },
  'accent-plum': { name: () => t('Plum accent'), l: '#6A2E63', d: '#DDB0D8' },
  'accent-teal': { name: () => t('Teal accent'), l: '#1D6463', d: '#86D2CF' },
  'accent-rose': { name: () => t('Rose accent'), l: '#9A3449', d: '#F2A6B4' },
  'accent-amber': { name: () => t('Amber accent'), l: '#854B0B', d: '#F2C070' },
  'accent-ember': { name: () => t('Ember accent'), l: '#A3350B', d: '#FF9E6B' },
  'accent-aquamarine': { name: () => t('Aquamarine accent'), l: '#2B7A86', d: '#8FD3E0' },
  'accent-starlight': { name: () => t('Starlight accent'), l: '#5B3E93', d: '#B98CF0' },
};
// The main character's band: the outer frame of its card and strip, the line inside it and the
// ink of the strip's name. The double line ('band') keeps the face and draws two lines instead.
const mains = {
  'main-gold': { name: () => t('Gold band'), outer: gold, line: '#5C4410', ink: '#23201A' },
  'main-silver': {
    name: () => t('Silver band'),
    outer: 'linear-gradient(160deg, #F1F3F5, #A9B1BA 45%, #5F6B78)',
    line: '#3E4752',
    ink: '#23201A',
  },
  'main-copper': {
    name: () => t('Copper band'),
    outer: 'linear-gradient(160deg, #F0C9A8, #B06A3B 45%, #6E3B1C)',
    line: '#4A2410',
    ink: '#23201A',
  },
  'main-green': { name: () => t('Green band'), outer: '#123528', line: '#D8BD7E', ink: '#F6EEDB' },
  'main-wine': { name: () => t('Wine band'), outer: '#5A1E24', line: '#D8BD7E', ink: '#F6EEDB' },
  'main-black': { name: () => t('Black band'), outer: '#23201A', line: '#D8BD7E', ink: '#F6EEDB' },
  'main-double': { name: () => t('Double line'), outer: 'band', line: '#B8954E', ink: '#23201A' },
  'main-pewter': {
    name: () => t('Pewter band'),
    outer: 'linear-gradient(160deg, #7A8088, #4A5058 50%, #33383F)',
    line: '#C9D2DC',
    ink: '#F2F4F6',
  },
  'main-sapphire': {
    name: () => t('Sapphire band'),
    outer: 'linear-gradient(160deg, #3F72A6, #1E4470 50%, #11294A)',
    line: '#CFE0F2',
    ink: '#F2F6FA',
  },
  'main-rosegold': {
    name: () => t('Rose gold band'),
    outer: 'linear-gradient(160deg, #F7DAD0, #D59C94 45%, #B06E6E)',
    line: '#4F2426',
    ink: '#23201A',
  },
  'main-plum': { name: () => t('Plum band'), outer: '#4B2348', line: '#E8C46A', ink: '#F6EEDB' },
  'main-teal': { name: () => t('Teal band'), outer: '#164B4B', line: '#D8BD7E', ink: '#F6EEDB' },
  'main-pearl': {
    name: () => t('Mother-of-pearl band'),
    outer: 'linear-gradient(135deg, #FBF7F1, #E8DEF3 28%, #D9EFF1 52%, #F5E2D6 76%, #EEE9F5)',
    line: '#857C9C',
    ink: '#23201A',
  },
  'main-aurora': {
    name: () => t('Aurora band'),
    outer: 'linear-gradient(135deg, #0D2B3B, #1E7F6E 34%, #6A4FB3 68%, #1A1240)',
    line: '#BFF5E0',
    ink: '#F2FBF8',
  },
  'main-goldleaf': {
    name: () => t('Gold leaf band'),
    outer: 'linear-gradient(115deg, #E9CF86, #F9EDBE 18%, #C29D52 36%, #FFF4C8 52%, #B48F3E 72%, #F0D58A)',
    line: '#3E2E08',
    ink: '#23201A',
  },
  'main-runic': { name: () => t('Runic green band'), outer: '#2E6B4F', line: '#E8C46A', ink: '#F6EEDB' },
  'main-laurel': {
    name: () => t('Laurel band'),
    outer: 'linear-gradient(160deg, #C9D19A, #6B7A3A 45%, #3E4A1E)',
    line: '#2B3312',
    ink: '#23201A',
  },
  'main-crimson': { name: () => t('Crimson band'), outer: '#8E2A2A', line: '#E8C46A', ink: '#F6EEDB' },
};
const tables = { face: faces, pattern: patterns, line: lines, accent: accents, main: mains };
export const deckKinds = ['face', 'pattern', 'line', 'accent', 'main', 'custom'];
export const deckDefaults = {
  face: 'face-ivory',
  pattern: 'pattern-none',
  line: 'line-ink',
  accent: 'accent-gold',
  main: 'main-gold',
};
// The ink and status colours of a light and of a dark face.
const inks = {
  light: {
    ink: '#23201A',
    muted: '#5E5646',
    soft: '#4A4337',
    hair: 'rgba(35, 32, 26, 0.45)',
    track: 'rgba(35, 32, 26, 0.12)',
    ok: '#1F5A41',
    warn: '#A8531A',
    old: '#7A5C16',
    off: '#6E6656',
    full: '#8E2A2A',
    blue: '#2F5F8A',
    violet: '#5B4A93',
  },
  dark: {
    ink: '#F2E9D4',
    muted: '#B9B09A',
    soft: '#D9CFB6',
    hair: 'rgba(242, 233, 212, 0.35)',
    track: 'rgba(242, 233, 212, 0.14)',
    ok: '#8FD4AE',
    warn: '#F0A060',
    old: '#E6CB8B',
    off: '#A89A88',
    full: '#F2A6AB',
    blue: '#8FC3EA',
    violet: '#B9A7EE',
  },
};
const hex = value => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '');
// '#rrggbb' as 'r, g, b' for rgba().
const rgb = value => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)).join(', ');
// Where a pattern turns around a point on a card (deck.css): the ring's middle, in px from the top
// left of the face, so a strip, which is the top of a card, shows the same pattern's top.
const cardHub = '50px 67px';
// Own entries only: an id like "constructor" from elsewhere is no colour.
const has = (kind, id) => Boolean(tables[kind]) && typeof id === 'string' && Object.hasOwn(tables[kind], id);
const kindOf = id => (id === 'custom' ? 'custom' : deckKinds.find(kind => has(kind, id)) || '');
const item = id => tables[kindOf(id)]?.[id] || null;

// The name of a catalogue item as players read it, or '' for an unknown id.
export function deckItemName(id) {
  if (id === 'custom') return t('Your own colours');
  return item(id)?.name() || '';
}
// A safe CSS background for a small swatch of an item, or null for an unknown id.
export function deckSwatch(id, custom) {
  const kind = kindOf(id);
  if (kind === 'face') return faces[id].v[0];
  if (kind === 'pattern') {
    const drawn = patterns[id].draw(rgb(lines['line-ink'].l), rgb(accents['accent-gold'].l), 1.5, '29% 28%');
    return drawn === 'none' ? ivory : `${drawn}, ${ivory}`;
  }
  if (kind === 'line' || kind === 'accent') return tables[kind][id].l;
  if (kind === 'main') {
    const m = mains[id];
    if (m.outer !== 'band') return m.outer;
    const l = m.line;
    return `linear-gradient(90deg, ${l} 0 2px, transparent 2px 4px, ${l} 4px 5px, transparent 5px calc(100% - 5px), ${l} calc(100% - 5px) calc(100% - 4px), transparent calc(100% - 4px) calc(100% - 2px), ${l} calc(100% - 2px)), ${ivory}`;
  }
  if (kind === 'custom')
    return hex(custom?.line) || 'conic-gradient(#8A6A1F, #A0522D, #7A2632, #5B4A93, #2F5F8A, #1F5A41, #8A6A1F)';
  return null;
}
// What the card reading shows for an item: its kind, name and swatch; null for an unknown id.
export function catalogVisual(id, custom) {
  const kind = kindOf(id);
  return kind
    ? { id, kind, name: deckItemName(id), swatch: deckSwatch(id, custom), dark: Boolean(faces[id]?.dark) }
    : null;
}

// The CSS custom properties of a deck ({face, pattern, line, accent, main, custom?}); unknown or missing
// ids fall back to the defaults. A double-line main sets no --deck-main-outer, so its card keeps
// its face (deck.css).
export function deckTheme(deck) {
  const pick = (kind, id) => (has(kind, id) ? tables[kind][id] : tables[kind][deckDefaults[kind]]);
  const face = pick('face', deck?.face),
    dark = Boolean(face.dark),
    side = dark ? 'd' : 'l',
    c = dark ? inks.dark : inks.light,
    main = pick('main', deck?.main),
    band = main.outer === 'band';
  const custom = deck?.custom && typeof deck.custom === 'object' ? deck.custom : {};
  const line = hex(custom.line) || pick('line', deck?.line)[side],
    accent = hex(custom.accent) || pick('accent', deck?.accent)[side];
  const vars = {
    '--deck-face': face.v[0],
    '--deck-face-stale': face.v[1],
    '--deck-face-off': face.v[2],
    '--deck-ink': c.ink,
    '--deck-muted': c.muted,
    '--deck-soft': c.soft,
    '--deck-hair': c.hair,
    '--deck-track': c.track,
    '--deck-pattern': pick('pattern', deck?.pattern).draw(rgb(line), rgb(accent), dark ? 0.9 : 1, cardHub),
    '--deck-line': line,
    '--deck-accent': accent,
    '--deck-ok': c.ok,
    '--deck-warn': c.warn,
    '--deck-old': c.old,
    '--deck-off': c.off,
    '--deck-full': c.full,
    '--deck-blue': c.blue,
    '--deck-violet': c.violet,
    '--deck-main-line': main.line,
    '--deck-main-ink': band ? c.ink : main.ink,
    '--deck-main-edge': band ? '2px' : '1px',
    '--deck-main-inner': band ? main.line : c.hair,
  };
  if (!band) vars['--deck-main-outer'] = main.outer;
  return vars;
}
// The same as a style attribute's value.
export const deckStyle = deck =>
  esc(
    Object.entries(deckTheme(deck))
      .map(([name, value]) => `${name}:${value}`)
      .join(';'),
  );

// One front card in a deck's colours for the card reading's preview, without actions: a sample
// { name, className, value, state: 'live' | 'stale' | 'offline', main }. Needs deck.css.
export function deckPreview(deck, sample = {}, now = Date.now()) {
  const seen = { live: 0, stale: 60000, offline: 3 * 3600000 }[sample.state] ?? 0;
  const c = {
    id: '',
    characterName: String(sample.name || ''),
    className: String(sample.className || ''),
    value: Math.max(0, Number(sample.value) || 0),
    main: sample.main ?? true,
    sharing: true,
    confirmed: true,
    valid: true,
    source: 'packet',
    lastReadingAt: new Date(now - seen).toISOString(),
    lastSeenAt: new Date(now - seen).toISOString(),
  };
  return `<div class="deck is-preview" style="${deckStyle(deck)}"><div class="deck-stack">${deckCard(c, { position: 1, now, cost: 40, rules: defaultClock })}</div></div>`;
}
