// Skins: the dashboard's colours, chosen on the account page or with Look beside the membership,
// and kept in this browser (odyle.skin). skins.css holds each skin's colours; public/skin.js sets
// the page's data-skin before the first paint, with the same names. Ivory, the default, sets none.
// A seasonal skin (Christmas) is offered only in its season and everyone wears it then, unless they
// turned it off for that season (odyle.seasonSkinOff, the season's id); the chosen skin waits under
// it and is worn again once they turn it off or the season ends.
import { t } from './i18n.js';
export const skinKey = 'odyle.skin';
export const seasonOffKey = 'odyle.seasonSkinOff';
// The season whose note this browser saw (app/skin.js), so it says once that the season's skin is on.
export const seasonNoteKey = 'odyle.seasonNote';
export const defaultSkin = 'ivory';
// Each skin with its name and line in the page's language, what its tile on the account page
// shows (the felt, a panel, the open page's plate in the navigation, the accent and the ink)
// and the browser bar's colour (theme-color). A seasonal one has its first and last day
// ([month, day], in the browser's time zone); a season that ends in January began the December before.
export const skins = [
  {
    id: 'ivory',
    name: () => t('Ivory'),
    about: () => t('Green felt with ivory cards'),
    swatch: { felt: '#0d1f18', panel: '#efe5ce', tab: '#f2e9d4', accent: '#e8c46a', ink: '#23201a' },
    theme: '#101514',
  },
  {
    id: 'midnight',
    name: () => t('Midnight'),
    about: () => t('Black velvet with gold'),
    swatch: { felt: '#0d0c0b', panel: '#1f1c17', tab: '#dcb86a', accent: '#e8c46a', ink: '#f2e9d4' },
    theme: '#0d0c0b',
  },
  {
    id: 'emerald',
    name: () => t('Emerald'),
    about: () => t('Deep green with gold lines'),
    swatch: { felt: '#062a1f', panel: '#0e3d2f', tab: '#dcbc6e', accent: '#e6c36b', ink: '#f1e6c8' },
    theme: '#062a1f',
  },
  {
    id: 'starlight',
    name: () => t('Starlight'),
    about: () => t('Night indigo with silver'),
    swatch: { felt: '#0a0f26', panel: '#171f4b', tab: '#d9e0f8', accent: '#c9d5ff', ink: '#e8ebf7' },
    theme: '#0a0f26',
  },
  {
    id: 'christmas',
    name: () => t('Christmas'),
    about: () => t('Cranberry velvet, pine and falling snow'),
    swatch: { felt: '#2c0b12', panel: '#143b2a', tab: '#f4f6f9', accent: '#eccb74', ink: '#f7eee2' },
    theme: '#2c0b12',
    season: { from: [12, 1], to: [1, 6] },
  },
];
const known = id => skins.find(s => s.id === id);
// The skin a stored choice names, or the default for anything else (nothing stored, a skin a
// later release removed, a seasonal one, which is worn by its season and never chosen to keep).
export const skinOf = value => (skins.some(skin => skin.id === value && !skin.season) ? value : defaultSkin);
// The season on a date: its skin, its id (the skin and the year it began, christmas-2026 for the
// one from December 2026 to January 2027) and its last day; null out of every season.
export function seasonOn(date) {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  for (const s of skins.filter(skin => skin.season)) {
    const from = s.season.from[0] * 100 + s.season.from[1],
      to = s.season.to[0] * 100 + s.season.to[1],
      wraps = from > to;
    if (wraps ? day < from && day > to : day < from || day > to) continue;
    const began = wraps && day <= to ? date.getFullYear() - 1 : date.getFullYear(),
      ends = new Date(began + (wraps ? 1 : 0), s.season.to[0] - 1, s.season.to[1]);
    return { skin: s.id, id: `${s.id}-${began}`, until: ends };
  }
  return null;
}
// The skins to choose from on a date: the lasting ones, and the season's in its season.
export const offeredSkins = date => skins.filter(s => !s.season || s.id === seasonOn(date)?.skin);
// The skin a browser wears: the season's, unless it was turned off for this season, else the chosen one.
export function wornSkin(chosen, seasonOff, date) {
  const season = seasonOn(date);
  return season && seasonOff !== season.id ? season.skin : skinOf(chosen);
}
// Puts a skin on the page: the attribute skins.css answers to (none for the default) and the
// browser bar's colour.
export function applySkin(doc, value) {
  const skin = known(value) || known(defaultSkin);
  if (skin.id === defaultSkin) delete doc.documentElement.dataset.skin;
  else doc.documentElement.dataset.skin = skin.id;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', skin.theme);
  return skin.id;
}
