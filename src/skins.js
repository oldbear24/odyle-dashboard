// Skins: the dashboard's colours, chosen on the account page and kept in this browser
// (odyle.skin). skins.css holds each skin's colours; public/skin.js sets the page's
// data-skin before the first paint, with the same names. Ivory, the default, sets none.
import { t } from './i18n.js';
export const skinKey = 'odyle.skin';
export const defaultSkin = 'ivory';
// Each skin with its name and line in the page's language, what its tile on the account page
// shows (the felt, a panel, the open page's plate in the navigation, the accent and the ink)
// and the browser bar's colour (theme-color).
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
];
// The skin a stored value names, or the default for anything else (nothing stored, a skin
// a later release removed).
export const skinOf = value => (skins.some(s => s.id === value) ? value : defaultSkin);
// Puts a skin on the page: the attribute skins.css answers to (none for the default) and the
// browser bar's colour.
export function applySkin(doc, value) {
  const skin = skins.find(s => s.id === skinOf(value));
  if (skin.id === defaultSkin) delete doc.documentElement.dataset.skin;
  else doc.documentElement.dataset.skin = skin.id;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', skin.theme);
  return skin.id;
}
