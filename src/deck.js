// A player's characters as a deck of short tarot cards (2.0): one card in front with the Odyle
// ring, the cubes and one status line, the player's other characters as strips (card tops) above
// it. The markup only; the room (app/cards.js deck, app/room.js) adds the portraits, actions and
// the deck colours (deckcolors.js), and deck.css draws it. Everything said comes from the same
// rules as the character rows: readiness.js, clock.js and partyview.js statusReason.
import { t, tn, locale } from './i18n.js';
import { escape as esc, age, classOf, regionLabel } from './model.js';
import { icon } from './icons.js';
import { clockOf, clockLine, capLevel, capsOf, capMismatch, defaultClock } from './clock.js';
import { character as readinessOf } from './readiness.js';
import { statusReason } from './partyview.js';
import { placeButton } from './placeline.js';
import { pvpButton } from './pvpline.js';
import { keysLine } from './keysline.js';

const numerals = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];
// A card's place in its deck, as a tarot card numbers itself.
export function roman(n) {
  let out = '';
  for (const [value, letters] of numerals)
    while (n >= value) {
      out += letters;
      n -= value;
    }
  return out;
}
// Which card of a player's characters lies in front: the one the viewer picked, else the first
// live one, else the first stale one, else the main character (byPlayer puts it first).
export function frontIndex(group, now, picked = '') {
  const at = id => group.findIndex(c => id && c.id === id);
  if (at(picked) >= 0) return at(picked);
  const live = group.findIndex(c => readinessOf(c, now, 1).state === 'live');
  if (live >= 0) return live;
  const stale = group.findIndex(c => readinessOf(c, now, 1).state === 'stale');
  if (stale >= 0) return stale;
  return Math.max(
    0,
    group.findIndex(c => c.main),
  );
}
// A placeholder in a translated text replaced by markup: the rest of the text is escaped.
const html = (text, markup) => esc(text).replace('\u0001', markup);
const ageSpan = (at, now) => `<span data-age="${esc(at)}">${esc(age(at, now))}</span>`;
const hhmm = at => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
// The cap flag of card() (cards.js): its word and what it means.
function capFlag(level, clock) {
  if (level === 'soon')
    return [t('Nearly full'), t('Its natural pool is full within two days: spend Odyle before regeneration is lost.')];
  if (!level) return null;
  return [
    !clock.full
      ? t('Full within the hour')
      : clock.settled
        ? t('Full')
        : t('Full at {cap}?', { cap: clock.cap.toLocaleString(locale()) }),
    t('Its natural pool is full, or will be within the hour: each tick after that is lost.'),
  ];
}
// The card's one status line: its tone (ok, warn, old, off, full), the line as HTML and what a
// pointer's tooltip adds. Not live: why (statusReason). Live: full, nearly full, ready, a cube at
// the next tick, or low.
export function deckStatus(c, now, cost, rules = defaultClock) {
  const { state, known, ready } = readinessOf(c, now, cost),
    clock = known && clockOf(c, now, rules),
    level = capLevel(clock, now),
    flag = capFlag(level, clock),
    why = statusReason(c, now);
  if (state === 'offline')
    return {
      tone: 'off',
      html: c.lastSeenAt
        ? html(t('Last in game {age}', { age: '\u0001' }), ageSpan(c.lastSeenAt, now))
        : esc(t('Never read in game')),
      title: flag ? `${why} · ${flag[0]}` : why,
    };
  if (!known)
    return {
      tone: 'off',
      html: esc(c.odyleLocked ? t('No Odyle yet · it unlocks at level 22') : why),
      title: why,
    };
  if (state === 'stale')
    return {
      tone: 'old',
      html:
        c.source === 'manual'
          ? esc(why)
          : c.valid === false
            ? esc(t('Reading ended'))
            : html(t('Stale reading · {age}', { age: '\u0001' }), ageSpan(c.lastSeenAt, now)),
      title: why,
    };
  if (level === 'full') return { tone: 'full', html: esc(flag[0]), title: flag[1] };
  if (level === 'soon') return { tone: 'warn', html: esc(flag[0]), title: flag[1] };
  if (ready) return { tone: 'ok', html: esc(t('Ready')), title: '' };
  if (clock && clock.next && !clock.full && c.value + clock.tick >= cost)
    return { tone: 'warn', html: esc(t('A cube at {time}', { time: hhmm(clock.next) })), title: '' };
  return { tone: 'warn', html: esc(t('Low energy')), title: '' };
}

const ringLength = 2 * Math.PI * 34;
const classKey = c => (/^[a-z]+$/i.test(c.className || '') ? ` cls-${c.className.toLowerCase()}` : '');
const initials = c => esc((c.characterName || c.displayName || '?').slice(0, 2).toUpperCase());
const photo = url => (url ? `<img src="${esc(url)}" alt="" loading="lazy" draggable="false">` : '');
const stateOf = (c, now, cost) => readinessOf(c, now, cost).state;

// The front card. o: { position (1-based), now, cost, rules, counted (ids that count for their
// player), stamp ('party' | 'force' | ''), maps, photo (the portrait's URL), self (the viewer's
// own character, for the cap hint), mains (whether the player marked a main character, so the
// others are alts), demo, actions (the buttons of its top row as HTML) }.
export function deckCard(c, o) {
  const { now, cost, rules = defaultClock, actions = '' } = o;
  const { state, known, cubes, ready } = readinessOf(c, now, cost),
    fresh = state === 'live',
    clock = known && clockOf(c, now, rules),
    level = capLevel(clock, now),
    name = c.characterName || c.displayName || '',
    status = deckStatus(c, now, cost, rules);
  // The ring fills by the value against the natural cap, as the game's own Odyle gauge does.
  const cap = clock?.cap || capsOf(c, rules || defaultClock)[0] || 1,
    filled = known ? Math.min(1, Math.max(0, c.value) / cap) * ringLength : 0,
    ring = !known ? 'off' : state === 'live' ? (ready ? 'ok' : 'warn') : state === 'stale' ? 'old' : 'off';
  // Four digits and more take a smaller size, to fit beside the ring (deck.css).
  const digits = known ? String(Math.trunc(Math.abs(c.value))).length : 0,
    wide = digits >= 5 ? ' is-wider' : digits === 4 ? ' is-wide' : '';
  const pips = known
    ? cubes
      ? `<span class="deck-pips" role="img" aria-label="${esc(tn(cubes, '{n} cube', '{n} cubes'))}">${'<i></i>'.repeat(Math.min(cubes, 8))}${cubes > 8 ? `<b>+${cubes - 8}</b>` : ''}</span>`
      : `<span class="deck-pips is-empty">${esc(t('no cube'))}</span>`
    : '';
  const split =
    known && c.parts
      ? t('natural {base} · items {bonus}', {
          base: c.parts.base.toLocaleString(locale()),
          bonus: c.parts.bonus.toLocaleString(locale()),
        })
      : '';
  // Under the status: the Odyle clock, counting down in place (cards.js onAges), else when the value changed.
  const source = o.demo
    ? t('Sample')
    : c.source === 'packet'
      ? ''
      : c.source === 'manual'
        ? t('Legacy manual')
        : t('Waiting for game');
  const changed = known && html(`${source ? `${source} · ` : ''}${t('changed')} \u0001`, ageSpan(c.lastReadingAt, now));
  const clockText = clock ? clockLine(clock, now, fresh) : '';
  const under = clock
    ? `<span class="deck-clock energy-clock" data-clock="${esc(c.id)}"${fresh ? ' data-fresh' : ''} title="${esc(clockText)}">${esc(clockText)}</span>`
    : changed
      ? `<span class="deck-clock">${changed}</span>`
      : '';
  const counts = o.counted?.has(c.id)
    ? `<span class="counts-for deck-mark" title="${esc(t('Counts for {name}', { name: c.displayName }))}">${icon('diamond')}<span class="sr-only">${t('counts')}</span></span>`
    : '';
  const mismatch =
    o.self && capMismatch(c)
      ? `<span class="deck-mark cap-mismatch" title="${esc(t('Its natural pool held {max}, more than {cap}: has the membership started? Odyle for Windows reads it at the next character login.', { max: c.naturalMax.toLocaleString(locale()), cap: c.answeredCap.toLocaleString(locale()) }))}">${icon('alert')}<span class="sr-only">${esc(t('Its natural pool held {max}, more than {cap}: has the membership started? Odyle for Windows reads it at the next character login.', { max: c.naturalMax.toLocaleString(locale()), cap: c.answeredCap.toLocaleString(locale()) }))}</span></span>`
      : '';
  const stamp =
    fresh && c.gameGroup && o.stamp
      ? `<span class="deck-stamp is-${o.stamp}">${esc(o.stamp === 'force' ? t('Force') : t('Party'))}</span>`
      : '';
  // The card has room for three lines: a place and PvP share one, beside the two of the entries.
  const both = Boolean(c.location?.map && c.pvp),
    place = placeButton(c, o.maps || [], now, { short: both }),
    pvp = pvpButton(c, { short: both });
  const lines = o.demo ? '' : (both ? `<div class="deck-facts">${place}${pvp}</div>` : place + pvp) + keysLine(c, now);
  const where = [c.server, regionLabel(c.region)].filter(Boolean).join(' ');
  const kind = [classOf(c), c.main ? t('main') : o.mains ? t('alt') : ''].filter(Boolean).join(' · ');
  const label = [name, classOf(c), c.main ? t('Main character') : ''].filter(Boolean).join(' · ');
  return (
    `<article class="member-card deck-card state-${state}${ready ? ' is-ready' : ''}${state === 'offline' ? ' is-offline' : ''}${c.main ? ' is-main' : ''}${level ? ` cap-${level}` : ''}" aria-label="${esc(label)}" tabindex="-1" data-deck-card="${esc(c.id)}"><div class="deck-face"><div class="deck-inner">` +
    `<div class="deck-top"><span class="deck-roman">${roman(o.position)}</span>${stamp}<span class="deck-gap"></span>${counts}${mismatch}${actions}</div>` +
    `<div class="deck-hero${wide}"><span class="deck-ring ring-${ring}"><svg viewBox="0 0 76 76" aria-hidden="true"><circle class="deck-track" cx="38" cy="38" r="34"/><circle class="deck-arc" cx="38" cy="38" r="34" stroke-dasharray="${filled.toFixed(1)} ${ringLength.toFixed(1)}" transform="rotate(-90 38 38)"/></svg><span class="deck-photo${classKey(c)}" aria-hidden="true">${initials(c)}${photo(o.photo)}</span></span>` +
    `<span class="deck-figures"><strong class="deck-value"${split ? ` title="${esc(split)}"` : ''}>${known ? c.value.toLocaleString(locale()) : '—'}${split ? `<span class="sr-only"> (${esc(split)})</span>` : ''}</strong><span class="deck-word">${t('Odyle')}</span>${pips}</span></div>` +
    `<p class="deck-status tone-${status.tone}"${status.title ? ` title="${esc(status.title)}"` : ''}><span class="deck-says">${status.html}</span>${under}</p>` +
    `<div class="deck-lines">${lines}</div>` +
    `<div class="deck-foot"><div class="deck-name"><span class="name-text">${esc(name)}</span>${c.main ? `<span class="deck-star" title="${esc(t('Main character of {name}', { name: c.displayName || name }))}">★</span>` : ''}</div><div class="deck-class member-meta" title="${esc([kind, where].filter(Boolean).join(' · '))}">${esc(kind)}</div></div>` +
    `</div></div></article>`
  );
}

// A strip: the top edge of another card of the deck, which brings that character to the front.
// o: { position, now, cost, user (the deck's player), photo, pick (the data key of its click,
// deck-pick by default: rooms, app/room.js) }. Its initials and numeral are drawn
// by CSS (::before), so the text it shows is the name and the value, the start of its label
// (WCAG 2.5.3 label in name); the space between them only separates the words.
export function deckStrip(c, o) {
  const { known } = readinessOf(c, o.now, o.cost),
    name = c.characterName || c.displayName || '',
    value = known ? c.value.toLocaleString(locale()) : '—';
  return `<button type="button" class="deck-strip state-${stateOf(c, o.now, o.cost)}${c.main ? ' is-main' : ''}" data-${o.pick || 'deck-pick'}="${esc(c.id)}" data-deck-user="${esc(o.user)}" aria-label="${esc(t('Show {name} · {value} Odyle', { name, value }))}"><span class="deck-strip-photo${classKey(c)}" data-initials="${initials(c)}" aria-hidden="true">${photo(o.photo)}</span><span class="deck-strip-roman" data-roman="${roman(o.position)}" aria-hidden="true"></span><span class="deck-strip-name" aria-hidden="true">${esc(name)}</span> <span class="deck-strip-value" aria-hidden="true">${value}</span></button>`;
}
