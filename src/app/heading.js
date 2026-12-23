// Every page opens like a laid-out card (2.0): the page's tarot card, tilted, beside its heading,
// and the page's number from the menu above the title. The pages draw their own headings
// (.heading > div with the title); shell() lays the card and the number into the first one.
import { t } from '../i18n.js';
import { escape as esc } from '../model.js';

// The numbers of the menu (shell.js) and the card each page is laid with.
export const numerals = {
  overview: 'I',
  library: 'II',
  tasks: 'III',
  week: 'IV',
  achievements: 'V',
  timers: 'VI',
  armory: 'VII',
  builds: 'VIII',
  fortune: 'IX',
  calculator: 'X',
  planner: 'XI',
  account: '0',
};
const cards = {
  overview: '06-the-lovers',
  library: '21-the-world',
  tasks: '07-the-chariot',
  week: '19-the-sun',
  achievements: '17-the-star',
  timers: '10-wheel-of-fortune',
  armory: '04-the-emperor',
  builds: '01-the-magician',
  fortune: '09-the-hermit',
  calculator: '08-the-strength',
  planner: '02-the-high-priestess',
  account: '11-justice',
  changelog: '20-judgment',
  privacy: '14-temperance',
};
const labels = () => ({
  overview: t('Party'),
  library: t('Rooms & characters'),
  tasks: t('Tasks'),
  week: t('My week'),
  achievements: t('Achievements'),
  timers: t('Timers'),
  armory: t('Armory'),
  builds: t('Builds'),
  fortune: t('Card reading'),
  calculator: t('Calculator'),
  planner: t('Planner'),
  account: t('Account'),
  changelog: t("What's new"),
  privacy: t('Privacy'),
});
// The small picture of a card, for headings and lists (public/tarot/thumb, 208 × 320).
export const cardThumb = file => `tarot/thumb/${file}.webp`;

const headingStart =
  /<(section|div) class="heading"><div>(<div class="eyebrow"><span class="tiny-diamond"><\/span>\s*)?/;
export function spread(content, page) {
  const card = cards[page];
  if (!card) return content;
  return content.replace(headingStart, (all, tag, eyebrow) => {
    const num = numerals[page] ? `<span class="page-num">${numerals[page]}</span> · ` : '';
    const lead = eyebrow ? `<div class="eyebrow">${num}` : `<div class="eyebrow">${num}${esc(labels()[page])}</div>`;
    return `<${tag} class="heading has-card"><img class="page-card" src="${cardThumb(card)}" alt="" width="66" height="101" decoding="async"><div>${lead}`;
  });
}
