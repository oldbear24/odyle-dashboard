// A character's PvP counts on its row (pvpButton), while its player has PvP stats on: kills and
// deaths, with the assists in its tooltip. The dialog it opens is pvp.js, which loads with it
// (app/dialogs.js).
import { t, tn } from './i18n.js';
import { escape as esc, number } from './model.js';
import { icon } from './icons.js';

// short: kills / deaths as numbers only, where they share their line with the place (deck.js).
export function pvpButton(c, { short = false } = {}) {
  const p = c.pvp;
  if (!p || !c.id) return '';
  const kills = Number(p.kills) || 0,
    assists = Number(p.assists) || 0,
    deaths = Number(p.deaths) || 0;
  const title = t('PvP of {name}: kills {kills} · assists {assists} · deaths {deaths}', {
    name: c.characterName,
    kills: number(kills),
    assists: number(assists),
    deaths: number(deaths),
  });
  const words = [tn(kills, '{n} kill', '{n} kills'), tn(deaths, '{n} death', '{n} deaths')].map(esc),
    counts = short
      ? `<span class="pvp-count" aria-hidden="true">${kills}/${deaths}</span><span class="sr-only">${words.join(', ')}</span>`
      : `<span class="pvp-count">${words[0]}</span><span class="place-age">${words[1]}</span>`;
  return `<button class="place-line pvp-line" type="button" data-pvp="${esc(c.id)}" data-name="${esc(c.characterName)}" title="${esc(title)}">${icon('swords')}${counts}</button>`;
}
