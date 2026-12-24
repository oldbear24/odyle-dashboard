import { test } from 'node:test';
import assert from 'node:assert/strict';
import { giftList, giftTitle, giftMessages, giftNote } from '../../src/gifts.js';
import { useLanguage } from '../../src/i18n.js';

const gift = (id, readings, message = '') => ({ id, readings, message, at: '2026-12-24T18:00:00.000Z' });

test('one note adds up the gifts that wait, with their last messages', () => {
  assert.equal(giftNote([]), '');
  assert.deepEqual(giftList(undefined), []);
  assert.deepEqual(giftList([gift('a', 1), { id: 'b', readings: 0 }, null, { readings: 2 }]), [gift('a', 1)]);
  assert.equal(giftTitle([gift('a', 1)]), 'You got 1 card reading');
  const waiting = [gift('a', 1, 'One'), gift('b', 2), gift('c', 3, 'Two'), gift('d', 1, 'Two'), gift('e', 1, 'Three')];
  assert.equal(giftTitle(waiting), 'You got 8 card readings');
  assert.deepEqual(giftMessages([gift('z', 1, 'Zero'), ...waiting]), ['Three', 'Two', 'One']);
});
test('a message is text, never markup, and the card reading page needs no button there', () => {
  const html = giftNote([gift('a', 3, '<img src=x onerror=alert(1)>')]);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;') && !html.includes('<img'));
  assert.ok(html.includes('data-action="gift-open"') && html.includes('data-action="gift-seen"'));
  assert.ok(!giftNote([gift('a', 3)], true).includes('gift-open'));
});
test('the note counts readings in Czech', async () => {
  try {
    await useLanguage('cs');
    assert.deepEqual(
      [1, 3, 5].map(n => giftTitle([gift('a', n)])),
      ['Dostáváš dárek: 1 výklad karet', 'Dostáváš dárek: 3 výklady karet', 'Dostáváš dárek: 5 výkladů karet'],
    );
  } finally {
    await useLanguage('en');
  }
});
