// Card reading (IX, /fortune, 2.0): The Wheel of Fortune. Five of the 78 tarot cards fall into
// five positions; what each means there gives the reading a score and the score a chance. An
// independent fate roll then decides whether a deck colour comes out of the shared pool, never
// one the account owns. The server draws, rolls and keeps the history (backend/odyle/fortune.go);
// this draws the table and plays a reading out: shuffle, deal, turn, meanings, chance, wheel.
import deck from './fortune/deck.json' with { type: 'json' };
import { t, tn, language, locale } from './i18n.js';
import { escape as esc, number, timestamp } from './model.js';
import { icon } from './icons.js';
import {
  deckItemName,
  deckSwatch,
  deckStyle,
  deckPreview,
  deckThumb,
  sameLook,
  deckDefaults,
  lineColours,
  accentColours,
} from './deckcolors.js';
// The preview deck's cards, for the page to draw again when a strip brings another to the front.
export { previewStack } from './deckcolors.js';

// The positions in the order they are laid, with the weights the server rules send.
export const positions = ['past', 'present', 'challenge', 'advice', 'future'];
const positionName = position =>
  ({
    past: t('Past'),
    present: t('Present'),
    challenge: t('Challenge'),
    advice: t('Advice'),
    future: t('Future'),
  })[position];
const positionAbout = position =>
  ({
    past: t('what led here'),
    present: t('the state and energy now'),
    challenge: t('obstacles and complications'),
    advice: t('what you can change'),
    future: t('the likely direction'),
  })[position];
export const defaultRules = {
  weights: { past: 0.1, present: 0.2, challenge: 0.15, advice: 0.25, future: 0.3 },
  multiplier: 2,
  loot: { common: 50, uncommon: 30, rare: 15, epic: 4, legendary: 1 },
};
export const tiers = ['legendary', 'epic', 'rare', 'uncommon', 'common'];
const tierName = tier =>
  ({
    common: t('Common colours'),
    uncommon: t('Uncommon colours'),
    rare: t('Rare colours'),
    epic: t('Epic colours'),
    legendary: t('Legendary colours'),
  })[tier] || tier;
const tierOne = (tier, kind) =>
  ({
    pattern: {
      common: t('Common pattern'),
      uncommon: t('Uncommon pattern'),
      rare: t('Rare pattern'),
      epic: t('Epic pattern'),
      legendary: t('Legendary pattern'),
    },
    frame: {
      common: t('Common frame'),
      uncommon: t('Uncommon frame'),
      rare: t('Rare frame'),
      epic: t('Epic frame'),
      legendary: t('Legendary frame'),
    },
    texture: {
      common: t('Common texture'),
      uncommon: t('Uncommon texture'),
      rare: t('Rare texture'),
      epic: t('Epic texture'),
      legendary: t('Legendary texture'),
    },
  })[kind]?.[tier] ||
  {
    common: t('Common colour'),
    uncommon: t('Uncommon colour'),
    rare: t('Rare colour'),
    epic: t('Epic colour'),
    legendary: t('Legendary colour'),
  }[tier] ||
  '';
const kindName = kind =>
  ({
    face: t('Card face'),
    texture: t('Card texture'),
    pattern: t('Card pattern'),
    frame: t('Card frame'),
    main: t('Main character frame'),
    line: t('Deck line'),
    accent: t('Deck accent'),
  })[kind] || kind;
// The parts the Wheel gives, in the collection's order; the line and accent are free (2.7).
const wonKinds = ['face', 'texture', 'pattern', 'frame', 'main'];

// The deck's texts in the language shown (the deck has Czech and English).
const lang = () => (language() === 'cs' ? 'cs' : 'en');
export const cardAt = index => deck[index] || null;
export const cardName = index => cardAt(index)?.name[lang()] || '';
const cardImage = index => `tarot/web/${cardAt(index)?.file}.webp`;

// The chance of a score as the server counts it (the reading's own chance comes with it): the
// spec's curve from 0 % at -2 through 5 % at 0 to 40 % at +2, times the multiplier, at most 100 %.
export function chanceOf(score, multiplier = defaultRules.multiplier) {
  const base = score <= 0 ? 2.5 * (score + 2) : 5 + 10 * score + 3.75 * score * score;
  return Math.min(100, multiplier * base);
}
export const scoreOf = (cards, weights = defaultRules.weights) =>
  cards.reduce((sum, index, i) => sum + (weights[positions[i]] || 0) * (cardAt(index)?.fortuneScore || 0), 0);
const percent = (value, digits = 1) =>
  (Number(value) || 0).toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = value =>
  (value > 0 ? '+' : value < 0 ? '−' : '') +
  Math.abs(value).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// The shared pool: every colour the account lacks, defaults and free line and accent colours
// aside. Each weighs its rarity's share split among that rarity's colours, so the shares of what
// is left count as the server rolls them, owned colours falling out (no duplicates).
export function pool(state) {
  const owned = new Set(state?.deck?.owned || []),
    loot = state?.rules?.loot || defaultRules.loot,
    eligible = (state?.catalog || []).filter(item => item.rarity !== 'default' && item.rarity !== 'free');
  const size = tier => eligible.filter(item => item.rarity === tier).length;
  const items = eligible
    .filter(item => !owned.has(item.id))
    .map(item => ({ ...item, weight: (loot[item.rarity] || 0) / (size(item.rarity) || 1) }))
    .filter(item => item.weight > 0);
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  return { items, total };
}
export function tierOdds(state, chance) {
  const { items, total } = pool(state);
  return tiers.map(tier => {
    const share = total ? items.filter(i => i.rarity === tier).reduce((s, i) => s + i.weight, 0) / total : 0;
    return { tier, share: share * 100, now: chance * share, left: items.filter(i => i.rarity === tier).length };
  });
}

// The back of a card: violet with a gold diamond, the same on every card of the deck.
const back = `<span class="tarot-back" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2 4 12l8 10 8-10Z"/><path d="M4 12h16M12 2v20"/></svg></span>`;
// A laid card: its back, its face (hidden until turned) and what it says in its place.
function slot(position, i, reading, rules, open) {
  const index = reading?.cards?.[i],
    card = index === undefined ? null : cardAt(index),
    weight = Math.round((rules.weights[position] || 0) * 100);
  const face = card
    ? `<span class="tarot-face"><img src="${esc(cardImage(index))}" alt="${esc(card.name[lang()])}" width="417" height="640" decoding="async"></span>`
    : '';
  const caption = card
    ? `<span class="slot-caption"><strong>${esc(card.name[lang()])}</strong><em>${esc(card.positions[position][lang()])}</em></span>`
    : `<span class="slot-caption"><em>${esc(positionAbout(position))}</em></span>`;
  return `<li class="fortune-slot${card ? ' has-card' : ''}${card && open ? ' is-dealt is-open' : ''}" data-slot="${i}"><span class="slot-label">${esc(positionName(position))} · ${weight} %</span><span class="tarot-card">${card ? back + face : '<span class="tarot-empty" aria-hidden="true"></span>'}</span>${caption}</li>`;
}
// The gauge: the chance as an arc over the curve's whole range.
const gaugeLength = Math.PI * 80;
function gauge(chance, rules, shown) {
  const top = Math.min(100, chanceOf(2, rules.multiplier)),
    part = shown ? Math.min(1, chance / top) : 0;
  return `<div class="fortune-gauge" data-top="${top}"><svg viewBox="0 0 220 124" aria-hidden="true"><path d="M30 112 A80 80 0 0 1 190 112" class="gauge-track"/><path d="M30 112 A80 80 0 0 1 190 112" class="gauge-fill" stroke-dasharray="${(part * gaugeLength).toFixed(1)} ${gaugeLength.toFixed(1)}"/></svg><strong class="gauge-value" data-chance="${shown ? chance : 0}">${shown ? percent(chance) : '—'} %</strong><span class="gauge-min">0 %</span><span class="gauge-max">${percent(top, 0)} %</span></div>`;
}
// The wheel of fate: a gold sector as wide as the chance, starting under the pointer. The roll
// is a point on the wheel; turning the wheel so the point stops under the pointer shows it.
function sector(chance) {
  if (chance <= 0) return '';
  if (chance >= 100) return '<circle cx="110" cy="110" r="100" class="wheel-win"/>';
  const angle = (chance / 100) * 2 * Math.PI,
    x = (110 + 100 * Math.sin(angle)).toFixed(2),
    y = (110 - 100 * Math.cos(angle)).toFixed(2);
  return `<path d="M110 110 L110 10 A100 100 0 ${chance > 50 ? 1 : 0} 1 ${x} ${y} Z" class="wheel-win"/>`;
}
const ticks = Array.from({ length: 20 }, (_, i) => {
  const a = (i / 20) * 2 * Math.PI,
    inner = i % 5 ? 92 : 86;
  return `<line x1="${(110 + inner * Math.sin(a)).toFixed(1)}" y1="${(110 - inner * Math.cos(a)).toFixed(1)}" x2="${(110 + 100 * Math.sin(a)).toFixed(1)}" y2="${(110 - 100 * Math.cos(a)).toFixed(1)}"/>`;
}).join('');
export const wheelTurn = roll => 1800 - (Number(roll) || 0) * 3.6;
function wheel(reading, open) {
  const turn = reading && open ? wheelTurn(reading.roll) : 0;
  return `<div class="fortune-wheel"><span class="wheel-pointer" aria-hidden="true"></span><div class="wheel-disc" style="--turn:${turn}deg" aria-hidden="true"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="100" class="wheel-bg"/><g class="wheel-sector">${reading ? sector(reading.chance) : ''}</g><g class="wheel-ticks">${ticks}</g><circle cx="110" cy="110" r="100" class="wheel-rim"/><circle cx="110" cy="110" r="62" class="wheel-ring"/><circle cx="110" cy="110" r="20" class="wheel-hub"/><path d="M110 96 101 110l9 14 9-14Z" class="wheel-gem"/></svg></div></div>`;
}
// What a won colour looks like: a small card in it, its kind, name and rarity.
function prizeCard(id, state) {
  const item = state?.catalog?.find(c => c.id === id);
  if (!item) return '';
  const worn = isWorn(state, item);
  const action = worn
    ? `<span class="prize-worn">${icon('tick')} ${t('Worn')}</span>`
    : `<button class="button primary" data-fortune-wear="${esc(item.id)}" data-kind="${esc(item.kind)}">${t('Wear')}</button>`;
  return `<div class="prize-card rarity-${esc(item.rarity)}"><span class="prize-swatch" style="background:${deckSwatch(item.id, state.deck?.worn) || 'transparent'}"></span><span class="prize-text"><small>${esc(kindName(item.kind))}</small><strong>${esc(deckItemName(item.id))}</strong><em>${esc(tierOne(item.rarity, item.kind))}</em>${action}</span></div>`;
}
const isWorn = (state, item) => state?.deck?.worn?.[item.kind] === item.id;
function outcome(reading, state, open) {
  if (!reading)
    return `<p class="fate-note">${t('The gold sector is your chance. The wheel turns by itself once the cards have spoken.')}</p>`;
  const where = `<small>${esc(t('The wheel stopped at {roll}; the sector ends at {chance}.', { roll: percent(reading.roll, 2), chance: percent(reading.chance, 2) }))}</small>`;
  const body = reading.prize
    ? `<div class="fate-result is-won"><strong>${t('Fortune smiles on you')}</strong>${prizeCard(reading.prize, state)}${where}</div>`
    : `<div class="fate-result is-lost"><strong>${t('No fortune')}</strong><em>${t('Fate keeps quiet this time.')}</em>${where}</div>`;
  return `<div class="fate-outcome"${open ? '' : ' hidden'}>${body}</div>`;
}
// The meaning of the reading: each card in its place, what it adds and the sum.
function meanings(reading, rules, open) {
  if (!reading) return '';
  const rows = positions
    .map((position, i) => {
      const index = reading.cards[i],
        card = cardAt(index),
        part = (rules.weights[position] || 0) * (card?.fortuneScore || 0);
      return `<li class="meaning-row" style="--i:${i}"><span class="meaning-place">${esc(positionName(position))}</span><span class="meaning-card"><strong>${esc(card?.name[lang()] || '')}</strong><small>${esc(card?.keywords[lang()] || '')}</small></span><span class="meaning-text">${esc(card?.positions[position][lang()] || '')}</span><span class="meaning-score ${part > 0 ? 'is-good' : part < 0 ? 'is-bad' : ''}" title="${esc(t('Card {score} × weight {weight}', { score: signed(card?.fortuneScore || 0), weight: percent((rules.weights[position] || 0) * 100, 0) + ' %' }))}">${signed(part)}</span></li>`;
    })
    .join('');
  return `<section class="fortune-meanings${open ? ' is-shown' : ''}" aria-label="${esc(t('Meaning of the reading'))}"><div class="section-heading"><h2>${t('Meaning of the reading')}</h2><span class="meaning-sum">${esc(t('Score {score} · chance {chance} %', { score: signed(reading.score), chance: percent(reading.chance) }))}</span></div><ol class="meaning-list">${rows}</ol></section>`;
}
// How the readings went: counts, chances, the colours won most, and the last readings.
function statistics(state) {
  const s = state?.stats;
  if (!s?.total) return '';
  const prizes = (s.prizes || [])
    .slice(0, 3)
    .map(p => `${esc(deckItemName(p.id))} × ${number(p.n)}`)
    .join(' · ');
  const tile = (label, value, sub = '') =>
    `<div class="metric"><span class="metric-label">${label}</span><strong>${value}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
  return `<section class="metric-panel fortune-stats"><div class="party-metrics">${tile(t('Readings'), number(s.total), esc(tn(s.wins, '{n} won a colour', '{n} won a colour')))}${tile(t('Average chance'), percent(s.average) + ' %', esc(t('highest {high} % · lowest {low} %', { high: percent(s.highest), low: percent(s.lowest) })))}${tile(t('Won most'), prizes || '—')}</div></section>`;
}
function history(state) {
  const list = state?.history || [];
  if (!list.length) return '';
  const when = at =>
    new Date(timestamp(at)).toLocaleString(locale(), {
      day: 'numeric',
      month: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  const rows = list
    .map(
      r =>
        `<tr><td>${esc(when(r.at))}</td><td class="history-cards">${r.cards.map(i => esc(cardName(i))).join(' · ')}</td><td class="num">${signed(r.score)}</td><td class="num">${percent(r.chance)} %</td><td class="num">${percent(r.roll, 2)}</td><td>${r.prize ? `<span class="history-prize"><i style="background:${deckSwatch(r.prize, state.deck?.worn) || 'transparent'}"></i>${esc(deckItemName(r.prize))}</span>` : `<span class="muted">${t('nothing')}</span>`}</td></tr>`,
    )
    .join('');
  return `<section class="party-section fortune-history"><div class="section-heading"><h2>${t('Your readings')} <span>${number(list.length)}</span></h2></div><div class="info-panel table-scroll"><table><thead><tr><th>${t('When')}</th><th>${t('Cards')}</th><th class="num">${t('Score')}</th><th class="num">${t('Chance')}</th><th class="num">${t('Roll')}</th><th>${t('Won')}</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
// The free line and accent colours (2.7): a chip for each named one, worn with a click, and a
// colour field for one of the player's own (#rrggbb).
function colourPicker(kind, ids, value) {
  const worn = value || deckDefaults[kind];
  const own = /^#[0-9a-f]{6}$/i.test(worn || '') ? worn.toLowerCase() : '';
  // The colour field opens on the colour worn now, the player's own or a named one.
  const start = own || (/^#[0-9a-f]{6}$/i.test(deckSwatch(worn) || '') ? deckSwatch(worn).toLowerCase() : '#8a6a1f');
  const chips = ids
    .map(id => {
      const on = worn === id;
      return `<li><button type="button" class="colour-chip${on ? ' is-worn' : ''}" style="background:${deckSwatch(id)}" data-fortune-wear="${esc(id)}" data-kind="${kind}" aria-pressed="${on}" title="${esc(deckItemName(id))}"><span class="sr-only">${esc(deckItemName(id))}</span></button></li>`;
    })
    .join('');
  const field = `<li><label class="colour-own${own ? ' is-worn' : ''}" title="${esc(t('Your own colour'))}"><input type="color" data-fortune-colour="${kind}" value="${esc(start)}"><span>${t('Own')}</span></label></li>`;
  return `<div class="colour-picker"><h4>${esc(kindName(kind))}</h4><ul class="colour-list">${chips}${field}</ul></div>`;
}
// The presets (3.17): the looks the player saved, each as a small card worn with a click, then the
// place for the next one, which waits while the deck wears a saved look or no more fit.
function presets(state, name) {
  const list = state?.presets || [],
    limit = state?.presetLimit || 12,
    worn = state?.deck?.worn,
    saved = list.some(p => sameLook(p.worn, worn));
  const cells = list
    .map(p => {
      const on = sameLook(p.worn, worn);
      const wear = on
        ? `<span class="swatch-note is-worn">${t('Worn')}</span>`
        : `<button type="button" class="text-button preset-wear" data-preset-wear="${esc(p.id)}" aria-label="${esc(t('Wear {name}', { name: p.name }))}">${t('Wear')}</button>`;
      return `<li class="preset${on ? ' is-worn' : ''}">${deckThumb(p.worn, name)}<span class="preset-name" title="${esc(p.name)}">${esc(p.name)}</span><span class="preset-tools">${wear}<button type="button" class="text-button" data-preset-edit="${esc(p.id)}" aria-haspopup="dialog" aria-label="${esc(t('Edit {name}', { name: p.name }))}">${t('Edit')}</button></span></li>`;
    })
    .join('');
  const why =
    list.length >= limit
      ? tn(
          limit,
          'You have {n} preset, the most there can be. Delete one to save another.',
          'You have {n} presets, the most there can be. Delete one to save another.',
        )
      : saved
        ? t('Your deck wears a saved look. Change it to save another.')
        : '';
  const add = `<li class="preset is-new"><button type="button" class="preset-add" data-action="preset-new" aria-haspopup="dialog"${why ? ' disabled aria-describedby="preset-why"' : ''}><span aria-hidden="true">+</span>${t('Save this look')}</button></li>`;
  return `<div class="swatch-group preset-group"><h3>${t('Presets')}${list.length ? ` <span class="preset-count">${number(list.length)} / ${number(limit)}</span>` : ''}</h3><p class="colour-note" id="preset-why">${esc(why || t('Save what your deck wears now and switch between your looks with one click.'))}</p><ul class="preset-list">${cells}${add}</ul></div>`;
}
// The dialog of a new preset (no preset) or of one: its name and, while the deck wears something
// else, whether it takes that look over.
export function presetForm(state, preset = null, name = '') {
  const worn = state?.deck?.worn,
    differs = preset && !sameLook(preset.worn, worn),
    value = preset?.name || nextPresetName(state?.presets || []);
  const now = differs
    ? `<label class="check-row"><input type="checkbox" name="update"> <span>${t('Change it to what your deck wears now')}</span></label>`
    : '';
  const looks = differs
    ? `<figure>${deckThumb(preset.worn, name)}<figcaption>${t('Saved')}</figcaption></figure><figure>${deckThumb(worn, name)}<figcaption>${t('Your deck now')}</figcaption></figure>`
    : `<figure>${deckThumb(preset?.worn || worn, name)}</figure>`;
  return `<form id="preset-form" class="preset-form"${preset ? ` data-preset="${esc(preset.id)}"` : ''}><div class="preset-looks">${looks}</div><label>${t('Name')}<input name="name" maxlength="30" autocomplete="off" required value="${esc(value)}"></label>${now}<div class="preset-actions"><button class="button primary" type="submit">${t('Save')}</button>${preset ? `<button class="button secondary" type="button" data-preset-delete="${esc(preset.id)}">${icon('trash')} ${t('Delete')}</button>` : `<button class="button secondary" type="button" data-action="close-dialog">${t('Cancel')}</button>`}</div></form>`;
}
// The first "Preset N" no preset is called yet, from how many there are.
function nextPresetName(list) {
  const taken = new Set(list.map(p => p.name));
  let n = list.length + 1;
  while (taken.has(t('Preset {n}', { n }))) n++;
  return t('Preset {n}', { n });
}
// The collection: the presets, the free line and accent colours, then every part the Wheel gives,
// the ones owned to wear, the rest to win; the deck as rooms show it beside. Defaults are always
// owned.
function collection(state, name, front) {
  const catalog = (state?.catalog || []).filter(item => wonKinds.includes(item.kind)),
    owned = new Set(state?.deck?.owned || []),
    worn = state?.deck?.worn || {};
  const free = `<div class="swatch-group colour-group"><h3>${t('Line and accent')}</h3><p class="colour-note">${t('Free for every deck: pick any colour, as often as you like.')}</p>${colourPicker('line', lineColours, worn.line)}${colourPicker('accent', accentColours, worn.accent)}</div>`;
  const groups = wonKinds
    .map(kind => {
      const items = catalog.filter(item => item.kind === kind);
      if (!items.length) return '';
      const cells = items
        .map(item => {
          const have = owned.has(item.id) || item.rarity === 'default',
            on = isWorn(state, item),
            label = deckItemName(item.id);
          const control = !have
            ? `<small class="swatch-note">${esc(tierOne(item.rarity, item.kind))}</small>`
            : on
              ? `<small class="swatch-note is-worn">${t('Worn')}</small>`
              : `<button class="text-button" data-fortune-wear="${esc(item.id)}" data-kind="${esc(item.kind)}">${t('Wear')}</button>`;
          return `<li class="swatch-item rarity-${esc(item.rarity)}${have ? '' : ' is-locked'}${on ? ' is-worn' : ''}"><span class="swatch" style="background:${deckSwatch(item.id, worn) || 'transparent'}">${have ? '' : '?'}</span><span class="swatch-name">${esc(label)}</span>${control}</li>`;
        })
        .join('');
      return `<div class="swatch-group"><h3>${esc(kindName(kind))}</h3><ul class="swatch-list">${cells}</ul></div>`;
    })
    .join('');
  const have = catalog.filter(item => owned.has(item.id) || item.rarity === 'default').length;
  const preview = deckPreview(worn, { name, front });
  return `<section class="party-section fortune-collection" id="fortune-collection"><div class="section-heading"><h2>${t('Deck colours')} <span>${number(have)} / ${number(catalog.length)}</span></h2></div><div class="collection-layout"><div class="info-panel">${presets(state, name)}${free}${groups}</div><figure class="deck-preview" style="${deckStyle(worn)}">${preview}<figcaption>${t('Your deck as rooms show it')}</figcaption></figure></div></section>`;
}

// The page. state: the answer of POST /api/odyle/fortune (or null while it loads); reading: the
// reading on the table (the last one, or the one being played: then open is false until it is);
// before: the state the reading was rolled in. Its pool gives the odds the reading had, and until
// the reading is open the collection, statistics and history stay as they were, so nothing on the
// page tells the result before the wheel stops.
export function fortuneView({
  state,
  reading = null,
  before = null,
  open = true,
  busy = false,
  quick = false,
  signedIn = true,
  failed = false,
  name = '',
  front = '',
}) {
  const rules = { ...defaultRules, ...(state?.rules || {}) },
    left = state?.readings || 0,
    shown = !open && before ? before : state,
    owned = (shown?.deck?.owned || []).filter(id => wonKinds.includes(String(id).split('-')[0])).length;
  const tiles = state
    ? `<div class="heading-actions fortune-tiles"><span class="fortune-tile is-ivory"><strong>${number(left)}</strong><small>${esc(tn(left, 'reading', 'readings'))}</small></span><button class="fortune-tile" data-action="fortune-collection"><strong>${number(owned)}</strong><small>${t('collection')}</small></button></div>`
    : '';
  const heading = `<section class="heading"><div><h1>${t('The Wheel of Fortune')}</h1><p>${t('Five cards. One prophecy. An uncertain fate.')}</p></div>${tiles}</section>`;
  if (!signedIn)
    return `<main class="dashboard fortune-page">${heading}<section class="party-section"><div class="setup-card"><h2>${t('A reading for every day you play')}</h2><p>${t('Each day, the first character the Windows reader reads brings one card reading, and achievements bring more. Five cards give a chance, and the wheel of fate decides whether a new colour for your deck comes out. You never win a colour twice.')}</p><div class="timers-actions"><button class="button discord-button" data-action="discord">${t('Continue with Discord')} ${icon('arrow')}</button><button class="button secondary" data-action="demo">${t('Explore the demo workspace')}</button></div></div></section></main>`;
  if (!state)
    return `<main class="dashboard fortune-page">${heading}<p class="intro">${failed ? t('The card reading could not be loaded. Try again in a moment.') : t('Loading…')}</p></main>`;
  const { items } = pool(state),
    full = !items.length,
    chance = reading ? reading.chance : 0;
  const button = busy
    ? `<p class="fortune-busy" role="status">${t('The cards are speaking…')}</p>`
    : full
      ? `<p class="fortune-note">${t('There is no deck colour left for you to win. Your readings wait for new ones.')}</p>`
      : left > 0
        ? `<button class="button fortune-go" data-action="fortune-read">${reading ? t('New reading') : t('Lay out the cards')}</button>`
        : `<p class="fortune-note">${t('Another reading comes tomorrow with the first character the reader reads.')}</p>`;
  const odds = tierOdds(reading && before ? before : state, chance)
    .map(
      o =>
        `<tr class="rarity-${o.tier}"><th scope="row">${esc(tierName(o.tier))}</th><td>${percent(o.share)} %</td><td${reading ? ` data-now="${percent(o.now, 2)} %"` : ''}>${reading && open ? percent(o.now, 2) + ' %' : '—'}</td><td>${number(o.left)}</td></tr>`,
    )
    .join('');
  return (
    `<main class="dashboard fortune-page${quick ? ' is-quick' : ''}">${heading}<div class="fortune-bar"><p>${esc(tn(rules.perCharacter ?? state.perCharacter ?? 1, 'The first character the reader reads each day brings {n} reading, and achievements bring more. Unused readings stay.', 'The first character the reader reads each day brings {n} readings, and achievements bring more. Unused readings stay.'))}</p><button class="chip-toggle" data-action="fortune-quick" aria-pressed="${quick}">${t('Quick reading')}</button></div>` +
    `<section class="fortune-table" aria-label="${esc(t('The table'))}"><div class="fortune-felt"><div class="fortune-pile"><span class="pile-stack" aria-hidden="true"><span class="tarot-back pile-under"></span><span class="tarot-back pile-mid"></span>${back.replace('tarot-back', 'tarot-back pile-top')}</span>${button}</div><ol class="fortune-spread">${positions.map((p, i) => slot(p, i, reading, rules, open)).join('')}</ol></div></section>` +
    `<div class="fortune-fate"><section class="fate-panel" aria-label="${esc(t('Your fate'))}"><span class="fate-title">${t('Your fate')}</span>${gauge(chance, rules, reading && open)}<span class="fate-caption">${t('Chance of any colour')}</span><table class="fate-odds"><thead><tr><th>${t('Rarity')}</th><th>${t('Share of wins')}</th><th>${t('Chance now')}</th><th>${t('Colours left')}</th></tr></thead><tbody>${odds}</tbody></table></section><section class="fate-panel" aria-label="${esc(t('Wheel of fate'))}" aria-live="polite"><span class="fate-title">${t('Wheel of fate')}</span>${wheel(reading, open)}${outcome(reading, state, open)}</section></div>` +
    `${meanings(reading, rules, open)}${statistics(shown)}${collection(shown, name, front)}${history(shown)}</main>`
  );
}

// Plays a reading out on the drawn page (fortuneView with open false): the shuffle, the deal, the
// cards turning one by one, their meanings, the chance counting up and the wheel stopping on the
// roll. Quick readings and reduced motion take the short way. Resolves when all is shown.
export async function playReading(root, reading, { quick = false } = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    pace = still ? 0 : quick ? 0.35 : 1,
    wait = ms => (pace ? new Promise(done => setTimeout(done, ms * pace)) : Promise.resolve());
  const slots = [...root.querySelectorAll('.fortune-slot')];
  // The faces load while the deck is shuffled, so a card never turns to an empty frame.
  const faces = [...root.querySelectorAll('.tarot-face img')].map(img =>
    img.decode ? img.decode().catch(() => null) : null,
  );
  root.classList.add('is-playing', 'is-shuffling');
  await Promise.race([Promise.all(faces), wait(2500)]);
  await wait(700);
  root.classList.remove('is-shuffling');
  for (const el of slots) {
    el.classList.add('is-dealt');
    await wait(140);
  }
  await wait(350);
  for (const el of slots) {
    el.classList.add('is-open');
    await wait(480);
  }
  root.querySelector('.fortune-meanings')?.classList.add('is-shown');
  await wait(400);
  await countUp(root.querySelector('.gauge-value'), root.querySelector('.gauge-fill'), reading.chance, 1100 * pace);
  root.querySelectorAll('.fate-odds td[data-now]').forEach(cell => {
    cell.textContent = cell.dataset.now;
  });
  await wait(300);
  const disc = root.querySelector('.wheel-disc');
  if (disc) {
    disc.classList.add('is-spinning');
    disc.style.setProperty('--turn', wheelTurn(reading.roll) + 'deg');
  }
  await wait(3400);
  disc?.classList.remove('is-spinning');
  root.querySelector('.fortune-wheel')?.classList.add(reading.prize ? 'is-won' : 'is-lost');
  const out = root.querySelector('.fate-outcome');
  if (out) out.hidden = false;
}
// The chance counts up on the gauge, its arc growing with it.
function countUp(label, arc, chance, ms) {
  if (!label) return Promise.resolve();
  const top = Number(arc?.closest('.fortune-gauge')?.dataset.top) || 80,
    show = value => {
      label.textContent = percent(value) + ' %';
      if (arc)
        arc.setAttribute(
          'stroke-dasharray',
          `${(Math.min(1, value / top) * gaugeLength || 0).toFixed(1)} ${gaugeLength.toFixed(1)}`,
        );
    };
  if (!ms) return Promise.resolve(show(chance));
  return new Promise(done => {
    const start = performance.now();
    const step = now => {
      const f = Math.min(1, (now - start) / ms),
        eased = 1 - Math.pow(1 - f, 3);
      show(chance * eased);
      if (f < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
}
