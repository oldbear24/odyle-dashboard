import { test } from 'node:test';
import assert from 'node:assert/strict';
import { season, seasonNow, seasonSection, inDays } from '../../src/season.js';
import { timersView } from '../../src/timers.js';
import { useLanguage } from '../../src/i18n.js';
// The season's calendar on the timers page (src/season.js).
const at = iso => Date.parse(iso),
  text = html =>
    html
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

test('the season counts its days and ranking halves, and is over on its last day', () => {
  // A day turns with the maintenance, at 07:00 UTC.
  assert.equal(seasonNow(at('2026-12-16T06:59:00Z')), null);
  assert.deepEqual(seasonNow(at('2026-12-16T09:00:00Z')), { day: 1, days: 84, left: 84, half: 1 });
  assert.deepEqual(seasonNow(at('2027-01-26T23:00:00Z')), { day: 42, days: 84, left: 43, half: 1 });
  assert.equal(seasonNow(at('2027-01-27T06:59:00Z')).half, 1);
  assert.equal(seasonNow(at('2027-01-27T07:00:00Z')).half, 2);
  assert.deepEqual(seasonNow(at('2027-03-10T06:59:00Z')), { day: 84, days: 84, left: 1, half: 2 });
  assert.equal(seasonNow(at('2027-03-10T07:00:00Z')), null);
});

test('the calendar lists what comes by day, with what is planned and what runs out', async () => {
  await useLanguage('en');
  const now = at('2026-12-22T20:00:00Z'),
    html = seasonSection(now),
    [coming, here] = html.split('<details');
  assert.equal(inDays('2026-12-23', now), 'tomorrow');
  assert.equal(inDays('2026-12-30', now), 'in 8 days');
  assert.match(
    text(coming),
    /Season 2 day 7 of 84 .*78 days left Abyss ranking: first half until .*27.* tomorrow New Dying Dramata’s Nest Expedition · combat power Normal 180,000, Hard 220,000/,
  );
  // What the patch notes name is no plan: what runs out, the ranking's second half and the end.
  assert.match(text(coming), /Ends Odyle Energy and Abyss Rift Stones/);
  assert.match(text(coming), /New Abyss ranking, second half/);
  assert.doesNotMatch(coming.slice(coming.indexOf('datetime="' + season.to)), /Planned/);
  assert.match(text('<details' + here), /Earlier this season .*The Brawler a new class .*Submerged Life Temple/);
  assert.doesNotMatch(coming, /Brawler/);
  // Days are in order, each once.
  const days = [...coming.matchAll(/datetime="([\d-]+)"/g)].map(m => m[1]);
  assert.deepEqual(days, [...new Set(days)].sort());
  assert.equal(days.at(-1), season.to);
  const later = seasonSection(at('2027-02-01T12:00:00Z'));
  assert.match(text(later), /second half until/);
  assert.match(text(later), /Ended Winter events/);
  // What NC only planned is not called new once its day is past.
  assert.match(text(later), /Planned Hall of Illusion/);
  // Before the day's maintenance what ends then still counts, and says today.
  const morning = seasonSection(at('2027-01-13T00:30:00Z')).split('<details')[0];
  assert.match(text(morning), /today New Stigma Shards .*Planned Hall of Illusion .*Ends Odyle Energy/);
  assert.match(text(seasonSection(at('2027-03-10T00:30:00Z'))), /1 day left .*today Ends Season 2/);
  try {
    await useLanguage('cs');
    assert.match(text(seasonSection(now)), /Sezóna 2 7\. den z 84 .*zbývá 78 dnů .*zítra Nové Dying Dramata’s Nest/);
  } finally {
    await useLanguage('en');
  }
});

test('the Abyss’s week shows from its patch on, in the time of the server’s region', async () => {
  await useLanguage('en');
  assert.doesNotMatch(seasonSection(at('2026-12-30T06:59:00Z')), /The Abyss every week/);
  const now = at('2026-12-30T12:00:00Z'),
    [coming, here] = seasonSection(now).split('<details');
  assert.match(
    text(coming),
    /The Abyss every week Every day 11:10 Abyss Outland a match every 30 minutes until 13:40 20:10 Abyss Outland a match every 30 minutes until 23:40 Thu, Sat 21:00 Artifact Siege Middle Abyss 21:30 Turncoat Ducal, Executioner Dramos, Ravager Marakha Middle Abyss bosses Fri, Sun 21:00 Enraged Guardian Lord Nahma/,
  );
  // The day of the patch counts as here, and what it opened is no plan.
  assert.match(text(here), /New Middle Abyss an hour a week, more with Middle Abyss Rift Stones New Abyss Outland/);
  assert.doesNotMatch(here, /is-planned/);
  // What the patches gave an end.
  assert.match(
    text(coming),
    /Ends Abyss Boosting Event .*Ends Happy New Year Support Chests two in the shop for 2,027 Kina each/,
  );
  assert.match(text(coming), /Ends 2027: A New Journey of Light/);
  try {
    await useLanguage('cs');
    assert.match(
      text(seasonSection(now)),
      /Abyss každý týden Každý den 11:10 Abyss Outland .*čt, so 21:00 Artifact Siege .*pá, ne 21:00/,
    );
  } finally {
    await useLanguage('en');
  }
});

test('the timers page shows the calendar while the season runs', async () => {
  await useLanguage('en');
  const page = now => timersView({ game: { odylePerCube: 40, catalog: [], clock: null }, now: at(now) });
  assert.match(page('2026-12-20T12:00:00Z'), /class="party-section season"/);
  assert.doesNotMatch(page('2026-10-14T12:00:00Z'), /season/);
  assert.doesNotMatch(page('2027-03-11T12:00:00Z'), /season/);
});
