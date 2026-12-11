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
  // 2.8.0
  'face-mint': {
    name: () => t('Mint face'),
    v: shades(['#E3F1EA', '#C4DDD0'], ['#DBE8E2', '#BCD4C8'], ['#D2DFD9', '#B4CABF']),
  },
  'face-peach': {
    name: () => t('Peach face'),
    v: shades(['#F8E3D2', '#E8C3A6'], ['#EFDACB', '#DFBB9F'], ['#E4D2C4', '#D3B399']),
  },
  'face-terracotta': {
    name: () => t('Terracotta face'),
    v: shades(['#EDCDB6', '#D29E80'], ['#E4C5AF', '#C9977A'], ['#D9BCA8', '#BE9075']),
  },
  'face-sapphire': {
    name: () => t('Sapphire face'),
    dark: true,
    v: sheen('radial-gradient(ellipse at 72% 14%, rgba(140, 180, 255, 0.18), transparent 62%)', [
      ['#1D3B74', '#0B1A3D'],
      ['#1A3567', '#0B1836'],
      ['#172E59', '#0A152F'],
    ]),
  },
  'face-nebula': {
    name: () => t('Nebula face'),
    dark: true,
    v: [1, 0.75, 0.5].map(
      (a, i) =>
        `${stars(a * 0.7)}, radial-gradient(ellipse at 24% 72%, rgba(226, 92, 168, ${(0.3 * a).toFixed(2)}), transparent 52%), radial-gradient(ellipse at 78% 26%, rgba(86, 140, 236, ${(0.28 * a).toFixed(2)}), transparent 50%), radial-gradient(ellipse at 52% 50%, rgba(150, 92, 214, ${(0.24 * a).toFixed(2)}), transparent 68%), ${shades(['#1C1231', '#09060F'], ['#1A112C', '#09060E'], ['#170F27', '#08060C'])[i]}`,
    ),
  },
  'face-gilded': {
    name: () => t('Gilded face'),
    v: [
      [0.55, ['#EDD292', '#C9A458', '#A8843C']],
      [0.32, ['#E3CC9C', '#C1A267', '#A28750']],
      [0.18, ['#D8C8A6', '#B8A27A', '#9C8A62']],
    ].map(
      ([shine, [from, middle, to]]) =>
        `linear-gradient(115deg, transparent 30%, rgba(255, 250, 225, ${shine}) 45%, transparent 60%), radial-gradient(ellipse at 28% 18%, rgba(255, 246, 214, ${shine}), transparent 55%), linear-gradient(160deg, ${from}, ${middle} 50%, ${to})`,
    ),
  },
  // Achievements gave these until 3.1.0; the card reading gives them since.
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
// A filled box w × h at x, y of a tile w0 × h0 that repeats: a conic quadrant, so one layer each.
const box = (col, x, y, w, h, w0, h0) =>
  `conic-gradient(from 270deg at ${w}px ${h}px, ${col} 0 25%, transparent 0) ${x}px ${y}px / ${w0}px ${h0}px`;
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
  // 2.8.0
  'pattern-crosses': {
    name: () => t('Little crosses'),
    draw: pattern(c =>
      [box(c(0.2), 4, 7, 7, 1, 14, 14), box(c(0.2), 7, 4, 1, 3, 14, 14), box(c(0.2), 7, 8, 1, 3, 14, 14)].join(', '),
    ),
  },
  'pattern-bricks': {
    name: () => t('Brickwork'),
    draw: pattern(c =>
      [
        `repeating-linear-gradient(180deg, ${c(0.14)} 0 1px, transparent 1px 9px)`,
        box(c(0.14), 0, 1, 1, 8, 18, 18),
        box(c(0.14), 9, 10, 1, 8, 18, 18),
      ].join(', '),
    ),
  },
  'pattern-shippo': {
    name: () => t('Interlocking circles'),
    draw: pattern(c =>
      ['0 0', '100% 0', '0 100%', '100% 100%']
        .map(
          at =>
            `radial-gradient(circle at ${at}, transparent 10.7px, ${c(0.15)} 10.9px 11.9px, transparent 12.1px) 0 0 / 16px 16px`,
        )
        .join(', '),
    ),
  },
  'pattern-meander': {
    name: () => t('Greek key'),
    // A running key, a step 4 px: up the left, along the top, a hook in, and out along the bottom
    // into the next one.
    draw: pattern(c =>
      [
        [0, 0, 1, 9],
        [0, 0, 13, 1],
        [12, 0, 1, 5],
        [4, 4, 9, 1],
        [4, 4, 1, 5],
        [4, 8, 13, 1],
      ]
        .map(([x, y, w, h]) => box(c(0.16), x, y + 4, w, h, 16, 17))
        .join(', '),
    ),
  },
  'pattern-rosette': {
    name: () => t('Flower of life'),
    // Seven circles round the ring (one under it, six round that), in a circle twice as wide.
    draw: pattern((c, a, hub) => {
      const [x, y] = hub.split(' '),
        r = 46;
      const circle = (dx, dy, radius, col) =>
        `radial-gradient(circle at calc(${x} + ${dx}px) calc(${y} + ${dy}px), transparent ${radius - 0.7}px, ${col} ${radius - 0.5}px ${radius + 0.5}px, transparent ${radius + 0.7}px)`;
      return [
        circle(0, 0, 2 * r, a(0.34)),
        circle(0, 0, 2 * r + 4, c(0.16)),
        ...[0, 60, 120, 180, 240, 300].map(deg => {
          const rad = (deg * Math.PI) / 180;
          return circle(+(r * Math.cos(rad)).toFixed(2), +(r * Math.sin(rad)).toFixed(2), r, c(0.2));
        }),
      ].join(', ');
    }),
  },
  'pattern-orbits': {
    name: () => t('Orbits'),
    // The ring is the sun: orbits round it, a planet in the accent on each, and far stars.
    draw: pattern((c, a, hub) => {
      const [x, y] = hub.split(' ');
      // Planets keep clear of the card's value, status and name.
      const orbits = [
        [58, 115, 3],
        [78, 100, 4.2],
        [100, 50, 2.6],
        [126, 40, 5],
        [158, 47, 3.4],
      ];
      return [
        ...orbits.map(([r, deg, size]) => {
          const rad = (deg * Math.PI) / 180;
          return `radial-gradient(circle at calc(${x} + ${+(r * Math.cos(rad)).toFixed(2)}px) calc(${y} + ${+(r * Math.sin(rad)).toFixed(2)}px), ${a(0.7)} 0 ${size}px, transparent ${size + 0.6}px)`;
        }),
        `radial-gradient(circle at ${hub}, ${orbits.map(([r]) => `transparent ${r - 0.6}px, ${c(0.2)} ${r - 0.5}px ${r + 0.5}px, transparent ${r + 0.6}px`).join(', ')})`,
        `radial-gradient(circle, ${c(0.3)} 0 0.7px, transparent 1.1px) 5px 9px / 37px 41px`,
        `radial-gradient(circle, ${c(0.22)} 0 0.6px, transparent 1px) 23px 27px / 29px 31px`,
      ].join(', ');
    }),
  },
};
// Frames (2.7): how the deck's line is drawn on the card face, in the line colour (c) and the accent
// (a), both 'r, g, b' with an alpha to come. Each draw({ c, a, s, strip }) gives background layers
// over the face: s scales the px of a full face (170 × 242) for the small swatches, and strip says
// it is for a strip (the top of a card), which has no bottom corners or bottom edge. hair: false
// hides the face's inner hair line, which a frame of its own lines replaces.
const fill = col => `linear-gradient(${col}, ${col})`;
// A piece drawn at the top left corner and mirrored (fx, fy) into the others: x, y its offset from
// that corner, w × h its size (px or a CSS length).
const len = v => (typeof v === 'number' ? `${v}px` : v);
const at = (img, x, y, w, h, fx = 0, fy = 0) =>
  `${img} ${fx ? 'right' : 'left'} ${len(x)} ${fy ? 'bottom' : 'top'} ${len(y)} / ${len(w)} ${len(h)} no-repeat`;
// A piece centred on the top (or, fy, the bottom) edge, y px in.
const mid = (img, y, w, h, fy = 0) =>
  `${img} center ${fy ? 'bottom' : 'top'} ${len(y)} / ${len(w)} ${len(h)} no-repeat`;
const corners = (strip, piece) =>
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]
    .filter(([, fy]) => !strip || !fy)
    .flatMap(([fx, fy]) => piece(fx, fy));
// A line around the face i px in, w px thick, or what the strip shows of it.
const outline = (col, i, w, strip, img = { x: fill(col), y: fill(col) }) => [
  at(img.x, i, i, `calc(100% - ${2 * i}px)`, w),
  ...(strip ? [] : [at(img.x, i, i, `calc(100% - ${2 * i}px)`, w, 0, 1)]),
  at(img.y, i, i, w, strip ? '100%' : `calc(100% - ${2 * i}px)`),
  at(img.y, i, i, w, strip ? '100%' : `calc(100% - ${2 * i}px)`, 1),
];
// A ring of radius r round a point cx, cy (the top left one, mirrored), w px wide.
const ring = (col, cx, cy, r, w, fx, fy) =>
  at(
    `radial-gradient(circle, transparent ${r - w / 2 - 0.4}px, ${col} ${r - w / 2}px ${r + w / 2}px, transparent ${r + w / 2 + 0.4}px)`,
    cx - r - w,
    cy - r - w,
    2 * (r + w),
    2 * (r + w),
    fx,
    fy,
  );
const dot = (col, cx, cy, r, fx, fy) =>
  at(
    `radial-gradient(circle, ${col} ${r - 0.4}px, transparent ${r + 0.4}px)`,
    cx - r - 1,
    cy - r - 1,
    2 * r + 2,
    2 * r + 2,
    fx,
    fy,
  );
// A diamond of half-width r round cx, cy: four triangles.
const diamond = (col, cx, cy, r, fx, fy) =>
  [
    ['to bottom right', 0, 0],
    ['to bottom left', r, 0],
    ['to top right', 0, r],
    ['to top left', r, r],
  ].map(([to, dx, dy]) =>
    at(
      `linear-gradient(${to}, transparent 50%, ${col} 50%)`,
      cx - r + (fx ? r - dx : dx),
      cy - r + (fy ? r - dy : dy),
      r,
      r,
      fx,
      fy,
    ),
  );
// A diamond of half-width r centred on the top (or bottom) edge, cy px in.
const midDiamond = (col, cy, r, fy = 0) =>
  [
    ['to bottom right', -r / 2, 0],
    ['to bottom left', r / 2, 0],
    ['to top right', -r / 2, r],
    ['to top left', r / 2, r],
  ].map(([to, dx, dy]) =>
    at(
      `linear-gradient(${to}, transparent 50%, ${col} 50%)`,
      `calc(50% + ${dx}px)`,
      cy - r + (fy ? r - dy : dy),
      r,
      r,
      0,
      fy,
    ),
  );
// A jewel centred on the top (or bottom) edge: a disc in a ring.
const midJewel = (inner, outer, cy, r, fy = 0) =>
  mid(
    `radial-gradient(circle, ${inner} ${r * 0.62}px, ${outer} ${r * 0.72}px ${r}px, transparent ${r + 0.4}px)`,
    cy - r - 1,
    2 * r + 2,
    2 * r + 2,
    fy,
  );
// A four-pointed star of radius r round cx, cy.
const sparkle = (col, cx, cy, r, fx, fy) => [
  at(`radial-gradient(${r * 0.16}px ${r}px at 50% 50%, ${col}, transparent)`, cx - r, cy - r, 2 * r, 2 * r, fx, fy),
  at(`radial-gradient(${r}px ${r * 0.16}px at 50% 50%, ${col}, transparent)`, cx - r, cy - r, 2 * r, 2 * r, fx, fy),
  dot(col, cx, cy, r * 0.2, fx, fy),
];
// A four-pointed star of radius r centred on the top (or bottom) edge, cy px in.
const midSparkle = (col, cy, r, fy = 0) => [
  mid(`radial-gradient(${r * 0.16}px ${r}px at 50% 50%, ${col}, transparent)`, cy - r, 2 * r, 2 * r, fy),
  mid(`radial-gradient(${r}px ${r * 0.16}px at 50% 50%, ${col}, transparent)`, cy - r, 2 * r, 2 * r, fy),
  mid(`radial-gradient(circle, ${col} ${r * 0.2 - 0.4}px, transparent ${r * 0.2 + 0.4}px)`, cy - r, 2 * r, 2 * r, fy),
];
// Corner and edge pieces keep clear of the card's number (from 12 px right and 10 px down) and,
// on a strip, of its photo and value: q draws them 0.55 times as large there.
const ornament =
  draw =>
  ({ c, a, s = 1, strip = false }) => {
    const p = n => +(n * s).toFixed(2),
      q = strip ? n => p(n * 0.55) : p;
    const C = (alpha = 1) => `rgba(${c}, ${alpha})`,
      A = (alpha = 1) => `rgba(${a}, ${alpha})`;
    return draw({ C, A, p, q, strip }).flat(3).join(', ') || 'none';
  };
const thin = (p, n) => Math.max(1, p(n));
const frames = {
  'frame-plain': { name: () => t('Plain line'), draw: () => 'none' },
  'frame-double': {
    name: () => t('Double frame'),
    hair: false,
    draw: ornament(({ C, p, strip }) => outline(C(), p(3), thin(p, 1), strip)),
  },
  'frame-bold': {
    name: () => t('Bold line'),
    draw: ornament(({ C, p, strip }) => outline(C(), 0, thin(p, 1.5), strip)),
  },
  'frame-stitched': {
    name: () => t('Stitching'),
    hair: false,
    draw: ornament(({ C, p, strip }) =>
      outline(C(0.85), p(3.5), thin(p, 1), strip, {
        x: `repeating-linear-gradient(90deg, ${C(0.85)} 0 ${p(4)}px, transparent ${p(4)}px ${p(7)}px)`,
        y: `repeating-linear-gradient(180deg, ${C(0.85)} 0 ${p(4)}px, transparent ${p(4)}px ${p(7)}px)`,
      }),
    ),
  },
  'frame-beads': {
    name: () => t('String of beads'),
    hair: false,
    draw: ornament(({ C, p, strip }) => {
      const bead = `radial-gradient(circle, ${C(0.9)} ${p(1.1)}px, transparent ${p(1.6)}px)`;
      return [
        `${bead} left ${p(1.5)}px top ${p(1.5)}px / ${p(5)}px ${p(5)}px repeat-x`,
        ...(strip ? [] : [`${bead} left ${p(1.5)}px bottom ${p(1.5)}px / ${p(5)}px ${p(5)}px repeat-x`]),
        `${bead} left ${p(1.5)}px top ${p(1.5)}px / ${p(5)}px ${p(5)}px repeat-y`,
        `${bead} right ${p(1.5)}px top ${p(1.5)}px / ${p(5)}px ${p(5)}px repeat-y`,
      ];
    }),
  },
  'frame-brackets': {
    name: () => t('Corner brackets'),
    draw: ornament(({ C, A, q, strip }) =>
      corners(strip, (fx, fy) => [
        at(fill(C()), q(3.5), q(3.5), q(20), q(2), fx, fy),
        at(fill(C()), q(3.5), q(3.5), q(2), q(20), fx, fy),
        dot(A(), q(8), q(8), q(1.7), fx, fy),
      ]),
    ),
  },
  'frame-ticket': {
    name: () => t('Ticket corners'),
    draw: ornament(({ C, A, q, strip }) =>
      corners(strip, (fx, fy) => [
        ring(C(), 0, 0, q(9), thin(q, 1.2), fx, fy),
        ring(A(0.85), 0, 0, q(13), thin(q, 0.9), fx, fy),
      ]),
    ),
  },
  'frame-rope': {
    name: () => t('Twisted rope'),
    hair: false,
    draw: ornament(({ C, p, strip }) =>
      outline(C(), p(2.5), p(3.5), strip, {
        x: `repeating-linear-gradient(60deg, ${C(0.9)} 0 ${p(1.4)}px, transparent ${p(1.4)}px ${p(3.6)}px)`,
        y: `repeating-linear-gradient(150deg, ${C(0.9)} 0 ${p(1.4)}px, transparent ${p(1.4)}px ${p(3.6)}px)`,
      }),
    ),
  },
  'frame-deco': {
    name: () => t('Art deco'),
    hair: false,
    draw: ornament(({ C, A, p, q, strip }) => [
      outline(C(0.5), p(3), thin(p, 1), strip),
      corners(strip, (fx, fy) => [
        at(fill(C()), q(5.5), q(5.5), q(30), thin(q, 1.5), fx, fy),
        at(fill(C()), q(5.5), q(5.5), thin(q, 1.5), q(30), fx, fy),
        at(fill(C()), q(8.5), q(8.5), q(18), thin(q, 1), fx, fy),
        at(fill(C()), q(8.5), q(8.5), thin(q, 1), q(18), fx, fy),
        at(fill(A()), q(1.5), q(1.5), q(3), q(3), fx, fy),
      ]),
      midDiamond(A(), q(3.5), q(4)),
      strip ? [] : midDiamond(A(), p(3.5), p(4), 1),
    ]),
  },
  'frame-inlay': {
    name: () => t('Inlay'),
    hair: false,
    draw: ornament(({ C, A, p, q, strip }) => [
      outline(C(), p(4), thin(p, 1), strip),
      outline(C(0.45), p(6.5), Math.max(0.8, p(0.8)), strip),
      corners(strip, (fx, fy) => [
        at(fill(C()), q(2), q(2), q(7), q(7), fx, fy),
        at(fill(A()), q(4), q(4), q(3), q(3), fx, fy),
      ]),
    ]),
  },
  'frame-jewels': {
    name: () => t('Corner jewels'),
    draw: ornament(({ C, A, p, q, strip }) => [
      outline(C(0.6), p(3.5), thin(p, 1), strip),
      corners(strip, (fx, fy) => [
        diamond(C(), q(6.5), q(6.5), q(5.5), fx, fy),
        diamond(A(), q(6.5), q(6.5), q(3.2), fx, fy),
      ]),
      strip
        ? []
        : [
            midDiamond(C(), p(3.5), p(4.5)),
            midDiamond(A(), p(3.5), p(2.6)),
            midDiamond(C(), p(3.5), p(4.5), 1),
            midDiamond(A(), p(3.5), p(2.6), 1),
          ],
    ]),
  },
  'frame-filigree': {
    name: () => t('Filigree'),
    draw: ornament(({ C, A, q, strip }) =>
      corners(strip, (fx, fy) => [
        ring(C(), 0, 0, q(12), thin(q, 1.3), fx, fy),
        ring(C(0.75), 0, 0, q(16), thin(q, 0.8), fx, fy),
        ring(C(0.8), q(21), q(3.6), q(2.8), thin(q, 1), fx, fy),
        ring(C(0.8), q(3.6), q(21), q(2.8), thin(q, 1), fx, fy),
        dot(A(), q(28), q(3.6), q(1.5), fx, fy),
        dot(A(), q(3.6), q(28), q(1.5), fx, fy),
        dot(A(), q(5), q(5), q(2.4), fx, fy),
      ]),
    ),
  },
  'frame-royal': {
    name: () => t('Royal frame'),
    hair: false,
    draw: ornament(({ C, A, p, q, strip }) => [
      outline(A(), p(1.5), p(2.5), strip, {
        x: `linear-gradient(90deg, ${A(0.75)}, ${A()} 30%, ${A(0.7)} 50%, ${A()} 70%, ${A(0.75)})`,
        y: `linear-gradient(180deg, ${A(0.75)}, ${A()} 30%, ${A(0.7)} 50%, ${A()} 70%, ${A(0.75)})`,
      }),
      outline(C(), p(6), thin(p, 1), strip),
      corners(strip, (fx, fy) => [dot(C(), q(6.5), q(6.5), q(5), fx, fy), dot(A(), q(6.5), q(6.5), q(3.4), fx, fy)]),
      midJewel(A(), C(), q(6.5), q(5)),
      strip ? [] : midJewel(A(), C(), p(6.5), p(5), 1),
    ]),
  },
  'frame-celestial': {
    name: () => t('Celestial'),
    hair: false,
    draw: ornament(({ C, A, p, q, strip }) => [
      outline(C(0.8), p(4), Math.max(0.8, p(0.8)), strip),
      corners(strip, (fx, fy) => [
        sparkle(A(), q(4.5), q(4.5), q(13), fx, fy),
        sparkle(C(0.85), q(19), q(4.2), q(5), fx, fy),
        sparkle(C(0.85), q(4.2), q(19), q(5), fx, fy),
      ]),
      midSparkle(A(), q(4.5), q(12)),
      strip ? [] : midSparkle(A(), p(4.5), p(12), 1),
    ]),
  },
  // 2.8.0
  'frame-triple': {
    name: () => t('Triple line'),
    hair: false,
    draw: ornament(({ C, p, strip }) => [
      outline(C(), p(2.5), thin(p, 1), strip),
      outline(C(0.75), p(5), thin(p, 1), strip),
      outline(C(0.5), p(7.5), thin(p, 1), strip),
    ]),
  },
  'frame-dashdot': {
    name: () => t('Dash-dot line'),
    hair: false,
    draw: ornament(({ C, p, strip }) => {
      const dashes = deg =>
        `repeating-linear-gradient(${deg}deg, ${C(0.9)} 0 ${p(7)}px, transparent ${p(7)}px ${p(9.5)}px, ${C(0.9)} ${p(9.5)}px ${p(11)}px, transparent ${p(11)}px ${p(13.5)}px)`;
      return outline(C(), p(3.5), thin(p, 1), strip, { x: dashes(90), y: dashes(180) });
    }),
  },
  'frame-crossed': {
    name: () => t('Crossed lines'),
    hair: false,
    // Lines a little in from each edge, run from edge to edge so they cross at the corners.
    draw: ornament(({ C, A, p, q, strip }) => [
      at(fill(C()), 0, p(6), '100%', thin(p, 1)),
      strip ? [] : at(fill(C()), 0, p(6), '100%', thin(p, 1), 0, 1),
      at(fill(C()), p(6), 0, thin(p, 1), '100%'),
      at(fill(C()), p(6), 0, thin(p, 1), '100%', 1),
      outline(C(0.35), p(2.5), thin(p, 1), strip),
      corners(strip, (fx, fy) => diamond(A(), q(6.5), q(6.5), q(2.6), fx, fy)),
    ]),
  },
  'frame-scallop': {
    name: () => t('Scalloped edge'),
    hair: false,
    // Half rings hanging from a line round the face, a lace edge; round fits them to each side.
    draw: ornament(({ C, A, p, q, strip }) => {
      const r = p(4),
        w = thin(p, 1),
        arc = centre =>
          `radial-gradient(circle at ${centre}, transparent ${(r - w / 2 - 0.3).toFixed(2)}px, ${C(0.85)} ${(r - w / 2).toFixed(2)}px ${(r + w / 2).toFixed(2)}px, transparent ${(r + w / 2 + 0.3).toFixed(2)}px)`;
      const y0 = p(3);
      return [
        outline(C(), y0, w, strip),
        `${arc('50% 0')} left 0 top ${y0}px / ${2 * r}px ${r + w}px round no-repeat`,
        strip ? [] : `${arc('50% 100%')} left 0 bottom ${y0}px / ${2 * r}px ${r + w}px round no-repeat`,
        `${arc('0 50%')} left ${y0}px top 0 / ${r + w}px ${2 * r}px no-repeat round`,
        `${arc('100% 50%')} right ${y0}px top 0 / ${r + w}px ${2 * r}px no-repeat round`,
        corners(strip, (fx, fy) => dot(A(), q(3.5), q(3.5), q(2.4), fx, fy)),
      ];
    }),
  },
  'frame-chain': {
    name: () => t('Chain'),
    hair: false,
    // Oval links and the short ones between them round the face, a jewel at each corner.
    draw: ornament(({ C, A, p, q, strip }) => {
      const long = p(14),
        side = p(6),
        y0 = p(1.5),
        link = (deg, rx, ry) =>
          `radial-gradient(ellipse ${rx}px ${ry}px at ${deg ? '50% 36%' : '36% 50%'}, transparent 52%, ${C(0.9)} 60% 86%, transparent 96%)`,
        bar = deg => `linear-gradient(${deg}deg, transparent 72%, ${C(0.9)} 72% 100%)`,
        inset = (side - thin(p, 1)) / 2;
      return [
        `${link(0, p(5), p(2.6))} left 0 top ${y0}px / ${long}px ${side}px round no-repeat`,
        `${bar(90)} left 0 top ${+(y0 + inset).toFixed(2)}px / ${long}px ${thin(p, 1)}px round no-repeat`,
        strip
          ? []
          : [
              `${link(0, p(5), p(2.6))} left 0 bottom ${y0}px / ${long}px ${side}px round no-repeat`,
              `${bar(90)} left 0 bottom ${+(y0 + inset).toFixed(2)}px / ${long}px ${thin(p, 1)}px round no-repeat`,
            ],
        ...[0, 1].flatMap(fx => [
          `${link(1, p(2.6), p(5))} ${fx ? 'right' : 'left'} ${y0}px top 0 / ${side}px ${long}px no-repeat round`,
          `${bar(180)} ${fx ? 'right' : 'left'} ${+(y0 + inset).toFixed(2)}px top 0 / ${thin(p, 1)}px ${long}px no-repeat round`,
        ]),
        corners(strip, (fx, fy) => [
          dot(C(), q(4.5), q(4.5), q(3.4), fx, fy),
          dot(A(), q(4.5), q(4.5), q(2.2), fx, fy),
        ]),
      ];
    }),
  },
  'frame-moon': {
    name: () => t('Phases of the moon'),
    hair: false,
    // The moon from new to full and back along the top, under the line; the bottom keeps clear of
    // the class line.
    draw: ornament(({ C, A, p, q, strip }) => {
      const r = q(4),
        gap = q(11.5),
        cy = q(9.5);
      const moons = fy => {
        const place = (dx, img, w, edge = 'center') =>
          at(
            img,
            edge === 'left'
              ? `calc(50% + ${dx}px)`
              : edge === 'right'
                ? `calc(50% + ${dx - w}px)`
                : `calc(50% + ${dx - w / 2}px)`,
            cy - r - 0.5,
            w,
            2 * r + 1,
            0,
            fy,
          );
        const empty = `radial-gradient(circle, transparent ${r - 1.3}px, ${C(0.9)} ${r - 1}px ${r}px, transparent ${r + 0.4}px)`,
          disc = col => `radial-gradient(circle, ${col} ${r - 0.2}px, transparent ${r + 0.4}px)`,
          half = (side, col) => `radial-gradient(circle at ${side} 50%, ${col} ${r - 0.2}px, transparent ${r + 0.4}px)`;
        return [
          place(-2 * gap, empty, 2 * r + 1),
          place(-gap, empty, 2 * r + 1),
          place(-gap, half('0', C(0.9)), r + 0.5, 'left'),
          place(0, disc(A()), 2 * r + 1),
          place(gap, empty, 2 * r + 1),
          place(gap, half('100%', C(0.9)), r + 0.5, 'right'),
          place(2 * gap, empty, 2 * r + 1),
        ];
      };
      return [
        outline(C(0.8), p(3), thin(p, 1), strip),
        moons(0),
        corners(strip, (fx, fy) => sparkle(A(0.9), q(8.5), q(8.5), q(5), fx, fy)),
      ];
    }),
  },
  // Achievements gave these until 3.1.0; the card reading gives them since.
  'frame-herald': {
    name: () => t("Herald's corners"),
    draw: ornament(({ C, A, p, q, strip }) => [
      outline(C(0.6), p(3), thin(p, 1), strip),
      corners(strip, (fx, fy) =>
        [
          [C(), 14],
          [A(), 8],
        ].map(([col, size]) =>
          at(
            `linear-gradient(to ${fy ? 'top' : 'bottom'} ${fx ? 'left' : 'right'}, ${col} 50%, transparent 50%)`,
            q(3),
            q(3),
            q(size),
            q(size),
            fx,
            fy,
          ),
        ),
      ),
    ]),
  },
  'frame-crest': {
    name: () => t('Odyle crest'),
    hair: false,
    draw: ornament(({ C, A, p, q, strip }) => [
      outline(A(), p(2), p(1.5), strip),
      outline(C(), p(5), thin(p, 1), strip),
      corners(strip, (fx, fy) => [
        ring(C(0.85), 0, 0, q(13), thin(q, 1), fx, fy),
        diamond(A(), q(6.5), q(6.5), q(4.5), fx, fy),
        diamond(C(), q(6.5), q(6.5), q(2), fx, fy),
      ]),
      midDiamond(A(), q(5.5), q(5.5)),
      midDiamond(C(), q(5.5), q(2.5)),
      strip ? [] : [midDiamond(A(), p(5.5), p(5.5), 1), midDiamond(C(), p(5.5), p(2.5), 1)],
    ]),
  },
};
// Textures (2.7): the surface of the card face, under its pattern. draw({ c, a, dark, s }) gives
// background layers; the noise tiles are the dashboard's own files (public/deck), so the page's
// img-src 'self' keeps them.
const tile =
  (name, size) =>
  ({ dark, s }) =>
    `url(/deck/${name}-${dark ? 'dark' : 'light'}.svg) 0 0 / ${+(size * s).toFixed(1)}px repeat`;
const textures = {
  'texture-none': { name: () => t('No texture'), draw: () => 'none' },
  'texture-grain': { name: () => t('Paper grain'), draw: tile('grain', 180) },
  'texture-laid': {
    name: () => t('Laid paper'),
    draw: ({ dark, s }) => {
      const ink = dark ? '242, 233, 212' : '90, 70, 40';
      return `repeating-linear-gradient(0deg, rgba(${ink}, 0.07) 0 ${s}px, transparent ${s}px ${3 * s}px), repeating-linear-gradient(90deg, rgba(${ink}, 0.1) 0 ${s}px, transparent ${s}px ${26 * s}px)`;
    },
  },
  'texture-felt': { name: () => t('Felt'), draw: tile('felt', 240) },
  'texture-watercolour': {
    name: () => t('Watercolour'),
    draw: ({ a, s }) =>
      [
        [38, 30, 22, 26, 0.16],
        [80, 70, 64, 58, 0.11],
        [30, 46, 120, 140, 0.14],
        [60, 44, 150, 210, 0.12],
        [44, 40, 40, 200, 0.1],
      ]
        .map(
          ([rx, ry, x, y, alpha]) =>
            `radial-gradient(${rx * s}px ${ry * s}px at ${x * s}px ${y * s}px, rgba(${a}, ${alpha}), rgba(${a}, ${(alpha * 1.6).toFixed(2)}) 82%, transparent 100%)`,
        )
        .join(', '),
  },
  'texture-aged': {
    name: () => t('Aged paper'),
    draw: ({ dark, s }) => {
      const rim = dark ? '0, 0, 0' : '120, 78, 24';
      return [
        `radial-gradient(ellipse at 50% 45%, transparent 52%, rgba(${rim}, ${dark ? 0.45 : 0.26}) 100%)`,
        ...[
          [4, 130, 30],
          [3, 40, 190],
          [5, 150, 215],
          [2.5, 22, 60],
        ].map(
          ([r, x, y]) =>
            `radial-gradient(circle at ${x * s}px ${y * s}px, rgba(${rim}, 0.2) 0 ${r * s}px, transparent ${r * 2 * s}px)`,
        ),
      ].join(', ');
    },
  },
  'texture-mist': { name: () => t('Mist'), draw: tile('mist', 340) },
  'texture-marble': { name: () => t('Marble'), draw: tile('marble', 300) },
  'texture-brushed': {
    name: () => t('Brushed metal'),
    draw: ({ dark, s }) =>
      `linear-gradient(115deg, transparent 28%, rgba(255, 255, 255, ${dark ? 0.1 : 0.32}) 44%, transparent 60%), repeating-linear-gradient(0deg, rgba(255, 255, 255, ${dark ? 0.04 : 0.18}) 0 ${s}px, rgba(0, 0, 0, ${dark ? 0.1 : 0.035}) ${s}px ${2 * s}px, transparent ${2 * s}px ${3.5 * s}px)`,
  },
  'texture-moire': {
    name: () => t('Moiré silk'),
    draw: ({ c, s }) =>
      `repeating-radial-gradient(circle at 0 0, rgba(${c}, 0.07) 0 ${s}px, transparent ${s}px ${3.2 * s}px), repeating-radial-gradient(circle at 100% 12%, rgba(${c}, 0.07) 0 ${s}px, transparent ${s}px ${3.2 * s}px)`,
  },
  'texture-flakes': {
    name: () => t('Gold leaf flakes'),
    draw: ({ a, s }) =>
      [
        [2.2, 1.4, 0.85, 13, 21, 61, 47],
        [1.4, 2.4, 0.7, 41, 9, 73, 89],
        [1, 1, 0.75, 27, 57, 43, 67],
        [3, 2, 0.55, 5, 77, 97, 113],
        [1.2, 1.8, 0.6, 59, 33, 83, 59],
      ]
        .map(
          ([w, h, alpha, x, y, tw, th]) =>
            `radial-gradient(${w * s}px ${h * s}px at ${x * s}px ${y * s}px, rgba(${a}, ${alpha}), transparent) 0 0 / ${tw * s}px ${th * s}px`,
        )
        .join(', '),
  },
  'texture-pearl': {
    name: () => t('Mother of pearl'),
    draw: ({ dark }) => {
      const k = dark ? 0.5 : 1;
      return `radial-gradient(ellipse at 25% 15%, rgba(255, 255, 255, ${0.35 * k}), transparent 45%), linear-gradient(125deg, rgba(255, 190, 215, ${0.22 * k}), rgba(190, 225, 255, ${0.22 * k}) 30%, rgba(205, 255, 225, ${0.18 * k}) 55%, rgba(255, 235, 190, ${0.22 * k}) 80%, rgba(225, 200, 255, ${0.22 * k}))`;
    },
  },
  'texture-holo': {
    name: () => t('Holographic foil'),
    draw: ({ dark, s }) => {
      const k = dark ? 0.75 : 1;
      const hues = [
        '255, 120, 160',
        '255, 210, 110',
        '140, 240, 170',
        '110, 200, 255',
        '190, 140, 255',
        '255, 120, 160',
      ];
      return `repeating-linear-gradient(120deg, rgba(255, 255, 255, ${0.1 * k}) 0 ${s}px, transparent ${s}px ${4 * s}px), repeating-linear-gradient(115deg, ${hues.map((h, i) => `rgba(${h}, ${0.2 * k}) ${i * 14 * s}px`).join(', ')}), linear-gradient(115deg, transparent 30%, rgba(255, 255, 255, ${0.28 * k}) 46%, transparent 62%)`;
    },
  },
  // 2.8.0
  'texture-canvas': {
    name: () => t("Painter's canvas"),
    draw: ({ dark, s }) => {
      const ink = dark ? '242, 233, 212' : '90, 70, 40',
        thread = (deg, alpha) =>
          `repeating-linear-gradient(${deg}deg, rgba(${ink}, ${alpha}) 0 ${1.4 * s}px, transparent ${1.4 * s}px ${3.4 * s}px)`;
      return `${thread(0, 0.07)}, ${thread(90, 0.06)}, repeating-linear-gradient(90deg, transparent 0 ${23 * s}px, rgba(${ink}, 0.05) ${23 * s}px ${25 * s}px, transparent ${25 * s}px ${61 * s}px)`;
    },
  },
  'texture-speckle': {
    name: () => t('Speckled paper'),
    // Flecks of the line and the accent on tiles of prime sizes, so they never line up.
    draw: ({ c, a, s }) =>
      [
        [c, 0.7, 0.32, 3, 5, 17, 19],
        [c, 0.5, 0.28, 11, 2, 23, 13],
        [a, 0.8, 0.4, 7, 13, 29, 31],
        [c, 0.6, 0.3, 19, 21, 37, 29],
        [a, 0.6, 0.35, 2, 30, 41, 43],
      ]
        .map(
          ([rgb, r, alpha, x, y, tw, th]) =>
            `radial-gradient(circle at ${x * s}px ${y * s}px, rgba(${rgb}, ${alpha}) 0 ${r * s}px, transparent ${(r + 0.5) * s}px) 0 0 / ${tw * s}px ${th * s}px`,
        )
        .join(', '),
  },
  'texture-silk': {
    name: () => t('Satin'),
    draw: ({ dark, s }) => {
      const k = dark ? 0.45 : 1;
      return `linear-gradient(105deg, transparent 8%, rgba(255, 255, 255, ${0.3 * k}) 20%, transparent 32%, rgba(255, 255, 255, ${0.2 * k}) 50%, transparent 64%, rgba(255, 255, 255, ${0.26 * k}) 80%, transparent 92%), linear-gradient(105deg, rgba(0, 0, 0, ${dark ? 0.12 : 0.04}), transparent 40%, rgba(0, 0, 0, ${dark ? 0.12 : 0.05})), repeating-linear-gradient(0deg, rgba(255, 255, 255, ${0.06 * k}) 0 ${s}px, transparent ${s}px ${2 * s}px)`;
    },
  },
  'texture-leather': { name: () => t('Pebbled leather'), draw: tile('leather', 220) },
  'texture-aurora': {
    name: () => t('Aurora veil'),
    // Curtains of green and violet light from the top, fading down.
    draw: ({ dark, s }) => {
      const k = dark ? 1 : 0.7;
      return [
        ...[
          [22, 30, 120, 34, '110, 240, 190'],
          [70, 18, 110, 30, '140, 120, 240'],
          [118, 26, 130, 36, '110, 240, 190'],
          [160, 16, 100, 28, '200, 120, 230'],
        ].map(
          ([x, rx, ry, alpha, rgb]) =>
            `radial-gradient(ellipse ${rx * s}px ${ry * s}px at ${x * s}px 0, rgba(${rgb}, ${((alpha / 100) * k).toFixed(2)}), transparent)`,
        ),
        `repeating-linear-gradient(90deg, rgba(160, 255, 220, ${(0.08 * k).toFixed(2)}) 0 ${2 * s}px, transparent ${2 * s}px ${7 * s}px)`,
      ].join(', ');
    },
  },
  'texture-prism': {
    name: () => t('Prism light'),
    // Rainbow beams fanning out of the top right corner, where the light comes in.
    draw: ({ dark }) => {
      const k = dark ? 0.8 : 1,
        hues = ['255, 120, 160', '255, 200, 110', '150, 240, 160', '110, 200, 255', '190, 140, 255'];
      const beam = (from, width, alpha) =>
        `conic-gradient(from ${from}deg at 100% 0, transparent 0, ${hues.map((h, i) => `rgba(${h}, ${(alpha * k).toFixed(2)}) ${((i + 0.5) * width) / hues.length}deg`).join(', ')}, transparent ${width}deg)`;
      return `radial-gradient(circle at 100% 0, rgba(255, 255, 255, ${(0.55 * k).toFixed(2)}), transparent 22%), ${beam(196, 22, 0.24)}, ${beam(232, 14, 0.18)}, ${beam(258, 9, 0.14)}`;
    },
  },
  // Achievements gave these until 3.1.0; the card reading gives them since.
  'texture-sand': {
    name: () => t('Hourglass sand'),
    // Grains on tiles of prime sizes, so they never line up, settled into a drift at the bottom.
    draw: ({ a, s }) =>
      `${[
        [0.8, 0.5, 3, 7, 13, 11],
        [0.6, 0.45, 9, 2, 17, 19],
        [0.9, 0.4, 5, 15, 23, 21],
        [0.7, 0.5, 18, 6, 29, 31],
        [0.6, 0.4, 11, 26, 37, 33],
        [1, 0.35, 30, 12, 41, 43],
      ]
        .map(
          ([r, alpha, x, y, tw, th]) =>
            `radial-gradient(circle at ${x * s}px ${y * s}px, rgba(${a}, ${alpha}) 0 ${r * s}px, transparent ${(r + 0.5) * s}px) 0 0 / ${tw * s}px ${th * s}px`,
        )
        .join(', ')}, linear-gradient(to top, rgba(${a}, 0.22), rgba(${a}, 0.06) 22%, transparent 40%)`,
  },
  'texture-stardust': {
    name: () => t('Stardust'),
    draw: ({ a, s }) =>
      `${[
        [0.9, 1.5, 0.95, 11, 17, 89, 83],
        [0.7, 1.2, 0.7, 47, 61, 71, 97],
        [0.6, 1, 0.6, 29, 7, 53, 59],
        [1.1, 1.8, 0.85, 67, 41, 113, 131],
      ]
        .map(
          ([d, e, alpha, x, y, tw, th]) =>
            `radial-gradient(circle at ${x * s}px ${y * s}px, rgba(${a}, ${alpha}) 0 ${d * s}px, transparent ${e * s}px) 0 0 / ${tw * s}px ${th * s}px`,
        )
        .join(
          ', ',
        )}, radial-gradient(ellipse at 75% 25%, rgba(${a}, 0.16), transparent 60%), radial-gradient(ellipse at 20% 85%, rgba(${a}, 0.12), transparent 55%)`,
  },
};
// Line and accent colours (free since 2.7: every deck wears any of them or a #rrggbb of its own):
// one colour for light faces (l) and one for dark faces (d).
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
  // 2.8.0
  'main-bronze': {
    name: () => t('Bronze band'),
    outer: 'linear-gradient(160deg, #D8C08A, #8C7034 45%, #4E3C14)',
    line: '#2E230A',
    ink: '#23201A',
  },
  'main-slate': { name: () => t('Slate band'), outer: '#3E4A56', line: '#C9D2DC', ink: '#F2F4F6' },
  'main-amethyst': {
    name: () => t('Amethyst band'),
    outer: 'linear-gradient(160deg, #A57AD6, #6B3FA0 50%, #3C1F63)',
    line: '#F0E2FF',
    ink: '#F8F2FF',
  },
  'main-ruby': {
    name: () => t('Ruby band'),
    outer: 'linear-gradient(160deg, #D24A60, #A0162D 40%, #640A1A 75%, #8E1226)',
    line: '#E8C46A',
    ink: '#FFF3F4',
  },
  'main-sunset': {
    name: () => t('Sunset band'),
    outer: 'linear-gradient(160deg, #C8582A, #A8325A 45%, #5C2C7E)',
    line: '#FFE3B0',
    ink: '#FFF8EE',
  },
  'main-starry': {
    name: () => t('Starry band'),
    outer: `${stars(0.9)}, linear-gradient(160deg, #26226E, #0C0A2A)`,
    line: '#E8C46A',
    ink: '#F2E9D4',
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
const tables = {
  face: faces,
  texture: textures,
  pattern: patterns,
  frame: frames,
  main: mains,
  line: lines,
  accent: accents,
};
// The parts a deck wears, in the order the card reading lists them: the five won in the reading,
// then the line and accent colours every deck picks freely.
export const deckKinds = ['face', 'texture', 'pattern', 'frame', 'main', 'line', 'accent'];
export const deckDefaults = {
  face: 'face-ivory',
  texture: 'texture-none',
  pattern: 'pattern-none',
  frame: 'frame-plain',
  main: 'main-gold',
  line: 'line-ink',
  accent: 'accent-gold',
};
// The free line and accent colours, for the card reading's pickers.
export const lineColours = Object.keys(lines);
export const accentColours = Object.keys(accents);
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
const hex = value => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '');
// '#rrggbb' as 'r, g, b' for rgba().
const rgb = value => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)).join(', ');
// Where a pattern turns around a point on a card (deck.css): the ring's middle, in px from the top
// left of the face, so a strip, which is the top of a card, shows the same pattern's top.
const cardHub = '50px 67px';
// Own entries only: an id like "constructor" from elsewhere is no colour.
const has = (kind, id) => Boolean(tables[kind]) && typeof id === 'string' && Object.hasOwn(tables[kind], id);
const kindOf = id => deckKinds.find(kind => has(kind, id)) || '';
const item = id => tables[kindOf(id)]?.[id] || null;
const pick = (kind, id) => (has(kind, id) ? tables[kind][id] : tables[kind][deckDefaults[kind]]);
// A line or accent as worn: a named colour's shade for the face (side 'l' or 'd'), or the deck's
// own #rrggbb.
const colourOf = (kind, value, side) => hex(value) || pick(kind, value)[side];

// The name of a catalogue item as players read it, or '' for an unknown id. "custom" (any line and
// accent colour, a legendary win before 2.7) still names old readings.
export function deckItemName(id) {
  if (id === 'custom') return t('Your own colours');
  return item(id)?.name() || '';
}
// A safe CSS background for a small swatch of an item, or null for an unknown id. Textures,
// patterns and frames show on ivory in the deck's line and accent (look: { line, accent }, ids or
// #rrggbb), else in ink and gold.
export function deckSwatch(id, look) {
  const kind = kindOf(id);
  const c = rgb(colourOf('line', look?.line, 'l')),
    a = rgb(colourOf('accent', look?.accent, 'l'));
  const over = drawn => (drawn === 'none' ? ivory : `${drawn}, ${ivory}`);
  if (kind === 'face') return faces[id].v[0];
  if (kind === 'texture') return over(textures[id].draw({ c, a, dark: false, s: 0.4 }));
  if (kind === 'pattern') return over(patterns[id].draw(c, a, 1.5, '29% 28%'));
  if (kind === 'frame') return over(frames[id].draw({ c, a, s: 0.62 }));
  if (kind === 'line' || kind === 'accent') return tables[kind][id].l;
  if (kind === 'main') {
    const m = mains[id];
    if (m.outer !== 'band') return m.outer;
    const l = m.line;
    return `linear-gradient(90deg, ${l} 0 2px, transparent 2px 4px, ${l} 4px 5px, transparent 5px calc(100% - 5px), ${l} calc(100% - 5px) calc(100% - 4px), transparent calc(100% - 4px) calc(100% - 2px), ${l} calc(100% - 2px)), ${ivory}`;
  }
  if (id === 'custom') return 'conic-gradient(#8A6A1F, #A0522D, #7A2632, #5B4A93, #2F5F8A, #1F5A41, #8A6A1F)';
  return null;
}
// What the card reading shows for an item: its kind, name and swatch; null for an unknown id.
export function catalogVisual(id, look) {
  const kind = kindOf(id);
  return kind
    ? { id, kind, name: deckItemName(id), swatch: deckSwatch(id, look), dark: Boolean(faces[id]?.dark) }
    : null;
}

// The CSS custom properties of a deck ({face, texture, pattern, frame, main, line, accent}, the
// line and accent an id or #rrggbb); unknown or missing ids fall back to the defaults. A
// double-line main sets no --deck-main-outer, so its card keeps its face (deck.css).
export function deckTheme(deck) {
  const face = pick('face', deck?.face),
    dark = Boolean(face.dark),
    side = dark ? 'd' : 'l',
    c = dark ? inks.dark : inks.light,
    main = pick('main', deck?.main),
    band = main.outer === 'band',
    frame = pick('frame', deck?.frame);
  const line = colourOf('line', deck?.line, side),
    accent = colourOf('accent', deck?.accent, side);
  const drawFrame = (ink, strip) => frame.draw({ c: rgb(ink), a: rgb(accent), strip });
  const vars = {
    '--deck-face': face.v[0],
    '--deck-face-stale': face.v[1],
    '--deck-face-off': face.v[2],
    '--deck-ink': c.ink,
    '--deck-muted': c.muted,
    '--deck-soft': c.soft,
    '--deck-hair': c.hair,
    '--deck-track': c.track,
    '--deck-texture': pick('texture', deck?.texture).draw({ c: rgb(line), a: rgb(accent), dark, s: 1 }),
    '--deck-pattern': pick('pattern', deck?.pattern).draw(rgb(line), rgb(accent), dark ? 0.9 : 1, cardHub),
    '--deck-frame': drawFrame(line, false),
    '--deck-frame-strip': drawFrame(line, true),
    '--deck-frame-main': drawFrame(main.line, false),
    '--deck-frame-main-strip': drawFrame(main.line, true),
    '--deck-frame-hair': frame.hair === false ? 'transparent' : c.hair,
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
