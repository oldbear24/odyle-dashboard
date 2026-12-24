// Card readings superusers gave the player (backend/odyle/gifts.go): a note above every page until
// it is put away (app/notes.js). The readings are on the account already; the note only says so.
import { t, tn } from './i18n.js';
import { escape as esc } from './model.js';
import { icon } from './icons.js';

// The gifts of an answer or of the account's news, what is no gift left out.
export const giftList = list => (Array.isArray(list) ? list.filter(g => g?.id && g.readings > 0) : []);
export const giftTitle = gifts =>
  tn(
    gifts.reduce((sum, g) => sum + g.readings, 0),
    'You got {n} card reading',
    'You got {n} card readings',
  );
// The messages of the last three gifts that have one, newest first, each once.
export const giftMessages = gifts =>
  [
    ...new Set(
      gifts
        .map(g => g.message)
        .filter(Boolean)
        .reverse(),
    ),
  ].slice(0, 3);
// One note for all that wait. On the card reading page it needs no way there (here).
export function giftNote(gifts, here = false) {
  if (!gifts.length) return '';
  const messages = giftMessages(gifts)
    .map(text => `<span>${esc(text)}</span>`)
    .join('');
  const go = here
    ? ''
    : `<button class="button primary" data-action="gift-open">${t('Lay out the cards')} ${icon('arrow')}</button>`;
  return `<div class="gift-note"><span class="gift-sign" aria-hidden="true">🎁</span><p><strong>${esc(giftTitle(gifts))}</strong>${messages}</p>${go}<button class="close-button" data-action="gift-seen" aria-label="${esc(t('Hide this message'))}" title="${esc(t('Hide this message'))}">×</button></div>`;
}
