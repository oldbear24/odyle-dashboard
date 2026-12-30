import { t, tn, locale } from './i18n.js';
import { escape as esc } from './model.js';
import { modesText } from './power.js';

// The season calendar of the timers page (/timers): how long the season runs, its Abyss ranking halves,
// what opens or runs out on which day and what happens in the Abyss every week. The dates are NC's: the
// patch notes of 16, 23 and 30 December 2026 for what is certain, its preview of 11 December 2026 for
// what a day has `planned`, which NC says may change. Everything comes with or ends before that day's
// maintenance, at 07:00 UTC (16:00 KST, 08:00 CET), so a day of the season turns then. A new season, or
// a date NC moves, changes this file.

const day = 86400000,
  maintenance = 7 * 3600000;
export const season = { number: 2, from: '2026-12-16', to: '2027-03-10', rankingHalf: '2027-01-27' };

const dungeon = (name, category, modes) => ({
  name,
  note: [category, modesText({ modes: Object.entries(modes).map(([m, combatPower]) => ({ name: m, combatPower })) })]
    .filter(Boolean)
    .join(' · '),
});
// What happens on each day: `open` is new from then, `planned` is to come then, `over` runs out,
// each { name, note }.
const calendar = () => [
  {
    on: '2026-12-16',
    open: [
      { name: t('The Brawler'), note: t('a new class') },
      dungeon('Cradle of Nihility', t('Expedition'), { Normal: 180000, Hard: 220000 }),
      dungeon('Submerged Life Temple', t('Transcendence'), {
        'Stage 1': 180000,
        'Stage 2': 210000,
        'Stage 3': 240000,
      }),
      { name: t('Scales and Marchutan'), note: t('a sixth arcana and a new Daevanion board') },
    ],
  },
  {
    on: '2026-12-23',
    open: [
      dungeon('Dying Dramata’s Nest', t('Expedition'), { Normal: 180000, Hard: 220000 }),
      { name: t('Six Stigma skills'), note: t('one more than before; PvP damage is about half') },
    ],
  },
  {
    on: '2026-12-30',
    open: [
      { name: t('Middle Abyss'), note: t('an hour a week, more with Middle Abyss Rift Stones') },
      {
        name: 'Abyss Outland',
        note: t('a battle royale for about 100 players, from level 45 and item level {n}', {
          n: (1000).toLocaleString(locale()),
        }),
      },
    ],
    over: [{ name: 'Blessings upon Atreia, Santa for a Day, Winter’s Blessing', note: t('holiday events') }],
  },
  {
    on: '2027-01-06',
    over: [{ name: t('Winter events'), note: t('attendance and the Winter Festival in Atreia') }],
  },
  {
    on: '2027-01-13',
    planned: [
      dungeon('Hall of Illusion', t('Expedition'), { Normal: 200000, Hard: 220000 }),
      { name: t('Brooch'), note: t('a new gear slot') },
      { name: t('Housing'), note: '' },
    ],
    open: [
      { name: 'Stigma Shards', note: t('up to {n} a character in the Outland shop, 20 on 30 December', { n: 60 }) },
    ],
    over: [
      {
        name: t('Odyle Energy and Abyss Rift Stones'),
        note: t('those bought from the Wind Breeze Merchants or made by Substance Morph: use them before'),
      },
    ],
  },
  {
    on: '2027-01-20',
    planned: [dungeon('Azure Breath Island', t('Expedition'), { Normal: 200000, Hard: 220000 })],
    over: [
      { name: t('Record of Second Journey'), note: t('the attendance event') },
      { name: 'Abyss Boosting Event', note: t('more Kina and Abyss Points in the Lower and Middle Abyss') },
      {
        name: 'Happy New Year Support Chests',
        note: t('two in the shop for {n} Kina each, once per server', { n: (2027).toLocaleString(locale()) }),
      },
    ],
  },
  {
    on: '2027-01-27',
    open: [{ name: t('Abyss ranking, second half'), note: t('ranks start again') }],
    planned: [
      dungeon('Chalice of Muspel', t('Sanctuary for 10 players'), { Easy: 280000, Normal: 320000, Hard: 360000 }),
    ],
  },
  {
    on: '2027-02-03',
    planned: [dungeon('Mirror of Scarlet Desire', t('Transcendence'), { 'Stage 1': 240000, 'Stage 2': 270000 })],
    over: [{ name: '2027: A New Journey of Light', note: t('the attendance event of 28 days') }],
  },
  {
    on: season.to,
    over: [
      { name: t('Season {n}', { n: season.number }), note: t('and its Abyss ranking') },
      { name: t('Oath Coins of the season'), note: t('spend them before') },
      { name: 'SEASON2CELEBRATION', note: t('the gift code NC published, entered in the game') },
    ],
  },
];

// What the Abyss has every week since its patch of 30 December: days of the week (0 is Sunday, none is
// every day) and { time, name, note }, the times as the notes give them: those of the server's region.
const abyssFrom = '2026-12-30';
const abyssWeek = () => [
  {
    days: [],
    list: [
      ['11:10', 'Abyss Outland', t('a match every 30 minutes until {time}', { time: clock('13:40') })],
      ['20:10', 'Abyss Outland', t('a match every 30 minutes until {time}', { time: clock('23:40') })],
    ],
  },
  {
    days: [4, 6],
    list: [
      ['21:00', t('Artifact Siege'), t('Middle Abyss')],
      ['21:30', 'Turncoat Ducal, Executioner Dramos, Ravager Marakha', t('Middle Abyss bosses')],
    ],
  },
  { days: [5, 0], list: [['21:00', 'Enraged Guardian Lord Nahma', t('Middle Abyss boss')]] },
];
// "21:00", or "9:00 PM" where the reader's language says so.
const clock = time =>
  new Date(`1970-01-01T${time}:00Z`).toLocaleTimeString(locale(), {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
// 4 January 1970 was a Sunday.
const weekday = n => new Date((3 + n) * day).toLocaleDateString(locale(), { weekday: 'short', timeZone: 'UTC' });

const at = date => Date.parse(date + 'T00:00:00Z');
const midnight = now => Math.floor(now / day) * day,
  // The season's day: yesterday's until the maintenance hour.
  today = now => midnight(now - maintenance);
const shortDate = date =>
  new Date(at(date)).toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = date =>
  new Date(at(date)).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
// "today", "tomorrow", "in 7 days".
export function inDays(date, now) {
  const days = Math.round((at(date) - midnight(now)) / day);
  return days <= 0 ? t('today') : days === 1 ? t('tomorrow') : tn(days, 'in {n} day', 'in {n} days');
}
// Where the season is at a moment: its day (from 1), how many it has and the ranking half it is
// in, or null before it starts and once it is over.
export function seasonNow(now) {
  const days = Math.round((at(season.to) - at(season.from)) / day),
    passed = Math.round((today(now) - at(season.from)) / day);
  if (passed < 0 || passed >= days) return null;
  return { day: passed + 1, days, left: days - passed, half: today(now) < at(season.rankingHalf) ? 1 : 2 };
}

const entry = (e, word, cls) =>
  `<li class="${cls}"><span class="season-word">${esc(word)}</span><span><strong>${esc(e.name)}</strong>${e.note ? ` <small>${esc(e.note)}</small>` : ''}</span></li>`;
const row = (d, now, past) =>
  `<li class="season-day${past ? ' is-past' : ''}"><div class="season-date"><time datetime="${d.on}">${esc(shortDate(d.on))}</time>${past ? '' : `<small>${esc(inDays(d.on, now))}</small>`}</div><ul>${[
    ...(d.open || []).map(e => entry(e, t('New'), 'is-open')),
    // Planned it stays once its day is past: nobody confirmed here that NC kept the date.
    ...(d.planned || []).map(e => entry(e, t('Planned'), 'is-planned')),
    ...(d.over || []).map(e => entry(e, past ? t('Ended') : t('Ends'), 'is-over')),
  ].join('')}</ul></li>`;

// The Abyss's week, or '' before it began.
function abyssSection(now) {
  if (today(now) < at(abyssFrom)) return '';
  const rows = abyssWeek().map(
    d =>
      `<li class="season-day"><div class="season-date"><strong>${esc(d.days.length ? d.days.map(weekday).join(', ') : t('Every day'))}</strong></div><ul>${d.list.map(([time, name, note]) => `<li><span class="season-word">${esc(clock(time))}</span><span><strong>${esc(name)}</strong> <small>${esc(note)}</small></span></li>`).join('')}</ul></li>`,
  );
  return `<div class="season-week"><h3>${esc(t('The Abyss every week'))}</h3><ol class="season-list">${rows.join('')}</ol><p>${esc(t('In the time of your server’s region: the patch notes give the Middle Abyss in CET for Europe and PST for North America, and name no time zone for Outland.'))}</p></div>`;
}

// The section, or '' while no season it knows runs. What comes is listed first, then the Abyss's
// week; the days past fold under them.
export function seasonSection(now) {
  const s = seasonNow(now);
  if (!s) return '';
  const days = calendar(),
    here = days.filter(d => at(d.on) <= today(now)),
    coming = days.filter(d => at(d.on) > today(now)),
    half = s.half === 1 ? season.rankingHalf : season.to,
    share = Math.round(((s.day - 1) / s.days) * 1000) / 10,
    turn = Math.round(((at(season.rankingHalf) - at(season.from)) / day / s.days) * 1000) / 10;
  return `<section class="party-section season"><div class="section-heading"><h2>${esc(t('Season {n}', { n: season.number }))} <span>${esc(t('day {day} of {days}', s))}</span></h2><span class="refresh-label">${esc(t('until {date}', { date: longDate(season.to) }))}</span></div>
<div class="wish-panel season-panel"><div class="season-bar" aria-hidden="true"><i style="width:${share}%"></i><b style="left:${turn}%"></b></div>
<p class="season-lead"><strong>${esc(tn(s.left, '{n} day left', '{n} days left'))}</strong><span>${esc(s.half === 1 ? t('Abyss ranking: first half until {date}, then ranks start again', { date: shortDate(half) }) : t('Abyss ranking: second half until {date}', { date: shortDate(half) }))}</span></p>
<ol class="season-list">${coming.map(d => row(d, now, false)).join('')}</ol>
${abyssSection(now)}
${here.length ? `<details class="season-here"><summary>${esc(t('Earlier this season'))}</summary><ol class="season-list">${here.map(d => row(d, now, true)).join('')}</ol></details>` : ''}
<p class="table-note">${esc(t('Days are those of the European maintenance; in North America it is the evening before. “Planned” dates and combat power come from NC’s season preview and may change.'))}</p></div></section>`;
}
