import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useLanguage } from '../../src/i18n.js';
import {
  membershipLeft,
  membershipShort,
  membershipBadge,
  membershipReported,
  membershipAlertText,
} from '../../src/membership.js';
// The game membership's end (src/membership.js): the badge on every page, the Account & data line
// and the warnings as notifications.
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

test('the badge shows the time left always, gold in the last week, and the end for three days', async () => {
  await useLanguage('en');
  assert.equal(membershipShort(18 * day + 20 * hour), '18 d');
  assert.equal(membershipShort(7 * hour + 20 * 60000), '7 h');
  assert.equal(membershipShort(10 * 1000), '1 min');
  const none = membershipBadge('', now);
  assert.deepEqual([none.kind, none.text, none.short], ['none', 'No membership', '']);
  assert.match(none.title, /reads it from the game at each character login/);
  const active = membershipBadge(until(18 * day + 20 * hour), now);
  assert.deepEqual([active.kind, active.text, active.short], ['active', '18 days 20 h', '18 d']);
  assert.match(active.title, /^Your game membership ends in 18 days 20 h · /);
  assert.equal(membershipBadge(until(6 * day + 3 * hour), now).kind, 'week');
  assert.equal(membershipBadge(until(20 * hour), now).kind, 'today');
  const ended = membershipBadge(until(-hour), now);
  assert.deepEqual([ended.kind, ended.text, ended.short], ['ended', 'Ended', 'Ended']);
  assert.match(ended.title, /^Your game membership ended .+ without it\.$/);
  assert.equal(membershipBadge(until(-4 * day), now).kind, 'none');
  // The space PocketBase stores dates with reads the same.
  assert.equal(membershipBadge(until(2 * day).replace('T', ' '), now).kind, 'week');
  await useLanguage('cs');
  const cs = membershipBadge(until(18 * day + 20 * hour), now);
  assert.deepEqual([cs.text, cs.short], ['18 dní 20 h', '18 d']);
  assert.equal(membershipBadge('', now).text, 'Bez členství');
  assert.equal(membershipBadge(until(-hour), now).text, 'Skončilo');
  await useLanguage('en');
});

test('Account & data says what the game reported, or how to get it', async () => {
  await useLanguage('en');
  assert.match(membershipReported('', now), /^No membership reported\. .+1\.5\.0 or later/);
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
