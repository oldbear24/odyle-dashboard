// Where a character was last seen, on its row (placeButton): the map's name and how long ago.
// The dialog it opens is places.js, which loads with it (app/dialogs.js).
import { t } from './i18n.js';
import { escape as esc, age } from './model.js';
import { icon } from './icons.js';

export const mapOf = (id, maps = []) => maps.find(m => m.id === id) || null;
export const mapName = (id, maps = []) => mapOf(id, maps)?.name || t('Map {id}', { id });

// The line on a character's row: the map and how long ago, as a button that opens the dialog.
// short: the map only, the rest in the tooltip, where it shares its line (deck.js).
export function placeButton(c, maps, now, { short = false } = {}) {
  const p = c.location;
  if (!p?.map || !c.id) return '';
  const map = mapName(p.map, maps),
    title = t('Where {name} was last seen', { name: c.characterName }) + (short ? `\n${map} · ${age(p.at, now)}` : '');
  return `<button class="place-line" type="button" data-location="${esc(c.id)}" data-name="${esc(c.characterName)}" title="${esc(title)}">${icon('pin')}<span class="place-map-name">${esc(map)}</span>${short ? '' : `<span class="place-age" data-age="${esc(p.at)}">${age(p.at, now)}</span>`}</button>`;
}
