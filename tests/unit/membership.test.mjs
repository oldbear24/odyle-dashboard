import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useLanguage } from '../../src/i18n.js';
import { membershipLeft, membershipNote, membershipReported, membershipAlertText } from '../../src/membership.js';
// The game membership's end (src/membership.js): the note above every page, the Account & data
// line and the warnings as notifications.
const hour = 3600000,
  day = 24 * hour;
const now = Date.parse('2026-12-27T12:00:00Z');
const until = left => new Date(now + left).toISOString();

test('what is left reads like the game: days and hours, then hours, then minutes', async () => {
  await useLanguage('en');
  assert.equal(membershipLeft(18 * day + 22 * hour + 21 * 60000), '18 days 22 h');
  assert.equal(membershipLeft(day), '1 day');
  assert.equal(membershipLeft(5 * hour + 59 * 60000), '5 h');
  assert.equal(membershipLeft(10 * 1000), '1 min');
  await useLanguage('cs');
  assert.equal(membershipLeft(2 * day + 5 * hour), '2 dny 5 h');
  assert.equal(membershipLeft(5 * day), '5 dní');
  await useLanguage('en');
});

test('the note shows from a week before the end until three days after it', async () => {
  await useLanguage('en');
  assert.equal(membershipNote('', now), null);
  assert.equal(membershipNote(until(8 * day), now), null);
  assert.equal(membershipNote(until(-4 * day), now), null);
  const week = membershipNote(until(6 * day + 3 * hour), now);
  assert.equal(week.kind, 'week');
  assert.match(week.text, /^Your game membership ends in 6 days 3 h · /);
  assert.equal(membershipNote(until(20 * hour), now).kind, 'today');
  const ended = membershipNote(until(-hour), now);
  assert.equal(ended.kind, 'ended');
  assert.match(ended.text, /^Your game membership ended .+ without it\.$/);
  // The space PocketBase stores dates with reads the same.
  assert.equal(membershipNote(until(2 * day).replace('T', ' '), now).kind, 'week');
});

test('Account & data says what the game reported, or how to get it', async () => {
  await useLanguage('en');
  assert.match(membershipReported('', now), /1\.5\.0 or later/);
  assert.match(membershipReported(until(18 * day + 22 * hour), now), / · 18 days 22 h left\. When it ends/);
  assert.match(membershipReported(until(-day), now), /: no membership since\.$/);
});

test('warnings word the days, the local day and the end', async () => {
  await useLanguage('en');
  assert.equal(
    membershipAlertText({ state: 'soon', until: until(50 * hour) }, now).title,
    'Your membership ends in 3 days',
  );
  assert.match(membershipAlertText({ state: 'soon', until: until(50 * hour) }, now).body, /Renew it in the game/);
  const local = new Date(now);
  const endOfToday = new Date(local.getFullYear(), local.getMonth(), local.getDate(), 23, 0).getTime();
  assert.equal(
    membershipAlertText({ state: 'today', until: new Date(endOfToday).toISOString() }, now).title,
    'Your membership ends today',
  );
  assert.equal(
    membershipAlertText({ state: 'today', until: new Date(endOfToday + 2 * hour).toISOString() }, now).title,
    'Your membership ends tomorrow',
  );
  assert.equal(membershipAlertText({ state: 'ended', until: until(-hour) }, now).title, 'Your membership has ended');
  await useLanguage('cs');
  assert.equal(
    membershipAlertText({ state: 'soon', until: until(30 * hour) }, now).title,
    'Členství ti skončí za 2 dny',
  );
  assert.equal(membershipAlertText({ state: 'ended', until: until(-hour) }, now).title, 'Členství ti skončilo');
  await useLanguage('en');
});
