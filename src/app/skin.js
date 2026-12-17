// The skin a browser wears (skins.js): in a season the season's, unless it was turned off for that
// season, else the chosen one. Both follow the account once it chose (users.skin from 2.3.0 and
// users.seasonSkinOff from 3.8.0, which its sign-in, every renewal and its news bring), else the
// browser's own choice. The browser keeps both (odyle.skin, odyle.seasonSkinOff), so public/skin.js
// puts the same on before the next first paint. Skins are chosen on the account page and with Look,
// the small button above the membership (on phones in the bar on top); a season's first page says
// once that its skin is on, and offers the chosen one back.
import { t, locale } from '../i18n.js';
import { escape as esc } from '../model.js';
import { icon } from '../icons.js';
import {
  applySkin,
  defaultSkin,
  offeredSkins,
  seasonNoteKey,
  seasonOffKey,
  seasonOn,
  skinKey,
  skinOf,
  skins,
  wornSkin,
} from '../skins.js';
import { storage } from './state.js';
import { pb, send } from './server.js';
import { onAction, onChange } from './actions.js';
import { failure } from './session.js';

export const wornNow = () => wornSkin(storage.getItem(skinKey), storage.getItem(seasonOffKey), new Date());
// Puts on what this browser wears now and marks it in every list of skins on the page.
export function wearSkin() {
  const id = applySkin(document, wornNow());
  document.querySelectorAll('[data-skin-choice]').forEach(choice => {
    choice.checked = choice.value === id;
  });
  renderSeasonNote();
  return id;
}
// The account's record changes with a sign-in, a renewal, a sign-in in another tab, and a skin
// chosen here or on another device (keepAccountSkin): what it keeps goes on.
export function followAccountSkin() {
  pb.authStore.onChange((_, record) => {
    if (record?.collectionName !== 'users') return;
    if (record.skin && skinOf(record.skin) === record.skin) storage.setItem(skinKey, record.skin);
    if (typeof record.seasonSkinOff === 'string') storage.setItem(seasonOffKey, record.seasonSkinOff);
    wearSkin();
  }, true);
  // A skin chosen in another tab of this browser comes over, and a season that begins or ends while
  // the page is open changes the skin within a minute.
  window.addEventListener('storage', e => {
    if ([skinKey, seasonOffKey, seasonNoteKey].includes(e.key)) wearSkin();
  });
  setInterval(() => {
    if ((document.documentElement.dataset.skin || defaultSkin) !== wornNow()) wearSkin();
  }, 60000);
}
// What the server answered or sent ({ skin, seasonSkinOff }) goes into the account's record.
export function keepAccountSkin(data) {
  const record = pb.authStore.record;
  if (!record || !data) return;
  const next = { ...record };
  if (typeof data.skin === 'string') next.skin = data.skin;
  if (typeof data.seasonSkinOff === 'string') next.seasonSkinOff = data.seasonSkinOff;
  pb.authStore.save(pb.authStore.token, next);
}

// A skin chosen here goes on at once. A lasting one becomes the chosen skin and, in a season, turns
// the season's off for the rest of it; the season's own turns it on again. Either way the season's
// note has said its part. The account keeps it for its other dashboards, which put it on at once.
// One the server refused comes off again, unless another was chosen since; one whose request never
// got an answer (offline, or the page left or loaded again meanwhile) stays here.
async function choose(id) {
  const season = seasonOn(new Date()),
    seasonal = Boolean(skins.find(s => s.id === id)?.season),
    before = [storage.getItem(skinKey), storage.getItem(seasonOffKey)];
  if (seasonal) storage.setItem(seasonOffKey, '');
  else {
    storage.setItem(skinKey, skinOf(id));
    if (season) storage.setItem(seasonOffKey, season.id);
  }
  if (season) storage.setItem(seasonNoteKey, season.id);
  const mine = wearSkin(),
    still = () => wornNow() === mine;
  if (!pb.authStore.isValid) return;
  try {
    const kept = await send(
      'skin',
      seasonal ? { skin: id } : { skin: skinOf(id), ...(season ? { season: season.id } : {}) },
    );
    if (still()) keepAccountSkin(kept);
  } catch (error) {
    if (error?.status && still()) {
      storage.setItem(skinKey, before[0] ?? '');
      storage.setItem(seasonOffKey, before[1] ?? '');
      wearSkin();
    }
    failure(error);
  }
}
onChange({
  skinChoice: el => (el.checked ? choose(el.value) : undefined),
});

// Look: a small button above the membership in the sidebar, beside it in the bar on top on phones,
// that opens the skins to choose from now. Each place has its own radio group.
export function skinMenu(place) {
  const current = wornNow(),
    row = s =>
      `<label class="skin-menu-choice"><input type="radio" name="skin-${place}" value="${s.id}" data-skin-choice="${s.id}" ${s.id === current ? 'checked' : ''}><span class="skin-menu-swatch" style="--sw-felt:${s.swatch.felt};--sw-panel:${s.swatch.panel};--sw-tab:${s.swatch.tab}" aria-hidden="true"></span><span>${esc(s.name())}</span></label>`;
  return `<details class="skin-menu"><summary aria-label="${esc(t('Look'))}" title="${esc(t('Change the look'))}">${icon('palette')}<span class="skin-menu-label" aria-hidden="true">${t('Look')}</span></summary><div class="menu" role="radiogroup" aria-label="${esc(t('Look'))}">${offeredSkins(
    new Date(),
  )
    .map(row)
    .join('')}</div></details>`;
}
// The menu closes on a click outside it and on Escape.
document.addEventListener('click', event =>
  document.querySelectorAll('details.skin-menu[open]').forEach(menu => {
    if (!menu.contains(event.target)) menu.open = false;
  }),
);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  document.querySelectorAll('details.skin-menu[open]').forEach(menu => {
    menu.open = false;
    menu.querySelector('summary')?.focus();
  });
});

// Once a season, above the page: the season's skin is on, until when, and how to change it, with
// the chosen skin one click away. It goes once answered, closed or any skin is chosen.
export function seasonNote() {
  const season = seasonOn(new Date());
  if (!season || wornNow() !== season.skin || storage.getItem(seasonNoteKey) === season.id)
    return '<div class="season-slot"></div>';
  const until = season.until.toLocaleDateString(locale(), { day: 'numeric', month: 'long' });
  return `<div class="season-slot"><div class="season-note">${icon('snow')}<p><strong>${t('Merry Christmas!')}</strong> ${esc(t('Odyle wears its Christmas look until {date}. You can change it any time with the Look button.', { date: until }))}</p><div class="season-note-actions"><button class="note-action" data-action="season-keep">${t('Keep Christmas')}</button><button class="note-action" data-action="season-off">${t('Back to my look')}</button></div><button class="close-button" data-action="season-keep" aria-label="${esc(t('Hide this message'))}" title="${esc(t('Hide this message'))}">×</button></div></div>`;
}
function renderSeasonNote() {
  const el = document.querySelector('.season-slot');
  if (el && el.outerHTML !== seasonNote()) el.outerHTML = seasonNote();
}
onAction({
  'season-keep': () => {
    const season = seasonOn(new Date());
    if (season) storage.setItem(seasonNoteKey, season.id);
    renderSeasonNote();
  },
  'season-off': () => choose(skinOf(storage.getItem(skinKey))),
});
