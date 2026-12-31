// Browser checks of the built dashboard (npm run build first) against a disposable
// backend on port 18091, or ODYLE_UI_PORT (the test build, npm run backend:build). Accounts are issued by
// a test-only route (backend/odyle/testing.go) and put into the
// browser's localStorage as the SDK stores a Discord sign-in. Set ODYLE_UI_SHOTS to a
// directory to keep a screenshot of every checked page, and ODYLE_UI_WIDTH to check
// another viewport width (390 for a phone).
import { pushService } from './push-service.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, mkdir, readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { createServer } from 'node:http';
import { seasonOn, skins } from '../src/skins.js';
const port = Number(process.env.ODYLE_UI_PORT || 18091);
const url = `http://127.0.0.1:${port}`;
const dashboardVersion = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version;
let child,
  directory,
  browser,
  discord,
  discordUrl,
  discordPosts = 0,
  plaync,
  playncUrl;
const shots = process.env.ODYLE_UI_SHOTS;
// Since 1.0.0 the reader routes take only a paired PC: /session its device key, /report and
// /character its app token. A test that reads for an account sends them through a PC paired with
// it (one per account token, made by the test build's fixture); requests that name a key or come
// with an app's token already are sent as they are. tests/integration.test.mjs checks the rule.
const readerApps = new Map();
async function readerApp(auth) {
  if (!readerApps.has(auth.token)) {
    const res = await fetch(url + '/__test__/paired-app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: auth.record.id }),
    });
    assert.equal(res.status, 200);
    readerApps.set(auth.token, await res.json());
  }
  return readerApps.get(auth.token);
}
async function request(path, body, auth, method = 'POST') {
  if (
    auth?.record &&
    ['/api/odyle/session', '/api/odyle/report', '/api/odyle/character', '/api/odyle/game-membership'].includes(path)
  ) {
    if (path === '/api/odyle/session' && body?.deviceKey) return send(path, body, auth, method);
    const app = await readerApp(auth);
    return send(path, path === '/api/odyle/session' ? { deviceKey: app.deviceKey, ...body } : body, app, method);
  }
  return send(path, body, auth, method);
}
// Runs a job by hand. The scheduler starts the minute's jobs at :00 and the server refuses a second
// run of one that is still going, so only that refusal is asked again; every other answer is the test's.
async function runJob(name, auth) {
  for (let tries = 40; ; tries--) {
    const answer = await request('/api/odyle/admin/jobs/' + name, {}, auth);
    if (!tries || answer.status !== 400 || !/^This job is running right now/.test(answer.data?.message)) return answer;
    await delay(250);
  }
}
// The membership's end a character login read, as Odyle for Windows 1.5.0 sends it (the test build
// accepts only its own fixture adapter).
async function gameMembership(auth, sessionId, left) {
  const res = await request(
    '/api/odyle/game-membership',
    { sessionId, adapter: 'test-fixture-v1', until: new Date(Date.now() + left).toISOString() },
    auth,
  );
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res;
}
async function send(path, body, auth, method) {
  const res = await fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth.token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json() };
}
const account = async name => (await request('/__test__/account', { name })).data;
// Six weeks of a character's history before today, a day in three, as the armory's readings
// would have kept them (backend/odyle/armoryhistory.go), rising to the stand-in's 107,458 CP.
async function seedHistory(characterId) {
  const operator = (await request('/__test__/superuser', {})).data;
  for (let back = 42; back >= 3; back -= 3) {
    const day = new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
    const { status } = await request(
      '/api/collections/armory_history/records',
      {
        serverId: 2304,
        characterId,
        day: day + ' 00:00:00.000Z',
        combatPower: 95000 + (42 - back) * 290 + (back % 2) * 400,
        itemLevel: 1600 + Math.round((42 - back) * 1.6),
        level: 45,
      },
      operator,
    );
    assert.equal(status, 200);
  }
}
// The PLAYNC stand-in's characters: id, name as the search lists it, level, class id (36: Chanter).
const armorer = ['QXJtb3JlcklkMDAwMDAwMDAwMDAwMDAwMDAwMDA=', '<strong>Armorer</strong>', 45, 36],
  armorerAlt = ['QXJtb3Jlcnhfa2QwMDAwMDAwMDAwMDAwMDAwMDA=', '<strong>Armorer</strong>x', 12, 9];
before(async () => {
  assert.ok(existsSync(resolve('dist/index.html')), 'Build the dashboard first: npm run build');
  // Stands in for Discord's webhook API: posts, and the webhook's name.
  discord = createServer((req, res) => {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ name: 'Odyle hook', channel_id: '1' }));
      return;
    }
    discordPosts++;
    req.resume();
    req.on('end', () => {
      res.writeHead(204);
      res.end();
    });
  });
  await new Promise(r => discord.listen(0, '127.0.0.1', r));
  discordUrl = 'http://127.0.0.1:' + discord.address().port;
  // Stands in for PLAYNC: the character search lists two characters for "Armorer" (and
  // nobody else, so other characters get no portrait), with their official pages, an item's
  // and a board's page, the game's icons and the portrait.
  plaync = createServer((req, res) => {
    const at = new URL(req.url, 'http://plaync'),
      q = at.searchParams,
      json = body => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
      };
    const icon = name => 'https://assets.playnccdn.com/static-aion2-gamedata/resources/' + name;
    if (at.pathname === '/search')
      return json({
        list: /^armorer$/i.test(q.get('keyword'))
          ? [armorer, armorerAlt].map(([characterId, name, level, pcId]) => ({
              characterId: encodeURIComponent(characterId),
              name,
              level,
              pcId,
              race: 2,
              serverId: Number(q.get('serverId')),
              region: q.get('region'),
            }))
          : [],
      });
    // The second "Armorer" is a weaker Templar with a rod enchanted less and a helmet, to compare with.
    if (at.pathname === '/api/character/info' && q.get('characterId') === armorerAlt[0])
      return json({
        profile: {
          characterName: 'Armorerx',
          characterLevel: 12,
          className: 'Templar',
          pcId: 9,
          raceName: 'Asmodians',
          genderName: 'Male',
          serverName: 'Lumiel',
          combatPower: 52000,
        },
        stat: {
          statList: [
            { type: 'STR', name: 'Might', value: 30 },
            { type: 'ItemLevel', name: 'ItemLevel', value: 900 },
          ],
        },
        title: { ownedCount: 40, totalCount: 304, titleList: [] },
        daevanion: { boardList: [{ id: 71, name: 'Nezekan', openNodeCount: 5, totalNodeCount: 40, open: 1 }] },
      });
    if (at.pathname === '/api/character/equipment' && q.get('characterId') === armorerAlt[0])
      return json({
        equipment: {
          equipmentList: [
            {
              id: 110830051,
              slotPos: 1,
              slotPosName: 'MainHand',
              name: 'Enraged Kromede Rod',
              grade: 'Unique',
              enchantLevel: 7,
              exceedLevel: 0,
              icon: icon('Icon_Rod.png'),
            },
            {
              id: 210130099,
              slotPos: 3,
              slotPosName: 'Helmet',
              name: 'Vakron Helm',
              grade: 'Legend',
              enchantLevel: 3,
              exceedLevel: 0,
              icon: icon('Icon_Helm.png'),
            },
          ],
          skinList: [],
        },
        petwing: { pet: { name: 'Pagati', level: 1 }, wing: { name: 'Forest Spirit Wings', grade: 'Unique' } },
        skill: {
          skillList: [
            { name: 'Bolt', category: 'Active', skillLevel: 9, needLevel: 1, acquired: 1, equip: 1 },
            { name: 'Shield Bash', category: 'Active', skillLevel: 5, needLevel: 1, acquired: 1, equip: 1 },
          ],
        },
      });
    if (at.pathname === '/api/character/info')
      return json({
        profile: {
          characterName: 'Armorer',
          characterLevel: 45,
          className: 'Chanter',
          pcId: 36,
          raceName: 'Asmodians',
          genderName: 'Female',
          serverName: 'Lumiel',
          combatPower: 107458,
          titleName: 'Golden Glow',
          titleGrade: 'Unique',
          regionName: 'Golden Order',
          profileImage:
            'https://profileimg.plaync.com/game_profile_images/aion2global/images?gameServerKey=2304&charKey=7',
        },
        stat: {
          statList: [
            { type: 'STR', name: 'Might', value: 45, statSecondList: ['Attack increase +4.5%'] },
            { type: 'WIS', name: 'Willpower', value: 8 },
            { type: 'Justice', name: 'Justice [Nezekan]', value: 41 },
            { type: 'ItemLevel', name: 'ItemLevel', value: 1671 },
          ],
        },
        title: {
          ownedCount: 94,
          totalCount: 304,
          titleList: [
            {
              equipCategory: 'Attack',
              name: 'Guardian of Altgard',
              grade: 'Legend',
              ownedCount: 36,
              totalCount: 105,
              equipStatList: [{ desc: 'PvE Damage Boost +3%' }],
              statList: [{ desc: 'PvE Attack +4' }],
            },
          ],
        },
        daevanion: { boardList: [{ id: 71, name: 'Nezekan', openNodeCount: 12, totalNodeCount: 40, open: 1 }] },
      });
    if (at.pathname === '/api/character/equipment')
      return json({
        equipment: {
          equipmentList: [
            {
              id: 210130053,
              slotPos: 5,
              slotPosName: 'Torso',
              name: 'Vakron Breastplate',
              grade: 'Unique',
              enchantLevel: 10,
              exceedLevel: 0,
              icon: icon('Icon_Torso.png'),
            },
            {
              id: 110830051,
              slotPos: 1,
              slotPosName: 'MainHand',
              name: 'Enraged Kromede Rod',
              grade: 'Unique',
              enchantLevel: 15,
              exceedLevel: 3,
              icon: icon('Icon_Rod.png'),
            },
          ],
          skinList: [
            {
              slotPos: 3,
              slotPosName: 'Torso',
              name: 'Howling Dragon (Breastplate)',
              grade: 'Unique',
              icon: icon('Icon_Skin.png'),
            },
          ],
        },
        petwing: {
          pet: { name: 'Pagati', level: 3 },
          wing: { name: 'Forest Spirit Wings', grade: 'Unique', enchantLevel: 0 },
        },
        skill: {
          skillList: [
            {
              name: 'Bolt',
              category: 'Active',
              skillLevel: 13,
              needLevel: 1,
              acquired: 1,
              equip: 1,
              icon: icon('ICON_Bolt.png'),
            },
            { name: 'Absolution', category: 'Dp', skillLevel: 0, needLevel: 22, acquired: 0, equip: 0 },
          ],
        },
      });
    if (at.pathname === '/api/character/equipment/item' && q.get('id') === '110830051')
      return json({
        name: 'Enraged Kromede Rod',
        grade: 'Unique',
        level: 102,
        categoryName: 'Mace',
        type: 'Equip',
        maxEnchantLevel: 15,
        maxExceedEnchantLevel: 5,
        equipLevel: 45,
        magicStoneSlotCount: 2,
        soulBindRate: '63.8',
        mainStats: [{ name: 'Attack', minValue: '315', value: '630', extra: '174' }],
        subStats: [{ name: 'Combat Speed', value: '13%' }],
        magicStoneStat: [{ name: 'Attack', value: '+10', grade: 'Unique', icon: icon('Icon_Stone.png') }],
        sources: ['Crafting'],
      });
    if (at.pathname === '/api/character/daevanion/detail')
      return json({
        nodeList: [
          { row: 1, col: 1, grade: 'Unique', type: 'Stat', open: 1, effectList: [{ desc: 'Combat Speed +1.5%' }] },
          { row: 1, col: 2, grade: 'Rare', type: 'SkillLevel', open: 0, effectList: [{ desc: 'Bolt +1' }] },
          { row: 2, col: 1, grade: 'None', type: 'Start', open: 0, name: 'Nezekan - Start' },
        ],
        openStatEffectList: [{ desc: 'Combat Speed +1.5%' }],
        openSkillEffectList: [],
      });
    // A 1×1 PNG for every icon and the portrait.
    if (at.pathname.startsWith('/assets/') || at.pathname === '/game_profile_images/aion2global/images') {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      return res.end(
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          'base64',
        ),
      );
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise(r => plaync.listen(0, '127.0.0.1', r));
  playncUrl = 'http://127.0.0.1:' + plaync.address().port;
  directory = await mkdtemp(join(tmpdir(), 'odyle-ui-test-'));
  child = spawn(
    resolve('.runtime', process.platform === 'win32' ? 'odyle-test.exe' : 'odyle-test'),
    ['serve', `--http=127.0.0.1:${port}`, '--dir=' + join(directory, 'data'), '--publicDir=' + resolve('dist')],
    {
      stdio: 'ignore',
      env: {
        ...process.env,
        PLAYNC_SEARCH_URL: playncUrl + '/search',
        PLAYNC_ARMORY_URL: playncUrl,
        PLAYNC_IMAGE_URL: playncUrl,
        PLAYNC_ASSETS_URL: playncUrl + '/assets/',
        ODYLE_WINDOWS_RELEASE_URL: 'http://127.0.0.1:9/releases',
        ODYLE_DISCORD_WEBHOOK_BASE: discordUrl,
      },
    },
  );
  // Up to 30 seconds: a busy machine takes a while to start the backend with all its migrations.
  const healthy = () =>
    fetch(url + '/api/health').then(
      r => r.ok,
      () => false,
    );
  let up = await healthy();
  for (let i = 0; i < 300 && !up; i++) {
    await delay(100);
    up = await healthy();
  }
  assert.ok(up, 'The backend failed to start (build it with npm run backend:build)');
  browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
  );
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => {
  await browser?.close();
  discord?.close();
  plaync?.close();
  if (child && child.exitCode === null) {
    const closed = new Promise(r => child.once('exit', r));
    child.kill();
    await closed;
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});
// A summer day and a Christmas day of last year, for the seasonal skin (src/skins.js): before now, so
// the accounts' tokens are good on both.
const lastYear = new Date().getFullYear() - 1,
  summerDay = new Date(lastYear, 6, 1, 12),
  christmasDay = new Date(lastYear, 11, 24, 12);
// The Look button in sight: in the sidebar, or in the top bar on a phone, which has no sidebar.
const lookPlace = (Number(process.env.ODYLE_UI_WIDTH) || 1280) > 900 ? '.sidebar' : '.topbar';
// A browser tab signed in as `auth` (or signed out), in the given language, failing on page errors.
// `at` fixes the browser's clock on a day; the note of the season the browser is in counts as seen,
// so it covers no page, unless `seasonNote` asks for it.
async function open(auth, path = '#/', language = 'en', options = {}) {
  const { at, seasonNote = false, ...contextOptions } = options;
  const context = await browser.newContext({
    viewport: { width: Number(process.env.ODYLE_UI_WIDTH) || 1280, height: 900 },
    acceptDownloads: true,
    locale: language === 'cs' ? 'cs-CZ' : 'en-GB',
    ...contextOptions,
  });
  if (at) await context.clock.setFixedTime(at);
  // The browser has seen this version, so no page says it was updated (the What's new test sets an older one).
  await context.addInitScript(
    ([session, lang, version, season]) => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        if (session) localStorage.setItem('odyle.account', session);
        localStorage.setItem('odyle.language', lang);
        localStorage.setItem('odyle.seenVersion', version);
        if (season) localStorage.setItem('odyle.seasonNote', season);
      }
    },
    [
      auth ? JSON.stringify({ token: auth.token, record: auth.record }) : '',
      language,
      dashboardVersion,
      seasonNote ? '' : seasonOn(at || new Date())?.id || '',
    ],
  );
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.goto(url + '/' + path);
  return { page, errors, close: () => context.close() };
}
const shot = async (page, name) => {
  if (shots) await page.screenshot({ path: join(shots, name + '.png'), fullPage: true });
};
const toast = page => page.locator('#toast.show');
// A room shows each player's characters as a deck with one card in front; the strip of another
// card brings it there (room.js playerGroups). The decks draw once the room's snapshot came, so
// it waits for the card or its strip before asking which one is there: count() does not wait,
// and on a page still loading it found no strip, never clicked and waited 30 s for the card.
async function toFront(page, id) {
  const strip = page.locator(`[data-deck-pick="${id}"]`),
    card = page.locator(`.deck-card[data-deck-card="${id}"]`);
  await strip.or(card).first().waitFor();
  if (await strip.count()) await strip.click();
  await card.waitFor();
}
// A page in the sidebar (wide) or the bottom bar (phones); anything else is in the account menu.
async function navigate(page, action) {
  for (const where of ['.sidebar nav', '.bottom-nav']) {
    const item = page.locator(`${where} [data-action="${action}"]`);
    if (await item.isVisible()) return item.click();
  }
  await page.locator('.account-menu:visible summary').click();
  await page.locator(`.account-menu:visible [data-action="${action}"]`).click();
}

test('the demo workspace shows the party, wishlist, planned runs and a character history', async () => {
  const { page, errors, close } = await open(null, '#/demo');
  try {
    await page.locator('.room-page h1').waitFor();
    assert.equal(await page.locator('.runs .wish-row').count(), 1);
    assert.match(await page.locator('.runs .wish-row').innerText(), /Fire Temple/);
    assert.equal(await page.locator('.wishlist:not(.runs) .wish-row').count(), 3);
    // Frames, patterns and textures lie over the face of the decks that wear them, in that order;
    // the default deck has none.
    const face = name =>
      page
        .locator('.deck', { hasText: name })
        .first()
        .locator('.deck-face')
        .evaluate(el => getComputedStyle(el).backgroundImage);
    assert.match(await face('DaveCZ'), /^none, none, none, linear-gradient/);
    assert.match(await face('Kaelen'), /repeating-linear-gradient\(60deg.*url\("[^"]*\/deck\/grain-light\.svg"\)/);
    assert.match(await face('Lumina'), /radial-gradient\(.*url\("[^"]*\/deck\/mist-dark\.svg"\)/);
    await shot(page, 'demo');
    await page.locator('[data-history="c1"]').click();
    await page.locator('#modal .history-line').waitFor();
    await page.locator('#modal svg').hover({ position: { x: 300, y: 80 } });
    assert.match(await page.locator('#modal .history-tip').innerText(), /Odyle/);
    assert.ok((await page.locator('#modal .history-table tbody tr').count()) > 5);
    await shot(page, 'demo-history');
    await page.keyboard.press('Escape');
    await page.locator('[data-action="room-settings"]').click();
    assert.match(await page.locator('#modal').innerText(), /sample data/);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('owners invite with a link, manage the room and close it only after confirming', async () => {
  const [lead, friend] = await Promise.all([account('UI lead'), account('UI friend')]);
  const owner = await open(lead);
  try {
    const { page } = owner;
    await page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    await page.locator('#create-form [name=name]').fill('UI room');
    await page.locator('#create-form [type=submit]').click();
    await page.locator('#modal .invite-row').first().waitFor();
    // A new room starts with a player link (first) and a viewer link for a day.
    assert.match(await page.locator('#modal .invite-row').first().innerText(), /PLAYER INVITE[\s\S]*No use limit/);
    const link = await page.locator('#modal [data-copied]').first().getAttribute('data-copy');
    assert.match(link, /#\/join\/[A-Z2-9]{12}$/);
    await shot(page, 'invite');
    // The browser remembers the codes it created, so the dialog shows them after a reload.
    await page.reload();
    await page.locator('[data-action="invite"]:visible').first().click();
    assert.equal(await page.locator('#modal [data-copied]').first().getAttribute('data-copy'), link);
    await page.keyboard.press('Escape');

    // A friend who is not signed in opens the link, sees who invited them where, signs in and lands in the room.
    const guest = await open(null, link.slice(link.indexOf('#')));
    try {
      await guest.page.locator('.invite-landing.valid').waitFor();
      assert.match(
        await guest.page.locator('.invite-landing').innerText(),
        /UI lead invited you to UI room[\s\S]*as a player · 1 member/,
      );
      await shot(guest.page, 'invite-landing');
      await guest.page.evaluate(
        session => localStorage.setItem('odyle.account', session),
        JSON.stringify({ token: friend.token, record: friend.record }),
      );
      await guest.page.reload();
      await guest.page.locator('.room-page h1').waitFor();
      await toast(guest.page).filter({ hasText: 'You joined UI room as a player.' }).waitFor();
      assert.match(guest.page.url(), /\/room\/[a-z0-9]+$/);
      assert.equal(await guest.page.locator('[data-action="invite"].button').count(), 0);
      // Only the leader invites; the others are told whom to ask.
      await navigate(guest.page, 'invite');
      assert.match(await guest.page.locator('#modal').innerText(), /Only the leader of UI room, UI lead, can invite/);
      assert.deepEqual(guest.errors, []);
    } finally {
      await guest.close();
    }

    // Revoking a link asks first; Keep it goes back to the links.
    await page.reload();
    await page.locator('[data-action="invite"]:visible').first().click();
    await page.locator('#modal .invite-row').nth(1).waitFor();
    await page.locator('#modal .invite-row').nth(1).locator('[data-revoke-invite]').click();
    assert.match(await page.locator('#modal').innerText(), /Revoke this invite link\?[\s\S]*stops working at once/);
    await page.locator('#modal [data-action="invite"]').click();
    await page.locator('#modal .invite-row').nth(1).locator('[data-revoke-invite]').click();
    await page.locator('#modal [data-confirm-revoke-invite]').click();
    await toast(page).filter({ hasText: 'Invite link revoked.' }).waitFor();
    assert.equal(await page.locator('#modal .invite-row').count(), 1);
    // A new link: a viewer link for 30 minutes that one person can use, with a label.
    await page.locator('#invite-form [name=role]').selectOption('viewer');
    await page.locator('#invite-form [name=expiresIn]').selectOption('1800');
    await page.locator('#invite-form [name=maxUses]').selectOption('1');
    await page.locator('#invite-form [name=label]').fill('Raid night');
    await page.locator('#invite-form [type=submit]').click();
    await toast(page).filter({ hasText: 'Invite link made.' }).waitFor();
    assert.match(
      await page.locator('#modal .invite-row').nth(1).innerText(),
      /VIEWER INVITE · Raid night[\s\S]*1 use left/,
    );
    assert.equal(await page.locator('#invite-form [name=label]').inputValue(), '');
    await shot(page, 'invite-links');
    await page.keyboard.press('Escape');
    // Another browser lists the same links, but only the browser that made a link can copy it.
    const elsewhere = await open(lead, new URL(page.url()).pathname.slice(1));
    try {
      await elsewhere.page.locator('.room-page h1').waitFor();
      await elsewhere.page.locator('[data-action="invite"]:visible').first().click();
      await elsewhere.page.locator('#modal .invite-row').nth(1).waitFor();
      assert.equal(await elsewhere.page.locator('#modal [data-copied]').count(), 0);
      assert.match(
        await elsewhere.page.locator('#modal .invite-row').first().innerText(),
        /shows only in the browser that made it/,
      );
      assert.deepEqual(elsewhere.errors, []);
    } finally {
      await elsewhere.close();
    }

    // Room settings: rename, make the friend a viewer, then hand the room over.
    await page.locator('[data-action="room-settings"]').click();
    await page.locator('#rename-form [name=name]').fill('Renamed UI room');
    await page.locator('#rename-form [type=submit]').click();
    await toast(page).filter({ hasText: 'Room renamed.' }).waitFor();
    // An officer (#43): asked first too, saying what officers can do.
    await page.locator('#modal select[data-role]').selectOption('officer');
    await page.locator('#modal [data-confirm-role]').waitFor();
    assert.match(
      await page.locator('#modal').innerText(),
      /Make UI friend an officer\?[\s\S]*change or cancel any run/,
    );
    await page.locator('#modal [data-confirm-role]').click();
    await toast(page).filter({ hasText: 'Role changed.' }).waitFor();
    assert.equal(await page.locator('#modal select[data-role]').inputValue(), 'officer');
    assert.deepEqual(
      (await request('/api/odyle/rooms', undefined, friend, 'GET')).data.rooms.map(r => r.role),
      ['officer'],
    );
    await page.locator('#modal select[data-role]').selectOption('viewer');
    // A role change asks first.
    await page.locator('#modal [data-confirm-role]').waitFor();
    assert.match(await page.locator('#modal').innerText(), /Make UI friend a viewer\?/);
    await page.locator('#modal [data-confirm-role]').click();
    await toast(page).filter({ hasText: 'Role changed.' }).waitFor();
    assert.equal(await page.locator('#modal select[data-role]').inputValue(), 'viewer');
    await shot(page, 'room-settings');
    await page.locator('#modal [data-action="close-room"]').click();
    assert.match(await page.locator('#modal').innerText(), /^Close Renamed UI room\?[\s\S]*cannot be undone/);
    await page.locator('#modal [data-action="close-dialog"]').last().click();
    assert.equal(
      (await request('/api/odyle/rooms', undefined, lead, 'GET')).data.rooms.length,
      1,
      'cancelled close keeps the room',
    );
    await page.locator('[data-action="room-settings"]').click();
    await page.locator('#modal [data-transfer]').click();
    await page.locator('#modal [data-confirm-transfer]').click();
    await toast(page).filter({ hasText: 'You handed the room over' }).waitFor();
    const rooms = (await request('/api/odyle/rooms', undefined, lead, 'GET')).data.rooms;
    assert.deepEqual(
      rooms.map(r => [r.name, r.role]),
      [['Renamed UI room', 'reporter']],
    );
    // A member leaves only after confirming.
    await page.locator('[data-action="room-settings"]').click();
    await page.locator('#modal [data-action="leave-room"]').click();
    await page.locator('#modal [data-action="confirm-leave"]').click();
    await page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    assert.equal((await request('/api/odyle/rooms', undefined, lead, 'GET')).data.rooms.length, 0);
    assert.deepEqual(owner.errors, []);
  } finally {
    await owner.close();
  }
});

test('an invite link that no longer works says why, and Invitations finds the room to invite to', async () => {
  const [lead, friend] = await Promise.all([account('Link lead'), account('Link friend')]);
  const first = (await request('/api/odyle/create', { name: 'First link room' }, lead)).data;
  await request('/api/odyle/create', { name: 'Second link room' }, lead);
  const expired = first.invites[1].code;
  assert.equal((await request('/__test__/expire-invite', { code: expired })).status, 200);
  // Before signing in, an expired link names its room only.
  const guest = await open(null, '#/join/' + expired);
  try {
    await guest.page.locator('.invite-landing.problem').waitFor();
    assert.match(
      await guest.page.locator('.invite-landing').innerText(),
      /This invite to First link room expired or was used up/,
    );
    assert.doesNotMatch(await guest.page.locator('.invite-landing').innerText(), /Link lead/);
    assert.deepEqual(guest.errors, []);
  } finally {
    await guest.close();
  }
  // Signed in, a link that does not join stays on screen instead of an empty library.
  const { page, errors, close } = await open(friend, '#/join/' + expired);
  try {
    await page.getByRole('heading', { name: 'This invite did not work.' }).waitFor();
    assert.match(page.url(), /#\/join\//);
    assert.match(await page.locator('.invite-landing').innerText(), /First link room expired/);
    await shot(page, 'invite-expired');
    await page.goto(url + '/#/join/ZZZZ-ZZZZ-ZZZZ');
    await page.locator('.invite-landing.problem').filter({ hasText: 'does not work' }).waitFor();
    await page.locator('.invite-page-actions [data-action="library"]').click();
    await page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    // Invitations without a room you lead says what to do instead of a dead end.
    await navigate(page, 'invite');
    await page.locator('#modal').filter({ hasText: 'Create a room first' }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
  // A leader of two rooms picks the room, which opens with its invite links.
  const leader = await open(lead, '#/');
  try {
    await leader.page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    await navigate(leader.page, 'invite');
    await leader.page.locator('#modal [data-invite-room]').first().waitFor();
    assert.match(
      await leader.page.locator('#modal').innerText(),
      /Invite to which room\?[\s\S]*First link room[\s\S]*Second link room|Invite to which room\?[\s\S]*Second link room[\s\S]*First link room/,
    );
    await leader.page.locator('#modal [data-invite-room]').filter({ hasText: 'First link room' }).click();
    await leader.page.locator('#modal .invite-row').first().waitFor();
    assert.equal(await leader.page.locator('.room-page h1').innerText(), 'First link room');
    // The room switch lists both rooms and names the open one.
    assert.match(await leader.page.locator('.room-switch:visible summary').innerText(), /First link room/);
    assert.deepEqual((await leader.page.locator('.room-switch:visible .room-option strong').allTextContents()).sort(), [
      'First link room',
      'Second link room',
    ]);
    assert.match(leader.page.url(), new RegExp('/room/' + first.room.id + '$'));
    assert.deepEqual(leader.errors, []);
  } finally {
    await leader.close();
  }
});

test('rooms plan, change and export runs, and members see each character history', async () => {
  const [lead, mate, stranger] = await Promise.all([account('Run lead'), account('Run mate'), account('Run stranger')]);
  const created = (await request('/api/odyle/create', { name: 'Run room' }, lead)).data,
    roomId = created.room.id;
  assert.equal((await request('/api/odyle/join', { code: created.invites[0].code }, mate)).status, 200);
  const session = (await request('/api/odyle/session', {}, lead)).data;
  const reading = {
    sessionId: session.sessionId,
    characterName: 'Charted',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  const c = (await request('/api/odyle/report', { ...reading, sequence: 1, value: 20 }, lead)).data.character;
  for (const [sequence, value] of [
    [2, 55],
    [3, 30],
  ])
    await request('/api/odyle/report', { ...reading, sequence, value, characterId: c.id }, lead);
  // A newer Windows app sends the game's two numbers and what the change was.
  await request(
    '/api/odyle/report',
    { ...reading, sequence: 4, value: 90, characterId: c.id, base: 60, bonus: 30, kind: 'item', delta: 60 },
    lead,
  );
  await request('/api/odyle/sharing', { roomId, characterId: c.id, enabled: true }, lead);
  // A second character shared here: runs count the best one unless the lead picks another.
  const second = (
    await request('/api/odyle/report', { ...reading, sequence: 5, characterName: 'Second', value: 150 }, lead)
  ).data.character;
  await request('/api/odyle/sharing', { roomId, characterId: second.id, enabled: true }, lead);
  await request('/api/odyle/wishlist', { roomId, dungeon: 'Fire Temple', wanted: true }, lead);
  const { page, errors, close } = await open(lead, '#/room/' + roomId);
  try {
    await page.locator('.room-page h1').waitFor();
    // The card splits the value and says when the natural pool regenerates and is full.
    await toFront(page, c.id);
    assert.equal(await page.locator('.member-card .deck-value').getAttribute('title'), 'natural 60 · items 30');
    assert.match(
      await page.locator('.member-card .energy-clock').innerText(),
      /^\+15 in (\d+h )?(\d+m|under a minute) · full ≈ /,
    );
    await page.locator('[data-plan-wish="Fire Temple"]').click();
    assert.equal(await page.locator('#run-form [name=dungeon]').inputValue(), 'Fire Temple');
    // The start takes only what the server accepts; where a browser ignores the bounds, the form says why before sending.
    const start = page.locator('#run-form [name=startsAt]'),
      sent = [];
    assert.match(await start.getAttribute('min'), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    assert.match(await start.getAttribute('max'), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    page.on('request', r => {
      if (r.url().endsWith('/api/odyle/plan')) sent.push(r.url());
    });
    await start.evaluate(input => {
      input.removeAttribute('max');
      input.value = new Date(Date.now() + 70 * 86400000).toISOString().slice(0, 16);
    });
    await page.locator('#run-form [type=submit]').click();
    assert.match(
      await page.locator('#run-form .form-error[role=alert]').innerText(),
      /from an hour ago up to 60 days ahead/,
    );
    assert.deepEqual(sent, []);
    await start.evaluate(input => {
      input.value = input.defaultValue;
    });
    await page.locator('#run-form [name=note]').fill('Bring potions');
    await page.locator('#run-form [type=submit]').click();
    await page.locator('.runs .wish-row').waitFor();
    assert.match(await page.locator('.runs .wish-row').innerText(), /Fire Temple[\s\S]*Bring potions[\s\S]*You/);
    // The default start is the next full hour, which right before it is under a minute away.
    assert.match(await page.locator('.runs [data-starts]').innerText(), /^(in |starting now)/);
    // The run counts its attendees at its cost: the lead brings their best character, or the one they pick.
    assert.equal(await page.locator('.runs .run-claim').innerText(), '1 of 1 can claim a cube at the start · 40 Odyle');
    // From 15 minutes before the start (here: from :45) the roll call adds each attendee's word.
    assert.match(
      await page.locator('.runs .wish-people .wish-person').innerText(),
      /^You · Second · 3 cubes(\n\(live\)|\s*· (ready|short|not in game))?$/,
    );
    await page.locator('.runs [data-run][data-going="false"]').click();
    await page.locator('.runs .run-nobody').waitFor();
    await page.locator('.runs [data-run][data-going="true"]').click();
    assert.deepEqual(await page.locator('#modal .pick-chips .add-chip').allInnerTexts(), [
      'Charted · 90',
      'Second · 150',
      'Any: my best',
    ]);
    await page.locator('#modal .pick-chips .add-chip', { hasText: 'Charted' }).click();
    await page.locator('.runs .wish-people .wish-person', { hasText: 'Charted' }).waitFor();
    assert.match(
      await page.locator('.runs .wish-people .wish-person').innerText(),
      /^You · Charted · 2 cubes(\n\(live\)|\s*· (ready|short|not in game))?$/,
    );
    assert.match(
      await page.locator('.runs .wish-people .wish-person').getAttribute('title'),
      /^Picked for this run · /,
    );
    // The planner changes the run in a dialog and anyone can put it in their calendar.
    await page.locator('.runs [data-edit-run]').click();
    await page.locator('#run-edit-form [name=note]').fill('Bring food');
    await page.locator('#run-edit-form [type=submit]').click();
    await toast(page).filter({ hasText: 'Run updated.' }).waitFor();
    assert.match(await page.locator('.runs .wish-row').innerText(), /Bring food/);
    const calendar = page.waitForEvent('download');
    await page.locator('.runs [data-calendar-run]').click();
    const ics = await calendar;
    assert.equal(ics.suggestedFilename(), 'odyle-fire-temple.ics');
    // Anyone copies it as a Discord message with Discord timestamps and a link back to the room (#35).
    await page.evaluate(() => {
      window.copied = [];
      navigator.clipboard.writeText = async text => {
        window.copied.push(text);
      };
    });
    await page.locator('.runs [data-copy-run]').click();
    await toast(page).filter({ hasText: 'Copied for Discord: paste it in any channel.' }).waitFor();
    await page.locator('.runs .wish-row').scrollIntoViewIfNeeded();
    await shot(page, 'room-runs');
    const copied = await page.evaluate(() => window.copied);
    assert.equal(copied.length, 1);
    assert.match(
      copied[0],
      /^\*\*Fire Temple\*\* · <t:\d+:F> \(<t:\d+:R>\) · Going \(1(\/\d+)?\): .+ · Bring food · http:\/\/\S+$/,
    );
    const roomLink = copied[0].split(' · ').at(-1);
    assert.ok(roomLink.startsWith(url + '/room/'), roomLink);
    assert.match(roomLink.slice(url.length), /^\/room\/\w+$/);
    await toFront(page, c.id);
    await page.locator(`[data-history="${c.id}"]`).click();
    await page.locator('#modal .history-line').waitFor();
    assert.deepEqual(await page.locator('#modal .history-table tbody td:nth-child(2)').allInnerTexts(), [
      '90',
      '30',
      '55',
      '20',
    ]);
    assert.deepEqual(await page.locator('#modal .history-kind').allInnerTexts(), ['item']);
    await shot(page, 'room-history');
    await page.keyboard.press('Escape');
    // Cancelling a run asks first.
    await page.locator('.runs [data-cancel-run]').click();
    await page.locator('#modal [data-confirm-cancel-run]').click();
    await page.locator('.runs .wish-empty').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
  // Another member reads the history of a character shared in the room; an outsider is sent home.
  const other = await open(mate, '#/room/' + roomId);
  try {
    await other.page.locator('.room-page h1').waitFor();
    await toFront(other.page, c.id);
    await other.page.locator(`[data-history="${c.id}"]`).click();
    await other.page.locator('#modal .history-line').waitFor();
    assert.equal(await other.page.locator('#modal .history-table tbody tr').count(), 4);
    assert.equal(await other.page.locator('.runs [data-edit-run]').count(), 0);
    assert.deepEqual(other.errors, []);
  } finally {
    await other.close();
  }
  const outside = await open(stranger, '#/room/' + roomId);
  try {
    await outside.page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    assert.equal(new URL(outside.page.url()).pathname + new URL(outside.page.url()).hash, '/');
  } finally {
    await outside.close();
  }
});
test('members keep the wishlist together, share characters and viewers only watch', async () => {
  const [lead, mate, watcher] = await Promise.all([
    account('Wish lead'),
    account('Wish mate'),
    account('Wish watcher'),
  ]);
  const created = (await request('/api/odyle/create', { name: 'Wish room' }, lead)).data,
    roomId = created.room.id;
  const mine = (
    await request('/api/odyle/character', { characterName: 'Sharer', server: 'Lumiel', region: 'GLOBAL_EU' }, mate)
  ).data.character;
  // A typed invite code joins too.
  const mates = await open(mate);
  try {
    await mates.page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    await mates.page.locator('#join-form [name=code]').fill(created.invites[0].code.match(/.{4}/g).join(' '));
    await mates.page.locator('#join-form [type=submit]').click();
    await mates.page.locator('.room-page h1').waitFor();
    // Characters join the room from the bar above the party and leave it from their card.
    await mates.page.locator(`.add-chip[data-share="${mine.id}"]`).click();
    await mates.page.locator(`.member-card [data-share="${mine.id}"][data-enabled="false"]`).waitFor();
    // A blank dungeon is stopped in the form, before anything is sent.
    await mates.page.locator('#wish-form [name=dungeon]').fill('   ');
    await mates.page.locator('#wish-form [type=submit]').click();
    assert.match(await mates.page.locator('#wish-form .form-error[role=alert]').innerText(), /Dungeon is required/);
    await mates.page.locator('#wish-form [name=dungeon]').fill('Fire Temple');
    await mates.page.locator('#wish-form [type=submit]').click();
    await mates.page.locator('.wishlist .wish-row').first().waitFor();
    await mates.page.locator(`.member-card [data-share="${mine.id}"]`).click();
    await toast(mates.page).filter({ hasText: 'was removed from this room' }).waitFor();
    // Room sharing on My rooms & characters switches it back on.
    await navigate(mates.page, 'library');
    const chip = mates.page.locator(`.share-chip[data-share="${mine.id}"][data-room-id="${roomId}"]`);
    assert.equal(await chip.getAttribute('aria-pressed'), 'false');
    await chip.click();
    await mates.page.locator(`.share-chip[data-share="${mine.id}"][aria-pressed="true"]`).waitFor();
    assert.deepEqual(mates.errors, []);
  } finally {
    await mates.close();
  }
  const owner = await open(lead, '#/room/' + roomId);
  try {
    await owner.page.locator('[data-wish="Fire Temple"][data-wanted="true"]').click();
    await owner.page.locator('[data-wish="Fire Temple"][data-wanted="false"]').waitFor();
    assert.match(await owner.page.locator('.wishlist .wish-row').first().innerText(), /2 members need it/);
    await owner.page.locator('[data-wish="Fire Temple"][data-wanted="false"]').click();
    await owner.page.locator('[data-wish="Fire Temple"][data-wanted="true"]').waitFor();
    await owner.page.locator('[data-clear-wish="Fire Temple"]').click();
    await owner.page.locator('#modal [data-confirm-clear]').click();
    await owner.page.locator('.wishlist:not(.runs) .wish-empty').waitFor();
    assert.deepEqual(owner.errors, []);
  } finally {
    await owner.close();
  }
  assert.equal((await request('/api/odyle/join', { code: created.invites[1].code }, watcher)).status, 200);
  const viewer = await open(watcher, '#/room/' + roomId);
  try {
    await viewer.page.locator('.room-page h1').waitFor();
    assert.equal(await viewer.page.locator('#wish-form, #run-form').count(), 0);
    assert.match(await viewer.page.locator('.wishlist:not(.runs)').innerText(), /Viewers can see the wishlist/);
    assert.match(await viewer.page.locator('.sharing-bar').innerText(), /Viewers cannot add characters/);
    assert.deepEqual(viewer.errors, []);
  } finally {
    await viewer.close();
  }
});
test('the leader and officers keep the information board, and the owner turns room features off and on', async () => {
  const [lead, officer, watcher] = await Promise.all([
    account('Board lead'),
    account('Board officer'),
    account('Board watcher'),
  ]);
  const created = (await request('/api/odyle/create', { name: 'Board room' }, lead)).data,
    roomId = created.room.id;
  const joined = (await request('/api/odyle/join', { code: created.invites[0].code }, officer)).data;
  assert.equal(
    (await request('/api/odyle/role', { roomId, memberId: joined.membership.id, role: 'officer' }, lead)).status,
    200,
  );
  assert.equal((await request('/api/odyle/join', { code: created.invites[1].code }, watcher)).status, 200);
  await request('/api/odyle/wishlist', { roomId, dungeon: 'Fire Temple', wanted: true }, lead);
  assert.equal(
    (
      await request(
        '/api/odyle/plan',
        { roomId, dungeon: 'Fire Temple', startsAt: new Date(Date.now() + 100 * 60000).toISOString() },
        lead,
      )
    ).status,
    200,
  );
  // An officer writes the empty board; its lines stay and its web address is a link.
  const officers = await open(officer, '#/room/' + roomId);
  try {
    await officers.page.locator('.board-card.empty [data-action="edit-board"]').click();
    await officers.page
      .locator('#board-form textarea')
      .fill('Raid on Wednesday at 20:00\n\nDiscord: https://discord.gg/odyle.');
    await officers.page.locator('#board-form [type=submit]').click();
    await toast(officers.page).filter({ hasText: 'Board saved' }).waitFor();
    assert.equal(await officers.page.locator('.board-text a[href="https://discord.gg/odyle"]').count(), 1);
    assert.match(await officers.page.locator('.board-text').innerText(), /^Raid on Wednesday at 20:00\n\nDiscord:/);
    assert.match(await officers.page.locator('.board-meta').innerText(), /Last edit: You/);
    await shot(officers.page, 'room-board');
    assert.deepEqual(officers.errors, []);
  } finally {
    await officers.close();
  }
  // A viewer reads it, without Edit, and follows what the owner turns off and on.
  const viewer = await open(watcher, '#/room/' + roomId);
  const owner = await open(lead, '#/room/' + roomId);
  try {
    await viewer.page.locator('.board-text').waitFor();
    assert.match(await viewer.page.locator('.board-text').innerText(), /Raid on Wednesday/);
    assert.equal(await viewer.page.locator('[data-action="edit-board"]').count(), 0);
    await owner.page.locator('.runs .wish-row').waitFor();
    await owner.page.locator('[data-action="room-settings"]').click();
    const form = owner.page.locator('#features-form');
    await form.locator('[name=runs]').uncheck();
    await form.locator('[name=wishlist]').uncheck();
    await form.locator('[name=board]').uncheck();
    await form.locator('[type=submit]').click();
    // Turning planned runs off cancels the run, so it asks first.
    assert.match(await owner.page.locator('#modal').innerText(), /1 run planned in this room is cancelled/);
    await owner.page.locator('#modal [data-action="confirm-features"]').click();
    await toast(owner.page).filter({ hasText: '1 planned run was cancelled' }).waitFor();
    assert.equal(await owner.page.locator('#features-form [name=runs]').isChecked(), false);
    await shot(owner.page, 'room-features');
    await owner.page.keyboard.press('Escape');
    for (const p of [owner.page, viewer.page]) {
      await p.locator('.board-card').waitFor({ state: 'detached' });
      assert.equal(await p.locator('.wishlist, .runs').count(), 0);
    }
    // On again: the board and the wishlist come back as they were; the cancelled run does not.
    await owner.page.locator('[data-action="room-settings"]').click();
    await form.locator('[name=runs]').check();
    await form.locator('[name=wishlist]').check();
    await form.locator('[name=board]').check();
    await form.locator('[type=submit]').click();
    // Its own toast: the one before (… 1 planned run was cancelled.) may still show.
    await toast(owner.page)
      .filter({ hasText: /^Room features saved\.$/ })
      .waitFor();
    await owner.page.keyboard.press('Escape');
    for (const p of [owner.page, viewer.page]) {
      await p.locator('.board-text').filter({ hasText: 'Raid on Wednesday' }).waitFor();
      await p.locator('.wishlist:not(.runs) .wish-row').filter({ hasText: 'Fire Temple' }).waitFor();
      assert.equal(await p.locator('.runs .wish-row').count(), 0);
    }
    assert.deepEqual(owner.errors, []);
    assert.deepEqual(viewer.errors, []);
  } finally {
    await owner.close();
    await viewer.close();
  }
});
test('with a dungeon catalog rooms pick dungeons from it and show what a cube costs and how many the party can open', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    lead = await account('Catalog lead');
  const roomId = (await request('/api/odyle/create', { name: 'Catalog room' }, lead)).data.room.id;
  const session = (await request('/api/odyle/session', {}, lead)).data;
  const c = (
    await request(
      '/api/odyle/report',
      {
        sessionId: session.sessionId,
        sequence: 1,
        characterName: 'Priced',
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        value: 170,
        source: 'packet',
        parserVersion: 'test-fixture-v1',
        confirmed: true,
      },
      lead,
    )
  ).data.character;
  await request('/api/odyle/sharing', { roomId, characterId: c.id, enabled: true }, lead);
  // The armory knows its combat power (power.js): Krao Cave asks for more than it has in Hard.
  // Its row comes first and with its gear read, or the scout would read the character from the
  // PLAYNC stand-in, which answers with the Armorer's combat power.
  const records = (path, body, method) => request('/api/collections/' + path, body, operator, method),
    official = 'PricedAAAAAAAAAAAAAAAAAAAA';
  const rank = await records(
    'armory_ranks/records',
    {
      region: 'eu',
      serverId: 2304,
      characterId: official,
      name: 'Priced',
      class: 'Templar',
      level: 50,
      combatPower: 190500,
      itemLevel: 2400,
      checkedAt: new Date().toISOString(),
      builtAt: new Date().toISOString(),
    },
    'POST',
  );
  assert.equal(rank.status, 200);
  assert.equal(
    (await records('characters/records/' + c.id, { officialServerId: 2304, officialId: official }, 'PATCH')).status,
    200,
  );
  // A wish from before the catalog stays on the list.
  await request('/api/odyle/wishlist', { roomId, dungeon: 'Old Cave', wanted: true }, lead);
  const catalog = [
    {
      name: 'Krao Cave',
      cost: 20,
      partySize: 5,
      category: 'Exploration',
      unconfirmed: true,
      modes: [
        { name: 'Normal', combatPower: 180000 },
        { name: 'Hard', combatPower: 220000 },
      ],
    },
    'Fire Temple',
    { name: 'Abyssal Forge: Ludra', cost: 80, partySize: 10, category: 'Sanctuary' },
  ];
  assert.equal((await request('/api/odyle/admin/settings', { catalog }, operator)).status, 200);
  const { page, errors, close } = await open(lead, '#/room/' + roomId);
  try {
    await page.locator('.room-page h1').waitFor();
    // The wishlist picks from the catalog, each dungeon with what a cube of it costs.
    const wish = page.locator('#wish-form select[name=dungeon]');
    assert.deepEqual(await wish.locator('option').allInnerTexts(), [
      'Choose a dungeon you still need to run',
      'Krao Cave · 20 Odyle',
      'Fire Temple · 40 Odyle',
      'Abyssal Forge: Ludra · 80 Odyle',
    ]);
    await wish.selectOption('Abyssal Forge: Ludra');
    await page.locator('#wish-form [type=submit]').click();
    const row = page.locator('.wishlist:not(.runs) .wish-row', { hasText: 'Abyssal Forge: Ludra' });
    await row.waitFor();
    // Priced holds 170 Odyle: two cubes at 80.
    assert.equal(
      await row.locator('.dungeon-facts').innerText(),
      '80 Odyle per cube · 10 players · party can open 2 cubes',
    );
    assert.equal(await wish.locator('option', { hasText: 'Ludra' }).count(), 0);
    // The older wish shows no cost and cannot be planned: runs need a listed dungeon.
    const old = page.locator('.wishlist:not(.runs) .wish-row', { hasText: 'Old Cave' });
    assert.deepEqual(
      [await old.locator('.dungeon-facts').count(), await old.locator('[data-plan-wish]').count()],
      [0, 0],
    );
    // The run form says who meets the combat power of the dungeon picked, where it asks for one.
    const who = page.locator('#run-power');
    assert.equal(await who.isVisible(), false);
    await page.locator('#run-form select[name=dungeon]').selectOption('Krao Cave');
    assert.deepEqual(await who.locator('dt').allInnerTexts(), ['Normal 180,000 1/1', 'Hard 220,000 0/1']);
    assert.deepEqual(await who.locator('dd').allInnerTexts(), ['Priced 190,500', 'nobody in this room yet']);
    // Plan picks the dungeon in the run form's list.
    await row.locator('[data-plan-wish]').click();
    assert.equal(await page.locator('#run-form select[name=dungeon]').inputValue(), 'Abyssal Forge: Ludra');
    assert.equal(await who.isVisible(), false);
    await page.locator('#run-form [type=submit]').click();
    const run = page.locator('.runs .wish-row', { hasText: 'Abyssal Forge: Ludra' });
    await run.waitFor();
    assert.match(await run.locator('.dungeon-facts').innerText(), /party can open 2 cubes/);
    // Changing the run picks from the catalog too.
    await run.locator('[data-edit-run]').click();
    const change = page.locator('#run-edit-form select[name=dungeon]');
    assert.equal(await change.inputValue(), 'Abyssal Forge: Ludra');
    await change.selectOption('Krao Cave');
    await page.locator('#run-edit-form [type=submit]').click();
    const moved = page.locator('.runs .wish-row', { hasText: 'Krao Cave' });
    await moved.waitFor();
    assert.equal(
      await moved.locator('.dungeon-facts').innerText(),
      '20 Odyle per cube (unconfirmed) · 5 players · party can open 8 cubes',
    );
    // The planned run counts its party's characters in each mode, and each one wears its own.
    assert.equal(await moved.locator('.run-power').innerText(), 'Combat power: Normal 180,000 1/1 · Hard 220,000 0/1');
    assert.match(
      await moved.locator('.power-badge.is-met').getAttribute('title'),
      /^Combat power 190,500 · enough for Normal · 29,500 short of Hard 220,000$/,
    );
    await shot(page, 'room-catalog');
    // Without a catalog the forms take any name again.
    assert.equal((await request('/api/odyle/admin/settings', { catalog: [] }, operator)).status, 200);
    await page.reload();
    await page.locator('#wish-form input[name=dungeon][list=wish-suggestions]').waitFor();
    assert.equal(await page.locator('.dungeon-facts').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
    await request('/api/odyle/admin/settings', { catalog: [] }, operator);
    // The top players and the scout's list are as the tests after this one expect them.
    await fetch(url + '/api/collections/armory_ranks/records/' + rank.data.id, {
      method: 'DELETE',
      headers: { Authorization: operator.token },
    });
  }
});

test('a room follows heartbeats and readings as they arrive, without fetching the room again', async () => {
  const [lead, reader] = await Promise.all([account('Live lead'), account('Live reader')]);
  const created = (await request('/api/odyle/create', { name: 'Live room' }, lead)).data;
  assert.equal((await request('/api/odyle/join', { code: created.invites[0].code }, reader)).status, 200);
  const session = (await request('/api/odyle/session', {}, reader)).data;
  const reading = {
    sessionId: session.sessionId,
    characterName: 'Pulse',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  const c = (await request('/api/odyle/report', { ...reading, sequence: 1, value: 120 }, reader)).data.character;
  assert.equal(
    (await request('/api/odyle/sharing', { roomId: created.room.id, characterId: c.id, enabled: true }, reader)).status,
    200,
  );
  // The reader went quiet a minute ago.
  assert.equal((await request('/__test__/age-seen', { id: c.id, seconds: 60 })).status, 200);
  // The room news of the join and the sharing is out before the page subscribes (see below).
  await delay(1000);
  const { page, errors, close } = await open(lead, '#/room/' + created.room.id);
  try {
    const card = page.locator('.member-card', { hasText: 'Pulse' });
    await page.locator('.member-card.state-offline, .member-card.state-stale', { hasText: 'Pulse' }).waitFor();
    // Nobody is live: the card says why, and the summary keeps the last known party apart.
    assert.match(
      await card.locator('.deck-status').getAttribute('title'),
      /^The reader has not been heard from for \d+s$|^Last in game /,
    );
    const summary = page.locator('.party-explain');
    assert.equal(
      await summary.locator('.party-line.coverage').innerText(),
      'Not counted: Live reader, Live lead (no character shared)',
    );
    assert.match(
      await summary.locator('.party-line.coverage').getAttribute('title'),
      /^Live reader: last in game \d+[sm] ago\nLive lead: no character shared$/,
    );
    const liveMetric = summary.locator('.metric').filter({ has: page.locator('.metric-label', { hasText: /^Live$/ }) });
    assert.match(await liveMetric.innerText(), /^Live\n0\s*\/ 2\nplayers in game$/i);
    assert.match(
      await summary.innerText(),
      /Last known: 3 cubes · lowest Live reader · Pulse 120 · values from \d+s ago · 1 of 2 players have a saved value\n?Not live: it does not count toward the party cubes\./,
    );
    assert.equal(await page.locator('.member-card').count(), 1, 'a member without a shared character has no card');
    const fetched = [];
    page.on('request', r => {
      if (r.url().includes('/api/odyle/snapshot/')) fetched.push(r.url());
    });
    // Its next heartbeat makes it live again and a reading changes its value: both are pushed.
    assert.equal(
      (await request('/api/odyle/heartbeat', { sessionId: session.sessionId, characterId: c.id }, reader)).status,
      200,
    );
    await page.locator('.member-card.state-live', { hasText: 'Pulse' }).waitFor({ timeout: 8000 });
    // Live: it counts for its player, and the summary says who is still missing.
    assert.equal(await card.locator('.counts-for').getAttribute('title'), 'Counts for Live reader');
    assert.equal(
      await page.locator('.party-explain .party-line.coverage').innerText(),
      'Not counted: Live lead (no character shared)',
    );
    assert.match(await liveMetric.innerText(), /^Live\n1\s*\/ 2\n/i);
    await page.locator('[data-action="live-only"][aria-pressed="false"]').click();
    await page.locator('[data-action="live-only"][aria-pressed="true"]').waitFor();
    assert.equal(await page.locator('.member-card').count(), 1);
    await page.locator('[data-action="live-only"]').click();
    assert.equal(
      (await request('/api/odyle/report', { ...reading, sequence: 2, value: 150, characterId: c.id }, reader)).status,
      200,
    );
    await card.locator('.deck-value', { hasText: '150' }).waitFor({ timeout: 5000 });
    assert.deepEqual(fetched, []);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('new characters reach the rooms that ask for them, and a prompt offers the others', async () => {
  const player = await account('Alt player');
  // A room name is any text, markup included: it shows as text everywhere, the prompt's chips too.
  const hostile = '<img src=x onerror="window.injected=1">Other room';
  const auto = (await request('/api/odyle/create', { name: 'Auto room' }, player)).data.room.id,
    other = (await request('/api/odyle/create', { name: hostile }, player)).data.room.id;
  const session = (await request('/api/odyle/session', {}, player)).data;
  const reading = {
    sessionId: session.sessionId,
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  assert.equal(
    (await request('/api/odyle/report', { ...reading, sequence: 1, characterName: 'Main', value: 100 }, player)).status,
    200,
  );
  const { page, errors, close } = await open(player, '#/');
  try {
    const chip = page.locator(`.share-new-row [data-share-new="${auto}"]`);
    await chip.click();
    await toast(page).filter({ hasText: 'New characters you save will be shared in Auto room.' }).waitFor();
    assert.equal(await page.locator(`.share-new-row [data-share-new="${auto}"]`).getAttribute('aria-pressed'), 'true');
    // The reader saves a new character: it is in Auto room at once, and the page offers Other room.
    assert.equal(
      (await request('/api/odyle/report', { ...reading, sequence: 2, characterName: 'Fresh alt', value: 60 }, player))
        .status,
      200,
    );
    await page.locator('#modal', { hasText: 'New character Fresh alt saved' }).waitFor({ timeout: 8000 });
    assert.deepEqual(await page.locator('#modal [data-prompt-share]').allInnerTexts(), [hostile]);
    assert.equal(await page.locator('#modal [data-prompt-share]').getAttribute('data-room-id'), other);
    await page.locator('#modal [data-prompt-share]').click();
    await page.locator('#modal [data-prompt-share][aria-pressed="true"]').waitFor();
    assert.deepEqual(await page.locator('#modal [data-prompt-share]').allInnerTexts(), [hostile]);
    assert.equal(await page.locator('#modal [data-prompt-share] img').count(), 0);
    assert.equal(await page.evaluate(() => window.injected), undefined);
    const listed = (await request('/api/odyle/rooms', undefined, player, 'GET')).data.rooms,
      fresh = (
        await request(
          '/api/collections/characters/records?filter=' + encodeURIComponent("characterName='Fresh alt'"),
          undefined,
          player,
          'GET',
        )
      ).data.items[0];
    assert.deepEqual(listed.map(r => [r.name, r.shareNew, r.sharedCharacters.includes(fresh.id)]).sort(), [
      [hostile, false, true],
      ['Auto room', true, true],
    ]);
    await shot(page, 'new-character-prompt');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
// News on the account's topic can come while the page still fetches the saved characters (a
// reader's reading as the page opens). The fetch then lists every saved character, which the page
// did not know yet: none of them is new, so no dialog offers one to the rooms.
test('news that comes before the page lists the characters offers none of them as new', async () => {
  const player = await account('Early news player');
  await request('/api/odyle/create', { name: 'Early room' }, player);
  const session = (await request('/api/odyle/session', {}, player)).data;
  const reading = {
    sessionId: session.sessionId,
    characterName: 'Early',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  const report = (sequence, value) =>
    request('/api/odyle/report', { ...reading, sequence, value, base: value, bonus: 0, kind: 'snapshot' }, player);
  assert.equal((await report(1, 900)).status, 200);
  const { page, errors, close } = await open(player, '#/timers');
  try {
    await page.locator('.timer-card').first().waitFor();
    // The saved characters are held back until the news has come.
    let release;
    const held = new Promise(resolve => (release = resolve));
    await page.route(/\/api\/collections\/characters\/records/, async route => {
      await held;
      await route.continue();
    });
    const subscribed = page
      .waitForResponse(r => r.url().includes('/api/realtime') && r.request().method() === 'POST', { timeout: 5000 })
      .catch(() => null);
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await subscribed;
    assert.equal((await report(2, 800)).status, 200);
    // The news goes out 150 ms after the reading.
    await delay(1000);
    release();
    await page.locator('.personal-characters .member-card', { hasText: 'Early' }).waitFor();
    await delay(1000);
    assert.equal(await page.locator('#modal[open]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('a character without Odyle yet says so, a wish says how long it is wanted, and the history pages through its changes', async () => {
  const lead = await account('Seed keeper'),
    roomId = (await request('/api/odyle/create', { name: 'Seed room' }, lead)).data.room.id;
  const session = (await request('/api/odyle/session', {}, lead)).data;
  // The Windows app saved a newcomer and read a snapshot of it without the Odyle record.
  const sprout = (
    await request('/api/odyle/character', { characterName: 'Sprout', server: 'Lumiel', region: 'GLOBAL_EU' }, lead)
  ).data.character;
  assert.equal(
    (await request('/api/odyle/no-odyle', { characterId: sprout.id }, lead)).data.character.odyleLocked,
    true,
  );
  // A veteran with more changes than a page of the dialog lists.
  const reading = {
    sessionId: session.sessionId,
    characterName: 'Veteran',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  const veteran = (await request('/api/odyle/report', { ...reading, sequence: 1, value: 100 }, lead)).data.character;
  for (let i = 2; i <= 20; i++)
    await request('/api/odyle/report', { ...reading, sequence: i, value: 100 + i * 5, characterId: veteran.id }, lead);
  for (const c of [sprout, veteran])
    assert.equal((await request('/api/odyle/sharing', { roomId, characterId: c.id, enabled: true }, lead)).status, 200);
  await request('/api/odyle/wishlist', { roomId, dungeon: 'Fire Temple', wanted: true }, lead);
  const { page, errors, close } = await open(lead, '#/room/' + roomId);
  try {
    // Sprout lies under the live Veteran in the lead's deck: its card top brings it to the front.
    await toFront(page, sprout.id);
    const row = page.locator('.member-card', { hasText: 'Sprout' });
    assert.match(await row.innerText(), /No Odyle yet · it unlocks at level 22/);
    assert.match(await page.locator('.wishlist:not(.runs) .wish-row').innerText(), /1 member needs it · added today/);
    await toFront(page, veteran.id);
    await page.locator('.member-card', { hasText: 'Veteran' }).locator('[data-history]').click();
    await page.locator('#modal .history-table').waitFor();
    const rows = page.locator('#modal .history-table tbody tr:not(.pager-filler)'),
      pager = page.locator('#modal .history-changes .pager');
    assert.equal(await rows.count(), 15);
    assert.equal(await pager.locator('.pager-at').innerText(), 'Page 1 of 2');
    assert.equal(await page.locator('#modal .history-changes .modal-count').innerText(), '20');
    // The older page keeps the table's height, and the focus stays on the pager.
    const height = (await page.locator('#modal .history-table').boundingBox()).height;
    await pager.locator('.pager-step.older:not(.edge)').click();
    await pager.locator('.pager-at', { hasText: 'Page 2 of 2' }).waitFor();
    assert.equal(await rows.count(), 5);
    assert.equal(await rows.first().locator('td').nth(1).innerText(), '125');
    assert.ok(
      Math.abs((await page.locator('#modal .history-table').boundingBox()).height - height) < 2,
      'a short page keeps the height',
    );
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'pager-at');
    await pager.locator('.pager-step.newer.edge').click();
    await pager.locator('.pager-at', { hasText: 'Page 1 of 2' }).waitFor();
    // A shorter period, up to the 30 days the server keeps.
    assert.deepEqual(await page.locator('#modal [data-history-days]').allInnerTexts(), ['7 days', '30 days']);
    await page.locator('#modal [data-history-days="7"]').click();
    await page.locator('#modal [data-history-days="7"][aria-pressed="true"]').waitFor();
    assert.match(await page.locator('#modal .history-about').innerText(), /Every change in the last 7 days/);
    // Only the body scrolls: the title and the close button stay in view.
    await page.setViewportSize({ width: page.viewportSize().width, height: 420 });
    await page.locator('#modal .modal-body').evaluate(body => body.scrollTo(0, body.scrollHeight));
    assert.ok(await page.locator('#modal .modal-body').evaluate(body => body.scrollTop > 0), 'the body scrolls');
    assert.ok(
      (await page.locator('#modal [data-action="close-dialog"]').boundingBox()).y > 0,
      'the close button stays in view',
    );
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('a started run is planned again next week, then marked done, which clears the wishlist', async () => {
  const lead = await account('Wrap lead'),
    roomId = (await request('/api/odyle/create', { name: 'Wrap room' }, lead)).data.room.id;
  await request('/api/odyle/wishlist', { roomId, dungeon: 'Fire Temple', wanted: true }, lead);
  assert.equal(
    (
      await request(
        '/api/odyle/plan',
        { roomId, dungeon: 'Fire Temple', startsAt: new Date(Date.now() - 30 * 60000).toISOString(), note: 'Weekly' },
        lead,
      )
    ).status,
    200,
  );
  const { page, errors, close } = await open(lead, '#/room/' + roomId);
  try {
    const started = page.locator('.runs .wish-row', { has: page.locator('[data-run-done]') });
    await started.waitFor();
    assert.match(await started.innerText(), /Fire Temple[\s\S]*Done[\s\S]*Plan again next week[\s\S]*Didn’t happen/);
    await started.locator('[data-run-again]').click();
    await toast(page).filter({ hasText: 'Fire Temple is planned again for' }).waitFor();
    assert.equal(await page.locator('.runs .wish-row').count(), 2);
    assert.match(await page.locator('.runs .wish-row').nth(1).innerText(), /Weekly/);
    await started.locator('[data-run-done]').click();
    await toast(page).filter({ hasText: 'Fire Temple done: it left the wishlist of everyone who went.' }).waitFor();
    await page.locator('.wishlist:not(.runs) .wish-empty').waitFor();
    assert.equal(await page.locator('.runs .wish-row').count(), 1, 'the run next week stays');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('Run now asks first, calls the players who can come now and waits half an hour before another call', async () => {
  const [lead, mate, idle] = await Promise.all([account('Call lead'), account('Call mate'), account('Call idle')]);
  const created = (await request('/api/odyle/create', { name: 'Call room' }, lead)).data,
    roomId = created.room.id;
  for (const who of [mate, idle])
    assert.equal((await request('/api/odyle/join', { code: created.invites[0].code }, who)).status, 200);
  // The mate plays now and shares a character here; the idle member shares nothing.
  const session = (await request('/api/odyle/session', {}, mate)).data;
  const c = (
    await request(
      '/api/odyle/report',
      {
        sessionId: session.sessionId,
        sequence: 1,
        characterName: 'Caller',
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        source: 'packet',
        parserVersion: 'test-fixture-v1',
        confirmed: true,
        value: 120,
      },
      mate,
    )
  ).data.character;
  await request('/api/odyle/sharing', { roomId, characterId: c.id, enabled: true }, mate);
  const { page, errors, close } = await open(lead, '#/room/' + roomId);
  try {
    await page.locator('#run-form [name=dungeon]').fill('Fire Temple');
    await page.locator('#run-form [data-call-run]').click();
    assert.match(
      await page.locator('#modal').innerText(),
      /Call the party to Fire Temple\?[\s\S]*about 10 minutes\. The 1 player who plays now or holds a cube is told/,
    );
    await page.locator('#modal [data-confirm-call]').click();
    await toast(page).filter({ hasText: 'The party is called: 1 player can come now.' }).waitFor();
    const row = page.locator('.runs .wish-row');
    assert.match(await row.innerText(), /in (9|10)m[\s\S]*Fire Temple[\s\S]*Called: Call mate · 2 have not answered/);
    assert.equal(await page.locator('#run-form [data-call-run]').isDisabled(), true, 'one call per half hour');
    assert.equal((await request('/api/odyle/plan', { roomId, dungeon: 'Ice Temple', call: true }, mate)).status, 400);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('the armory looks a character up for anyone, waits for PLAYNC and opens from character cards', async () => {
  const { page, errors, close } = await open(null, '#/');
  try {
    // An old hash link opens its page under its path.
    await page.goto(url + '/#/privacy');
    await page.waitForURL(url + '/privacy');
    await page.locator('.privacy-page, main').first().waitFor();
    assert.equal(await page.title(), 'Privacy · Odyle');
    await page.goto(url + '/');
    await page.locator('.welcome [data-action="armory"]').click();
    await page.getByRole('heading', { name: 'Look up a character' }).waitFor();
    await page.locator('#armory-form select[name="region"]').selectOption('GLOBAL_EU');
    await page.locator('#armory-form select[name="server"]').selectOption('Lumiel');
    await page.locator('#armory-form input[name="name"]').fill('Armorer');
    await page.locator('#armory-form [type="submit"]').click();
    // The one character of that very name opens. Nobody looked it up before, so the page
    // waits for PLAYNC and fills in by itself.
    await page.waitForURL(/\/armory\/eu\/2304\/QXJtb3JlcklkMDAwMDAwMDAwMDAwMDAwMDAwMDA=$/);
    await page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor({ timeout: 15000 });
    assert.match(await page.locator('.armory-power').innerText(), /107,458[\s\S]*1,671/);
    // The paper doll: the four items PLAYNC lists, with their icons and the portrait from the Odyle server.
    const items = page.locator('.armory-gear-slot[tabindex]');
    assert.equal(await items.count(), 4);
    assert.match(
      await items.first().locator('.armory-gear-text').innerText(),
      /Main hand · Mace\s+Enraged Kromede Rod\s+item level 102\s+\+15\/15\s+✦3\/5\s+◈1/i,
    );
    // The gear summary above the doll, and where the stats come from below it: the rod's attack as
    // its range plus the enchantment, and its manastone.
    assert.match(await page.locator('.gear-summary').innerText(), /Average enchantment\s+\+15[\s\S]*Stones\s+1 \/ 2/i);
    const attack = await page.locator('.stat-sources tr', { hasText: 'Attack' }).first().innerText();
    assert.ok(/489–804/.test(attack) && /499–814/.test(attack), attack);
    assert.match(await items.last().innerText(), /Pet\s+Pagati/i);
    assert.match(await page.locator('.armory-stats').first().innerText(), /Might\s+45\s+Attack increase \+4.5%/);
    assert.match(await page.locator('.armory-status').innerText(), /^Data from PLAYNC \d+s ago$/);
    // The profile has its own address, named for search engines and link previews before the
    // dashboard runs, and the tab keeps the same title.
    const served = await (await fetch(page.url())).text();
    assert.match(
      served,
      /<title>Armorer · Level 45 Chanter on Lumiel · Odyle Armory<\/title><meta name="description" content="Armorer is a level 45 Asmodian Chanter on Lumiel \(Europe\), legion Golden Order with 107,458 combat power, item level 1,671\./,
    );
    assert.match(served, /<base href="..\/..\/..\/"><meta name="odyle-routes" content="paths">/);
    assert.match(
      served,
      /<meta property="og:image" content="..\/..\/..\/api\/odyle\/armory-images\/[^"]+\.(png|jpg|webp)">/,
    );
    assert.equal(await page.title(), 'Armorer · Level 45 Chanter on Lumiel · Odyle Armory');
    const loaded = await page.evaluate(() =>
      [...document.querySelectorAll('.armory-portrait img, .armory-gear-slot > .armory-icon img')].map(img => [
        new URL(img.src).pathname,
        img.complete && img.naturalWidth > 0,
      ]),
    );
    assert.ok(
      loaded.length === 3 && loaded.every(([path, ok]) => path.startsWith('/api/odyle/armory-images/') && ok),
      JSON.stringify(loaded),
    );
    // An item's card shows on hover, with its stats and stones.
    const tip = items.first().locator('.armory-tip');
    assert.equal(await tip.isVisible(), false);
    await items.first().hover();
    assert.match(
      await tip.innerText(),
      /\+15 Enraged Kromede Rod[\s\S]*Properties\s+Attack\s+315 ~ 630 \(\+174\)[\s\S]*Manastone engraving\s+Attack \+10\s+Empty slot/i,
    );
    await shot(page, 'armory-profile');
    // It closes once the pointer leaves (on phones it covers the lower part of the screen).
    await page.mouse.move(1, 1);
    await tip.waitFor({ state: 'hidden' });
    // The other tabs show what was fetched, each at its own address.
    // The scout may have read another Chanter by now, so the comparison lists up to two.
    for (const [tab, ready, text] of [
      ['Skills', '.armory-skill', /Bolt/],
      ['Daevanion', '.armory-node.is-open', /Combat Speed \+1.5%/],
      ['Titles', '.armory-title-card', /Guardian of Altgard/],
      ['Appearance', '.armory-gear-slot', /Howling Dragon/],
      ['Upgrade', '.armory-tab .armory-note', /too few Chanter characters to compare with yet \([0-2] of 3\)/],
    ]) {
      await page.locator('.armory-tabs a', { hasText: tab }).click();
      await page.waitForURL(new RegExp(`/${tab.toLowerCase()}$`));
      await page.locator(ready).first().waitFor();
      assert.match(await page.locator('.armory-tab').innerText(), text);
      await shot(page, 'armory-' + tab.toLowerCase());
      // Each Daevanion node shows what it gives and opens its card on a press or focus; the
      // arrow keys move between nodes, the board being one stop of the Tab key.
      if (tab === 'Daevanion') {
        const nodes = page.locator('.armory-node');
        assert.deepEqual(
          await nodes.evaluateAll(list => list.map(n => [n.tabIndex, n.querySelector('.armory-node-face').innerText])),
          [
            [0, 'SPD\n+1.5%'],
            [-1, '+1'],
            [-1, ''],
          ],
        );
        await nodes.first().click();
        assert.match(await nodes.first().locator('.armory-tip').innerText(), /Combat Speed \+1.5%\s+Unique · Open/);
        await page.keyboard.press('ArrowRight');
        assert.equal(await nodes.nth(1).evaluate(n => n === document.activeElement && n.tabIndex), 0);
        assert.match(
          await nodes.nth(1).locator('.armory-tip').innerText(),
          /Bolt \+1\s+Rare · Closed[\s\S]*Skill level\s+13/,
        );
        // Escape closes it (on phones the card covers the lower part of the screen, under the pointer).
        await page.keyboard.press('Escape');
        await page.mouse.move(1, 1);
        await nodes.nth(1).locator('.armory-tip').waitFor({ state: 'hidden' });
        assert.equal(await nodes.nth(1).evaluate(n => n === document.activeElement), false);
      }
    }
    // The Upgrade tab compares with the next step until the strongest are chosen, which this
    // browser remembers.
    const group = key => page.locator(`[data-armory-upgrade-group="${key}"]`);
    assert.equal(await group('next').getAttribute('aria-pressed'), 'true');
    await group('top').click();
    await page.locator('[data-armory-upgrade-group="top"][aria-pressed="true"]').waitFor();
    await page.reload();
    await page.locator('[data-armory-upgrade-group="top"][aria-pressed="true"]').waitFor();
    await group('next').click();
    await page.locator('[data-armory-upgrade-group="next"][aria-pressed="true"]').waitFor();
    await page.locator('.armory-tabs a', { hasText: 'Gear & stats' }).click();
    await page.waitForURL(/QXJtb3JlcklkMDAwMDAwMDAwMDAwMDAwMDAwMDA=$/);
    await items.first().waitFor();
    // Progress (armoryhistory.js): the first reading starts the character's history.
    assert.match(
      await page.locator('.armory-growth').innerText(),
      /Progress\s+(1 day kept since .+\s+)?The history of this character starts with this reading\./,
    );
    assert.equal(await page.locator('.armory-power-change').count(), 0);
    await shot(page, 'armory-progress-new');
    // With six weeks kept, the hero says the change and the panel shows tiles, two charts on one
    // time axis and every day as a table.
    await seedHistory(armorer[0]);
    await page.reload();
    await page.locator('.growth-chart').waitFor();
    assert.match(await page.locator('.armory-power-change').innerText(), /^\+\d+\.\d % in 30 days$/);
    assert.match(await page.locator('.armory-growth .section-heading').innerText(), /Progress\s+15 days kept since/);
    assert.match(
      await page.locator('.growth-tiles').innerText(),
      /Combat power, last 30 days\s+\+[\d,]+ CP\s+\+\d+\.\d %\s+Item level since .+\s+\+\d+\s+1,600 → 1,671\s+Highest combat power\s+107,458/i,
    );
    assert.match(
      await page.locator('.growth-chart').getAttribute('aria-label'),
      /^Combat power from 95,000 on .+ to 107,458 on .+; item level from 1,600 to 1,671\./,
    );
    assert.equal(await page.locator('.growth-plot').count(), 2);
    // The arrow keys read each day: Home is the first, the tooltip lists both measures.
    const readout = page.locator('.growth-tip');
    await page.locator('.growth-chart').focus();
    assert.match(await readout.innerText(), /107,458\s+Combat power\s+1,671\s+Item level/);
    await page.keyboard.press('Home');
    assert.match(await readout.innerText(), /95,000\s+Combat power\s+1,600\s+Item level/);
    await page.keyboard.press('ArrowRight');
    assert.match(await readout.innerText(), /1,605\s+Item level/);
    // The pointer picks the nearest day too.
    const box = await page.locator('.is-power .growth-area').boundingBox();
    await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2);
    assert.match(await readout.innerText(), /107,458/);
    await page.locator('.growth-table summary').click();
    assert.equal(await page.locator('.growth-table tbody tr').count(), 15);
    await page.locator('.growth-table summary').click();
    await page.mouse.move(1, 1);
    await page.locator('.growth-chart').blur();
    await shot(page, 'armory-progress');
    // The top players by class: the first class, then the Chanters, where the looked-up character is.
    await page.locator('.armory-back').click();
    await page.locator('.heading-actions a', { hasText: 'Top players by class' }).click();
    await page.waitForURL(/\/armory\/top$/);
    await page.locator('.top-classes a[aria-current="page"]', { hasText: 'Gladiator' }).waitFor();
    // No class is cut off at the edge of the page, whatever its width.
    const size = page.viewportSize();
    for (const width of [1366, 1024, size.width]) {
      await page.setViewportSize({ width, height: size.height });
      assert.deepEqual(
        await page
          .locator('.top-classes')
          .evaluate(nav =>
            [...nav.querySelectorAll('a')]
              .filter(a => a.getBoundingClientRect().right > nav.getBoundingClientRect().right + 1)
              .map(a => a.textContent),
          ),
        [],
      );
    }
    await page.locator('.top-classes a', { hasText: 'Chanter' }).click();
    await page.waitForURL(/\/armory\/top\/Chanter$/);
    await page.locator('.top-list').waitFor();
    assert.match(
      await page.locator('.top-list li').first().innerText(),
      /1\s+AR\s+Armorer\s+Lumiel · Europe · Level 45\s+107,458 CP\s+item level 1,671/,
    );
    assert.equal(await page.title(), 'Strongest Chanter characters of AION 2 Global · Odyle Armory');
    await shot(page, 'armory-top');
    // Back to the search, which keeps the region and server; a name PLAYNC does not list.
    await page.locator('.armory-back').click();
    assert.equal(await page.locator('#armory-form select[name="server"]').inputValue(), 'Lumiel');
    await page.locator('#armory-form input[name="name"]').fill('Nobody');
    await page.locator('#armory-form [type="submit"]').click();
    await page
      .locator('.armory-empty', { hasText: 'PLAYNC lists no character of that name on this server.' })
      .waitFor();
    await shot(page, 'armory-search');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
  // A character card shows its class and level from PLAYNC's search, and links its own profile (#25).
  const player = await account('Armory player');
  const created = (await request('/api/odyle/create', { name: 'Armory room' }, player)).data;
  const session = (await request('/api/odyle/session', {}, player)).data;
  const c = (
    await request(
      '/api/odyle/report',
      {
        sessionId: session.sessionId,
        characterName: 'Armorer',
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        source: 'packet',
        parserVersion: 'test-fixture-v1',
        confirmed: true,
        sequence: 1,
        value: 120,
      },
      player,
    )
  ).data.character;
  assert.equal(
    (await request('/api/odyle/sharing', { roomId: created.room.id, characterId: c.id, enabled: true }, player)).status,
    200,
  );
  const room = await open(player, '#/room/' + created.room.id);
  try {
    await room.page
      .locator('.member-card', { hasText: 'Armorer' })
      .locator('.member-meta', { hasText: 'Chanter · Lv 45' })
      .waitFor({ timeout: 15000 });
    await shot(room.page, 'armory-card');
    const link = room.page
      .locator('.member-card', { hasText: 'Armorer' })
      .locator('a.card-link', { hasText: 'Armory' });
    assert.equal(await link.getAttribute('href'), './armory/eu/2304/' + armorer[0]);
    await link.click();
    await room.page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor();
    assert.match(await room.page.locator('.armory-status').innerText(), /^Data from PLAYNC \d+[sm] ago$/);
    assert.deepEqual(room.errors, []);
  } finally {
    await room.close();
  }
});

// Accessibility of the calculator's page (axe: serious and critical issues only).
const calcAxe = async page => {
  const result = await new AxeBuilder({ page })
    .include('[data-calc-root]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return result.violations
    .filter(v => ['serious', 'critical'].includes(v.impact))
    .map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', '));
};
const perCastOf = async headline =>
  Number((await headline.locator('dd strong').first().innerText()).replace(/[^\d.]/g, ''));

test('the calculator page adds a character of your own, works from its character window and opens every section', async () => {
  const { page, errors, close } = await open(null, '#/calculator');
  try {
    await page.waitForURL(url + '/calculator');
    assert.equal(await page.title(), 'AION 2 damage calculator · Odyle');
    // Without a character yet: the two ways to add one.
    await page.locator('#calc-new').waitFor();
    await page.locator('#calc-find select[name="region"]').waitFor({ timeout: 15000 });
    assert.equal(await page.locator('.sidebar a.nav-item[data-action="calculator"][aria-current="page"]').count(), 1);
    assert.deepEqual(await calcAxe(page), [], 'start');
    await shot(page, 'calculator-start');
    await page.locator('#calc-new input[name="name"]').fill('Tester');
    await page.locator('#calc-new select[name="class"]').selectOption('Gladiator');
    await page.locator('#calc-new input[name="level"]').fill('45');
    await page.locator('#calc-new [type="submit"]').click();
    // The new character opens at its character window.
    await page.locator('.calc-tabs [data-calc-section="window"][aria-current="page"]').waitFor();
    for (const [field, value] of [
      ['weaponMin', '900'],
      ['weaponMax', '1100'],
      ['attackIncrease', '5'],
      ['attack', '2100'],
      ['critical', '800'],
      ['accuracy', '1500'],
    ])
      await page.locator(`[data-calc-field="win.${field}"]`).fill(value);
    await page.locator('[data-calc-field="win.accuracy"]').press('Tab');
    const section = page.locator('#calc-section');
    // 2100 / 1.05 − (900 + 1100) / 2: the Attack without the weapon's roll and the increase.
    await section.filter({ hasText: /other Attack 1,000/ }).waitFor();
    const headline = page.locator('.calc-headline');
    await page.waitForFunction(
      sel => /\d/.test(document.querySelector(sel)?.innerText || ''),
      '.calc-headline dd strong',
    );
    assert.ok((await perCastOf(headline)) > 0);
    assert.equal(await page.locator('.calc-window-field.is-typed').count(), 6);
    assert.deepEqual(await calcAxe(page), [], 'window');
    await shot(page, 'calculator-window');
    for (const [key, text] of [
      ['stats', /Loadouts[\s\S]*Stats/],
      ['damage', /One hit, stage by stage[\s\S]*Expected damage[\s\S]*Simulation/],
      ['boss', /Boss database/],
      ['party', /Party members[\s\S]*Stacking rules of the game/],
      ['rotation', /Skills by priority[\s\S]*Fight/],
      ['optimizer', /What one more step adds/],
      ['formulas', /Formula reference[\s\S]*How the damage modifiers stack/],
      ['data', /Export and import[\s\S]*Checks against the game/],
      ['overview', /Build[\s\S]*Best upgrades now/],
    ]) {
      await page.locator(`.calc-tabs [data-calc-section="${key}"]`).click();
      await page.locator(`.calc-tabs [data-calc-section="${key}"][aria-current="page"]`).waitFor();
      await section.filter({ hasText: text }).waitFor({ timeout: 15000 });
      assert.deepEqual(await calcAxe(page), [], key);
      await shot(page, 'calculator-' + key);
    }
    // A change on the Stats tab is tried at once and undone.
    const base = await perCastOf(headline);
    await page.locator('.calc-tabs [data-calc-section="stats"]').click();
    await page.locator('[data-calc-field="change.attack"]').fill('500');
    await page.waitForFunction(
      ([sel, was]) => Number(document.querySelector(sel).innerText.replace(/[^\d.]/g, '')) > was,
      ['.calc-headline dd strong', base],
    );
    await page.locator('[data-calc-do="change-clear"][data-calc-arg="attack"]').click();
    await page.waitForFunction(
      ([sel, was]) => Number(document.querySelector(sel).innerText.replace(/[^\d.]/g, '')) === was,
      ['.calc-headline dd strong', base],
    );
    // A skill's own values are typed on the Damage tab: they count, are kept within bounds and reset.
    await page.locator('.calc-tabs [data-calc-section="damage"]').click();
    const flat = page.locator('[data-calc-field^="skill.gladiator."][data-calc-field$=".flat"]'),
      share = page.locator('[data-calc-field^="skill.gladiator."][data-calc-field$=".pvpScale"]');
    const was = Number(await flat.inputValue());
    await flat.fill(String(was + 1000));
    await flat.press('Tab');
    await page.waitForFunction(
      ([sel, was]) => Number(document.querySelector(sel).innerText.replace(/[^\d.]/g, '')) > was,
      ['.calc-headline dd strong', base],
    );
    await share.fill('50');
    await share.press('Tab');
    await page.locator('[data-calc-do="skill-reset"]').waitFor();
    assert.equal(await share.inputValue(), '50');
    await page.reload();
    await page.locator('.calc-tabs [data-calc-section="damage"][aria-current="page"]').waitFor();
    assert.equal(await share.inputValue(), '50');
    assert.equal(Number(await flat.inputValue()), was + 1000);
    await page.locator('[data-calc-do="skill-reset"]').click();
    await page.waitForFunction(
      ([sel, was]) => Number(document.querySelector(sel).innerText.replace(/[^\d.]/g, '')) === was,
      ['.calc-headline dd strong', base],
    );
    // The character and its window stay in this browser over a reload.
    await page.reload();
    await headline.waitFor({ timeout: 20000 });
    assert.equal(await page.locator('[data-calc-field="sheet.name"]').inputValue(), 'Tester');
    await page.locator('.calc-tabs [data-calc-section="window"]').click();
    assert.equal(await page.locator('[data-calc-field="win.attack"]').inputValue(), '2100');
    assert.match(await page.evaluate(() => localStorage.getItem('odyle.calc.sheet')), /^own\/[a-z0-9]+$/);
    // Deleting asks once more, on the page.
    await page.locator('[data-calc-do="sheet-delete-ask"]').click();
    await page.locator('[data-calc-do="sheet-delete"]').click();
    await page.locator('#calc-new').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a character of the armory loads into the calculator with its PLAYNC values marked, from its profile or the old Damage tab', async () => {
  // The Damage tab of 2.5.0 leads to the calculator's page of the character.
  const at = '/calculator/eu/2304/' + armorer[0];
  const { page, errors, close } = await open(null, '#/armory/eu/2304/' + armorer[0] + '/damage');
  try {
    await page.waitForURL(url + at);
    const headline = page.locator('.calc-headline');
    await headline.waitFor({ timeout: 20000 });
    assert.equal(await page.title(), 'AION 2 damage calculator · Odyle');
    assert.match(await page.locator('[data-calc-field="pick.sheet"]').innerText(), /Armorer · Chanter · Level 45/);
    // A character new to the calculator opens at its window, every value PLAYNC's until typed.
    await page.locator('.calc-tabs [data-calc-section="window"][aria-current="page"]').waitFor();
    const section = page.locator('#calc-section');
    assert.ok((await page.locator('.calc-from:not(.is-yours)').count()) > 3);
    assert.equal(await page.locator('.calc-window-field.is-typed').count(), 0);
    assert.deepEqual(await calcAxe(page), [], 'window');
    await shot(page, 'calculator-armory-window');
    const base = await perCastOf(headline);
    assert.ok(base > 0);
    const attack = Number(await page.locator('[data-calc-field="win.attack"]').inputValue());
    await page.locator('[data-calc-field="win.attack"]').fill(String(attack + 400));
    await page.locator('[data-calc-field="win.attack"]').press('Tab');
    await page.locator('.calc-window-field.is-typed .calc-from.is-yours').waitFor();
    await page.waitForFunction(
      ([sel, was]) => Number(document.querySelector(sel).innerText.replace(/[^\d.]/g, '')) > was,
      ['.calc-headline dd strong', base],
    );
    // Its gear is on the Stats tab; its skill bar makes a rotation.
    await page.locator('.calc-tabs [data-calc-section="stats"]').click();
    await section.filter({ hasText: /Loadouts[\s\S]*Stats[\s\S]*Gear/ }).waitFor();
    await page.locator('.calc-tabs [data-calc-section="rotation"]').click();
    await page.locator('[data-calc-do="rot-equipped"]').click();
    await section.filter({ hasText: /Result[\s\S]*DPS/ }).waitFor();
    assert.doesNotMatch(await headline.innerText(), /Add skills on the Rotation tab/);
    // A boss chosen from the database is the target of every section.
    await page.locator('.calc-tabs [data-calc-section="boss"]').click();
    const pick = page.locator('.calc-boss-pick').first();
    const boss = (await pick.locator('strong').innerText()).trim();
    await pick.click();
    await page.locator('.calc-boss-pick[aria-pressed="true"]').first().waitFor();
    await section.filter({ hasText: /Readiness/ }).waitFor({ timeout: 15000 });
    assert.ok((await headline.innerText()).includes(boss), boss);
    await shot(page, 'calculator-armory-boss');
    // The simulation casts the skill with its seed and draws how the damage spread.
    await page.locator('.calc-tabs [data-calc-section="damage"]').click();
    await page.locator('[data-calc-do="sim-run"]').click();
    await section.filter({ hasText: /Damage of [\d,]+ casts \(seed / }).waitFor({ timeout: 20000 });
    // The profile has no Damage tab any more, but a way into the calculator; the value typed
    // stays over PLAYNC's when the character loads again.
    await page.goto(url + '/armory/eu/2304/' + armorer[0]);
    await page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor({ timeout: 15000 });
    assert.doesNotMatch(await page.locator('.armory-tabs').innerText(), /Damage/);
    await shot(page, 'calculator-armory-profile');
    await page.locator('a.armory-calc-link', { hasText: 'Open in the calculator' }).click();
    await page.waitForURL(url + at);
    await page.locator('.calc-tabs [data-calc-section="window"]').click();
    assert.equal(await page.locator('[data-calc-field="win.attack"]').inputValue(), String(attack + 400));
    // A character is found in the armory from the calculator too.
    await page.locator('[data-calc-do="add-armory"]').click();
    await page.locator('#calc-find select[name="region"]').selectOption('GLOBAL_EU');
    await page.locator('#calc-find select[name="server"]').selectOption('Lumiel');
    await page.locator('#calc-find input[name="name"]').fill('Armorer');
    await page.locator('#calc-find [type="submit"]').click();
    const found = page.locator('.calc-found a', { hasText: 'Armorer' }).first();
    await found.waitFor({ timeout: 15000 });
    assert.equal(await found.getAttribute('href'), '.' + at);
    assert.deepEqual(await calcAxe(page), [], 'armory search');
    await shot(page, 'calculator-armory-search');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a profile has a player card on a page of its own that turns, and the player of its character picks its look', async () => {
  const cardAt = '/armory/eu/2304/' + armorer[0] + '/card';
  // The player whose Odyle app read the character; the daily lookup ties it to the profile.
  const player = await account('Card player');
  const session = (await request('/api/odyle/session', {}, player)).data;
  await request(
    '/api/odyle/report',
    {
      sessionId: session.sessionId,
      characterName: 'Armorer',
      server: 'Lumiel',
      region: 'GLOBAL_EU',
      source: 'packet',
      parserVersion: 'test-fixture-v1',
      confirmed: true,
      sequence: 1,
      value: 90,
    },
    player,
  );
  for (
    let i = 0;
    i < 60 && !(await request('/api/odyle' + cardAt.slice(0, -5), undefined, player, 'GET')).data.card?.mine;
    i++
  )
    await delay(250);
  // Anyone: the card alone, in the design of the character's race, without the dashboard around it.
  const visitor = await open(null, '#' + cardAt);
  try {
    const { page } = visitor;
    await page.waitForURL(url + cardAt);
    await page.locator('.tcg-name h2', { hasText: 'Armorer' }).waitFor({ timeout: 15000 });
    assert.equal(await page.locator('.sidebar, .bottom-nav').count(), 0);
    assert.equal(await page.title(), "Armorer's player card · Lumiel · Odyle Armory");
    assert.match(
      await (await fetch(url + cardAt)).text(),
      /<title>Armorer&#39;s player card · Lumiel · Odyle Armory<\/title>/,
    );
    assert.equal(await page.locator('.tcg.design-asmodae').count(), 1);
    assert.match(
      await page.locator('.tcg-front').innerText(),
      /Armorer\s+Lv 45[\s\S]*Chanter\s+Asmodians[\s\S]*Golden Glow[\s\S]*Combat power\s+107,458\s+Item level\s+1,671[\s\S]*Bolt\s+Lv 13[\s\S]*Might\s+45/,
    );
    assert.equal(await page.locator('#card-form').count(), 0);
    assert.match(
      await page.locator('.card-owner-note').innerText(),
      /The player whose Odyle app reads Armorer chooses this card's design\./,
    );
    await delay(400);
    await shot(page, 'card-front');
    // It turns whichever way it is dragged, and shows its edge on the way.
    const box = await page.locator('.tcg').boundingBox(),
      [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
    const turned = async () => page.locator('.tcg.is-turned').count();
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 60, cy, { steps: 6 });
    assert.match(await page.locator('.tcg-body').getAttribute('style'), /rotate3d\(0, 1, 0, 30deg\)/);
    await page.mouse.move(cx + 110, cy + 60, { steps: 6 });
    await shot(page, 'card-edge');
    await delay(200);
    await page.mouse.up();
    await delay(2500);
    assert.equal(await turned(), 0);
    // Dragged down over its top it turns to its back, and stays there, upright.
    await page.mouse.move(cx, cy - 110);
    await page.mouse.down();
    await page.mouse.move(cx, cy + 110, { steps: 12 });
    assert.equal(await turned(), 1);
    await delay(200);
    await page.mouse.up();
    await delay(2500);
    assert.equal(await turned(), 1);
    // Flip shows the front again, and the back once more.
    await page.locator('[data-action="card-flip"]').click();
    await delay(1500);
    assert.equal(await turned(), 0);
    await page.locator('[data-action="card-flip"]').click();
    await delay(1500);
    assert.equal(await turned(), 1);
    await page.mouse.move(5, 5);
    await shot(page, 'card-back');
    await page.locator('.card-back').click();
    await page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor();
    assert.equal(await page.locator('.sidebar').count(), 1);
    assert.equal(await page.locator('.armory-card-link').getAttribute('href'), '.' + cardAt);
    // The profile names the legion, and its pictures stay put when dragged.
    assert.equal(await page.locator('.armory-legion').innerText(), 'Golden Order');
    assert.equal(await page.locator('.armory-portrait img').getAttribute('draggable'), 'false');
    assert.deepEqual(visitor.errors, []);
  } finally {
    await visitor.close();
  }
  // Its player picks a design; holo finishes wait for the membership. The picker keeps its
  // choices under tabs.
  const own = await open(player, cardAt.slice(1));
  try {
    const { page } = own;
    const tab = name => page.locator(`[data-card-tab="${name}"]`).click();
    await page.locator('#card-form').waitFor({ timeout: 15000 });
    assert.equal(await page.locator('[data-card-tab="design"]').getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('#card-panel-finish').isVisible(), false);
    await tab('finish');
    assert.equal(await page.locator('#card-form input[name="finish"][value="prism"]').isDisabled(), true);
    assert.match(await page.locator('.card-locked').innerText(), /Holo finishes are for players with the membership/);
    await tab('design');
    await page.locator('.card-choice.is-abyss').click();
    assert.equal(await page.locator('.tcg.design-abyss').count(), 1);
    assert.equal(await page.locator('.card-about[data-about="design"]').innerText(), 'Obsidian split by aether light');
    await page.locator('#card-form [type="submit"]').click();
    await toast(page).filter({ hasText: 'Card saved. Everyone who opens it sees this look.' }).waitFor();
    assert.equal(await page.locator('#card-form [type="submit"]').isDisabled(), true);
    const reading = (await request('/api/odyle/session', {}, player)).data;
    assert.equal((await gameMembership(player, reading.sessionId, 20 * 24 * 3600000)).status, 200);
    await page.reload();
    await page.locator('#card-form').waitFor();
    // The arrow keys move between the tabs, round from the last to the first.
    await page.locator('[data-card-tab="design"]').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.cardTab), 'finish');
    assert.equal(await page.locator('#card-panel-finish').isVisible(), true);
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#card-panel-design').isVisible(), true);
    await tab('finish');
    await page.locator('.card-choice.is-prism').click();
    assert.equal(await page.locator('.tcg.design-abyss.finish-prism').count(), 1);
    await page.locator('#card-form [type="submit"]').click();
    await toast(page).filter({ hasText: 'Card saved.' }).waitFor();
    await page.mouse.move(10, 10);
    await delay(600);
    await shot(page, 'card-studio');
    // Each design at rest, and turned so its edge shows.
    const turnedShot = async name => {
      if (!shots) return;
      const at = await page.locator('.tcg').boundingBox(),
        [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 120, y + 70, { steps: 6 });
      await shot(page, name);
      await delay(200);
      await page.mouse.up();
      await page.mouse.move(5, 5);
      await delay(1500);
    };
    await turnedShot('card-abyss-prism-turned');
    // The options: full art, the legion under the class, the deity stats, a chosen skill and another back.
    await tab('content');
    await page.locator('.card-pill', { hasText: 'Full art' }).click();
    await page.locator('.card-pill', { hasText: 'Legion' }).click();
    await page.locator('.card-pill', { hasText: 'Deity stats' }).click();
    await page.locator('#card-form select[name="skill0"]').selectOption('Bolt');
    await tab('design');
    await page.locator('#card-form select[name="back"]').selectOption('heiron');
    assert.equal(await page.locator('.tcg.design-abyss.finish-prism.layout-full').count(), 1);
    assert.equal(await page.locator('.tcg-back.design-heiron').count(), 1);
    assert.equal(await page.locator('.tcg-line.is-legion').innerText(), 'Legion Golden Order');
    assert.match(await page.locator('.tcg-stats').innerText(), /Justice\s+41/);
    await page.locator('#card-form [type="submit"]').click();
    await toast(page).filter({ hasText: 'Card saved.' }).waitFor();
    await page.mouse.move(5, 5);
    await delay(600);
    await shot(page, 'card-full-art');
    // Saved as a picture of its front, in this look, at twice a phone's card size.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-action="card-image"]').click(),
    ]);
    assert.equal(download.suggestedFilename(), 'Armorer-odyle-card.png');
    const picture = await readFile(await download.path());
    assert.equal(picture.subarray(1, 4).toString(), 'PNG');
    assert.ok(picture.length > 20000, `${picture.length} bytes`);
    assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)], [1500, 2095]);
    if (shots) await download.saveAs(join(shots, 'card-export-full-art.png'));
    await page.reload();
    await page.locator('.tcg.layout-full').waitFor();
    await tab('content');
    await page.locator('.card-pill', { hasText: 'Classic' }).click();
    await page.locator('.card-pill', { hasText: 'Title' }).click();
    const [classic] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-action="card-image"]').click(),
    ]);
    if (shots) await classic.saveAs(join(shots, 'card-export-classic.png'));
    for (const [design, finish] of [
      ['elysea', 'starfall'],
      ['asmodae', 'etched'],
      ['heiron', 'sunburst'],
      ['beluslan', 'ice'],
      ['balaur', 'scales'],
      ['abyss', 'aether'],
      ['sanctum', 'opal'],
      ['pandaemonium', 'galaxy'],
      ['eltnen', 'lenticular'],
      ['inggison', 'brushed'],
      ['dredgion', 'stained'],
      ['tiamaranta', 'shield'],
    ]) {
      await tab('design');
      await page.locator('.card-choice.is-' + design).click();
      await tab('finish');
      await page.locator('.card-choice.is-' + finish).click();
      assert.equal(await page.locator(`.tcg.design-${design}.finish-${finish}`).count(), 1);
      await delay(500);
      await shot(page, `card-${design}-${finish}`);
      await turnedShot(`card-${design}-${finish}-turned`);
      // Its picture draws the finish too.
      const [art] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-action="card-image"]').click(),
      ]);
      if (shots) await art.saveAs(join(shots, `card-export-${design}-${finish}.png`));
    }
    // An effect around it, an accent colour, a frame and a name style, each tried on the card.
    const pick = (name, value) =>
      page.locator(`#card-form label.card-pill:has(input[name="${name}"][value="${value}"])`).click();
    for (const [aura, accent, frame, nameStyle, design] of [
      ['glow', 'gold', 'gilded', 'gold', 'asmodae'],
      ['embers', 'ember', 'radiant', 'glow', 'balaur'],
      ['stardust', 'azure', 'silver', '', 'beluslan'],
      ['runes', 'jade', 'radiant', 'gold', 'abyss'],
      ['wings', 'gold', 'gilded', 'gold', 'sanctum'],
      ['orbit', 'azure', 'silver', 'glow', 'pandaemonium'],
      ['feathers', 'rose', 'radiant', '', 'elysea'],
      ['shards', 'jade', 'gilded', 'glow', 'inggison'],
      ['rift', 'ember', 'silver', 'gold', 'dredgion'],
      ['storm', 'violet', 'none', 'glow', 'heiron'],
    ]) {
      await tab('design');
      await page.locator('.card-choice.is-' + design).click();
      await tab('effects');
      await pick('aura', aura);
      await pick('accent', accent);
      await pick('frame', frame);
      await pick('nameStyle', nameStyle);
      assert.equal(
        await page
          .locator(
            `.tcg.accent-${accent}.frame-${frame}${nameStyle ? '.name-' + nameStyle : ''} .tcg-aura.aura-${aura}`,
          )
          .count(),
        1,
      );
      await delay(900);
      await shot(page, `card-aura-${aura}`);
      await turnedShot(`card-aura-${aura}-turned`);
      const [art] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-action="card-image"]').click(),
      ]);
      if (shots) await art.saveAs(join(shots, `card-export-style-${aura}.png`));
    }
    // Saved with the rest of the look, and kept.
    await tab('design');
    await page.locator('.card-choice.is-abyss').click();
    await tab('finish');
    await page.locator('.card-choice.is-prism').click();
    await page.locator('#card-form [type="submit"]').click();
    await toast(page).filter({ hasText: 'Card saved.' }).waitFor();
    await page.reload();
    await page.locator('.tcg.accent-violet.frame-none.name-glow .tcg-aura.aura-storm').waitFor();
    assert.deepEqual(own.errors, []);
  } finally {
    await own.close();
  }
  // Everyone sees the saved look.
  const again = await open(null, cardAt.slice(1));
  try {
    await again.page
      .locator('.tcg.design-abyss.finish-prism.accent-violet .tcg-aura.aura-storm')
      .waitFor({ timeout: 15000 });
  } finally {
    await again.close();
  }
});

test('the armory keeps bookmarked characters in this browser, without an account', async () => {
  const profileAt = '#/armory/eu/2304/' + armorer[0];
  const { page, errors, close } = await open(null, profileAt);
  try {
    await page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor({ timeout: 15000 });
    // A second tab on the armory page follows the list.
    const other = await page.context().newPage();
    await other.goto(url + '/#/armory');
    await other.getByRole('heading', { name: 'Look up a character' }).waitFor();
    assert.equal(await other.locator('.armory-bookmarks').count(), 0);
    await page.locator('[data-action="armory-bookmark"][aria-pressed="false"]').click();
    await page.locator('[data-action="armory-bookmark"][aria-pressed="true"]', { hasText: 'Bookmarked' }).waitFor();
    assert.equal(await toast(page).innerText(), 'Bookmarked Armorer. The armory page lists it.');
    await other.locator('.armory-bookmarks', { hasText: 'Armorer' }).waitFor();
    await other.close();
    // Listed on the armory page with its numbers, also after a reload.
    await page.locator('.armory-back').click();
    const row = page.locator('.armory-marked li', { hasText: 'Armorer' });
    assert.match(
      await row.innerText(),
      /Armorer\s+Level 45 · Chanter · Lumiel\s+107,458 CP · item level 1,671\s*as of \d+[sm] ago/,
    );
    await shot(page, 'armory-bookmarks');
    await page.reload();
    await row.waitFor();
    // One click opens it again.
    await row.locator('a').click();
    await page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor();
    assert.equal(await page.locator('[data-action="armory-bookmark"]').getAttribute('aria-pressed'), 'true');
    // Removed from the list, and from the browser.
    await page.locator('.armory-back').click();
    await row.locator('[data-armory-unmark]').click();
    await page.locator('.armory-bookmarks').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => localStorage.getItem('odyle.armory.bookmarks')), '[]');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test("the game's membership settles the clock's cap and shows on every page, a reading that contradicts it is pointed out, and a pool near its cap stands out", async () => {
  const me = await account('Member');
  const session = (await request('/api/odyle/session', {}, me)).data;
  assert.equal(
    (
      await request(
        '/api/odyle/report',
        {
          sessionId: session.sessionId,
          sequence: 1,
          characterName: 'Pool',
          server: 'Lumiel',
          region: 'GLOBAL_EU',
          source: 'packet',
          parserVersion: 'test-fixture-v1',
          confirmed: true,
          value: 700,
          base: 700,
          bonus: 0,
          kind: 'snapshot',
        },
        me,
      )
    ).status,
    200,
  );
  const { page, errors, close } = await open(me, '#/account');
  const wide = (Number(process.env.ODYLE_UI_WIDTH) || 1280) > 900;
  try {
    // No membership the game reported: the card says how it gets one, with nothing to answer, and
    // the sidebar says none (the top bar on phones leaves it out).
    await page.locator('.membership-card .membership-reported', { hasText: 'No membership reported.' }).waitFor();
    assert.equal(await page.locator('#membership-form, .membership-card input').count(), 0);
    if (wide) assert.equal(await page.locator('.sidebar .membership-chip.is-none').innerText(), 'No membership');
    else assert.equal(await page.locator('.membership-chip:visible').count(), 0);
    await shot(page, 'account-membership');
    // The character's pool held 700, more than the 560 without the membership: its card says so,
    // and in red, as a full pool.
    await navigate(page, 'library');
    const card = page.locator('.member-card', { hasText: 'Pool' });
    await card
      .locator('.cap-mismatch', { hasText: 'Its natural pool held 700, more than 560: has the membership started?' })
      .waitFor();
    assert.equal(await page.locator('.member-card.cap-full .cap-flag', { hasText: 'Full' }).count(), 1);
    // A login reads the membership: the badge shows what is left without a reload, the card says
    // what the game reported, and with the membership the readings fit, so the hint goes.
    assert.equal((await gameMembership(me, session.sessionId, (18 * 24 + 20) * 3600000 + 30 * 60000)).status, 200);
    await page.locator('.membership-chip.is-active:visible', { hasText: wide ? '18 days 20 h' : '18 d' }).waitFor();
    await navigate(page, 'account');
    await page.locator('.membership-card .membership-reported', { hasText: 'The game reports it until' }).waitFor();
    await navigate(page, 'library');
    await card.waitFor();
    assert.equal(await card.locator('.cap-mismatch').count(), 0);
    // 140 to go to 840: full in about 30 hours, so orange.
    await page.locator('.member-card.cap-soon .cap-flag', { hasText: 'Nearly full' }).waitFor();
    await shot(page, 'library-cap-soon');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('party and force names go to the armory until the player turns that off under Account & data (W#81)', async () => {
  const me = await account('Grouped');
  const session = (await request('/api/odyle/session', {}, me)).data;
  assert.equal(session.shareTeammates, true, 'on by default');
  const { page, errors, close } = await open(me, '#/account');
  try {
    const box = page.locator('#teammates-form input[name="shareTeammates"]');
    await box.waitFor();
    assert.equal(await box.isChecked(), true);
    await shot(page, 'account-teammates');
    await box.uncheck();
    await page.locator('#teammates-form [type="submit"]').click();
    await toast(page)
      .filter({ hasText: "Saved: the Windows app no longer sends your party and force members' names." })
      .waitFor();
    assert.equal(await page.locator('#teammates-form input[name="shareTeammates"]').isChecked(), false);
    assert.equal(
      (await request('/api/odyle/heartbeat', { sessionId: session.sessionId, characterId: null }, me)).data
        .shareTeammates,
      false,
    );
    await page.reload();
    await page.locator('#teammates-form').waitFor();
    assert.equal(await page.locator('#teammates-form input[name="shareTeammates"]').isChecked(), false);
    await page.locator('#teammates-form input[name="shareTeammates"]').check();
    await page.locator('#teammates-form [type="submit"]').click();
    await toast(page)
      .filter({ hasText: "Saved: the Windows app sends your party and force members' names to the armory." })
      .waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('location sharing is off until turned on, rooms see where a character was, and its map centres TH.GL on it', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    me = await account('Wanderer'),
    friend = await account('Friend');
  assert.equal(
    (await request('/api/odyle/admin/settings', { maps: [{ id: 1110, name: 'Altgard', thgl: 'Altgard' }] }, operator))
      .status,
    200,
  );
  const roomId = (await request('/api/odyle/create', { name: 'Map room' }, me)).data.room.id;
  assert.equal(
    (await request('/__test__/member', { room: roomId, user: friend.record.id, role: 'reporter' })).status,
    200,
  );
  const session = (await request('/api/odyle/session', {}, me)).data;
  assert.equal(session.shareLocation, false);
  const c = (
    await request(
      '/api/odyle/report',
      {
        sessionId: session.sessionId,
        sequence: 1,
        characterName: 'Scout',
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        source: 'packet',
        parserVersion: 'test-fixture-v1',
        confirmed: true,
        value: 120,
      },
      me,
    )
  ).data.character;
  await request('/api/odyle/sharing', { roomId, characterId: c.id, enabled: true }, me);
  const place = {
    sessionId: session.sessionId,
    characterId: c.id,
    adapter: 'test-location-v1',
    map: 1110,
    x: -83475.7,
    y: -33883.7,
    z: 19698,
    heading: 113.4,
    source: 'load',
  };
  assert.equal(
    (await request('/api/odyle/location', place, me)).data.shared,
    false,
    'nothing is kept before the player turns it on',
  );
  const { page, errors, close } = await open(me, '#/account');
  // TH.GL's map is not fetched in tests: a blank page stands in for the embed.
  await page
    .context()
    .route('https://aion2.th.gl/**', route =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>TH.GL</title>' }),
    );
  try {
    const form = page.locator('#location-form');
    assert.equal(await form.locator('input[name="shareLocation"]').isChecked(), false, 'off by default');
    await form.locator('input[name="shareLocation"]').check();
    await form.locator('[type="submit"]').click();
    await toast(page).filter({ hasText: 'Saved: your rooms see where your characters were last seen.' }).waitFor();
    await shot(page, 'account-location');
    assert.equal((await request('/api/odyle/location', place, me)).data.shared, true);
    // Fifteen places in all, each on another map than the one before, Altgard the latest.
    for (let i = 0; i < 13; i++) await request('/api/odyle/location', { ...place, map: i % 2 ? 1110 : 600001 }, me);
    assert.equal((await request('/api/odyle/location', place, me)).data.shared, true);
    // The library row says where and how long ago; it opens the map.
    await navigate(page, 'library');
    const row = page.locator('.member-card', { hasText: 'Scout' }).locator('.place-line');
    await row.filter({ hasText: 'Altgard' }).waitFor();
    await row.click();
    await page.locator('#modal .place-now', { hasText: 'Altgard · loading screen' }).waitFor();
    const src = await page.locator('#modal .place-frame iframe').getAttribute('src');
    assert.equal(
      src,
      'https://aion2.th.gl/embed/maps/Altgard?center=-33884,-83476&zoom=3&types=kibelisk,dungeon_kibelisk',
    );
    assert.equal(await page.locator('#modal .place-pin').count(), 1);
    assert.equal(await page.locator('#modal .place-credit a').getAttribute('href'), 'https://aion2.th.gl/maps/Altgard');
    // The places beside the map, twelve a page; paging leaves the map as it is.
    const list = page.locator('#modal .place-list');
    assert.equal(await list.locator('.modal-count').innerText(), '15');
    assert.match(await list.innerText(), /Each place is kept for 30 days/);
    assert.equal(await list.locator('tbody tr:not(.pager-filler)').count(), 12);
    assert.equal(await list.locator('tr.is-picked').count(), 1);
    await shot(page, 'location-dialog');
    await list.locator('.pager-step.older:not(.edge)').click();
    await list.locator('.pager-at', { hasText: 'Page 2 of 2' }).waitFor();
    assert.equal(await list.locator('tbody tr:not(.pager-filler)').count(), 3);
    assert.equal(await list.locator('tr.is-picked').count(), 0);
    assert.equal(await page.locator('#modal .place-frame iframe').getAttribute('src'), src);
    // A place of the older page shows on the map.
    await list.locator('[data-place="1"]').click();
    await page.locator('#modal .place-now', { hasText: 'Map 600001' }).waitFor();
    assert.equal(await page.locator('#modal .place-list tr.is-picked').count(), 1);
    await page.locator('#modal [data-action="close-dialog"]').click();
    // A room member sees it too, and a place on a map without a name shows its id.
    const other = await open(friend, '#/room/' + roomId);
    try {
      await other.page
        .locator('.member-card', { hasText: 'Scout' })
        .locator('.place-line', { hasText: 'Altgard' })
        .waitFor();
      assert.equal(
        (await request('/api/odyle/location', { ...place, map: 600001, source: 'flight', heading: null }, me)).data
          .shared,
        true,
      );
      await other.page
        .locator('.member-card', { hasText: 'Scout' })
        .locator('.place-line', { hasText: 'Map 600001' })
        .waitFor();
      await shot(other.page, 'room-location');
      assert.deepEqual(other.errors, []);
    } finally {
      await other.close();
    }
    // Turned off, the places go.
    await navigate(page, 'account');
    await form.locator('input[name="shareLocation"]').uncheck();
    await form.locator('[type="submit"]').click();
    await toast(page)
      .filter({ hasText: 'Saved: location sharing is off, and the saved places are deleted.' })
      .waitFor();
    assert.deepEqual((await request('/api/odyle/locations/' + c.id, undefined, friend, 'GET')).data.locations, []);
    await navigate(page, 'library');
    await page.locator('.member-card', { hasText: 'Scout' }).waitFor();
    assert.equal(await page.locator('.member-card', { hasText: 'Scout' }).locator('.place-line').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('PvP stats are off until turned on, count kills, assists and deaths, and rooms see who a character met', async () => {
  const me = await account('Fighter'),
    friend = await account('Ally');
  const roomId = (await request('/api/odyle/create', { name: 'PvP room' }, me)).data.room.id;
  assert.equal(
    (await request('/__test__/member', { room: roomId, user: friend.record.id, role: 'reporter' })).status,
    200,
  );
  const session = (await request('/api/odyle/session', {}, me)).data;
  assert.equal(session.pvpStats, false);
  const c = (
    await request(
      '/api/odyle/report',
      {
        sessionId: session.sessionId,
        sequence: 1,
        characterName: 'Hero',
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        source: 'packet',
        parserVersion: 'test-fixture-v1',
        confirmed: true,
        value: 120,
      },
      me,
    )
  ).data.character;
  await request('/api/odyle/sharing', { roomId, characterId: c.id, enabled: true }, me);
  const id = n => String(n).padStart(32, '0');
  const send = events =>
    request('/api/odyle/pvp', { sessionId: session.sessionId, characterId: c.id, adapter: 'test-pvp-v1', events }, me);
  const kill = { id: id(1), kind: 'kill', name: 'Vexa', server: '', region: '', ago: 5 };
  assert.equal((await send([kill])).data.enabled, false, 'nothing is kept before the player turns it on');
  const { page, errors, close } = await open(me, '#/account');
  try {
    const form = page.locator('#pvp-form');
    assert.equal(await form.locator('input[name="pvpStats"]').isChecked(), false, 'off by default');
    assert.match(await form.innerText(), /never damage numbers, HP or skills/);
    assert.match(await form.innerText(), /Events are kept for 90 days/);
    await form.locator('input[name="pvpStats"]').check();
    await form.locator('[type="submit"]').click();
    await toast(page).filter({ hasText: 'PvP kills, assists and deaths are counted from now on.' }).waitFor();
    await shot(page, 'account-pvp');
    assert.equal((await request('/api/odyle/heartbeat', { sessionId: session.sessionId }, me)).data.pvpStats, true);
    // Counted from zero: the row says so before the first event.
    await navigate(page, 'library');
    const row = page.locator('.member-card', { hasText: 'Hero' }).locator('.pvp-line');
    await row.filter({ hasText: '0 kills' }).waitFor();
    // Fifteen events against fourteen players: one of them met three times.
    assert.deepEqual(
      (
        await send([
          kill,
          { id: id(2), kind: 'death', name: 'Vexa', server: 'Kaisinel', region: 'GLOBAL_EU', ago: 3 },
          { id: id(3), kind: 'death', name: 'Vexa', server: 'Kaisinel', region: 'GLOBAL_EU', ago: 1 },
          {
            id: id(4),
            kind: 'assist',
            name: 'Nyra',
            server: '',
            region: '',
            by: 'Kael',
            byServer: 'Lumiel',
            byRegion: 'GLOBAL_EU',
            ago: 60,
          },
        ])
      ).data.stored,
      4,
    );
    assert.equal(
      (
        await send(
          Array.from({ length: 11 }, (_, i) => ({
            id: id(10 + i),
            kind: 'kill',
            name: 'Foe' + String.fromCharCode(65 + i),
            server: '',
            region: '',
            ago: 120 + i,
          })),
        )
      ).data.stored,
      11,
    );
    assert.equal((await send([kill])).data.stored, 0, 'an event sent twice is stored once');
    // The row follows the counts as they arrive, and opens the dialog.
    await row.filter({ hasText: '12 kills' }).waitFor();
    assert.match(await row.innerText(), /2 deaths/);
    await shot(page, 'library-pvp');
    await row.click();
    const dialog = page.locator('#modal .pvp-dialog');
    await dialog.locator('.pvp-figures').waitFor();
    assert.deepEqual(await dialog.locator('.pvp-figure strong').allInnerTexts(), ['12', '1', '2', '6.00']);
    assert.match(await dialog.locator('.pvp-since').innerText(), /kills 12 · assists 1 · deaths 2/);
    // The players met, the busiest first: the game said Vexa's server with her kills, so she is one row that links to the armory.
    const players = dialog.locator('.pvp-players');
    assert.equal(await players.locator('.modal-count').innerText(), '13');
    assert.equal(await players.locator('tbody tr:not(.pager-filler)').count(), 10);
    assert.deepEqual(
      await players
        .locator('tbody tr')
        .first()
        .locator('td')
        .allInnerTexts()
        .then(cells => cells.slice(1, 4)),
      ['1', '0', '2'],
    );
    assert.match(
      await players.locator('tbody tr').first().locator('a').getAttribute('href'),
      /armory\/find\/GLOBAL_EU\/Kaisinel\/Vexa$/,
    );
    assert.equal(await dialog.locator('.pvp-allies tbody tr').count(), 1);
    assert.match(await dialog.locator('.pvp-allies').innerText(), /Kael/);
    // The latest events beside them, twelve a page.
    const events = dialog.locator('.pvp-events');
    assert.equal(await events.locator('.modal-count').innerText(), '15');
    assert.match(await events.innerText(), /Each event is kept for 90 days/);
    assert.equal(await events.locator('tbody tr:not(.pager-filler)').count(), 12);
    assert.match(await events.locator('tbody tr').first().innerText(), /Killed by Vexa/);
    await shot(page, 'pvp-dialog');
    await events.locator('.pager-step.older:not(.edge)').click();
    await events.locator('.pager-at', { hasText: 'Page 2 of 2' }).waitFor();
    assert.equal(await page.locator('#modal .pvp-events tbody tr:not(.pager-filler)').count(), 3);
    // The players table sorts by a column and pages on its own.
    await players.locator('[data-pvp-sort="assists"]').click();
    await page.locator('#modal .pvp-players [data-pvp-sort="assists"][aria-pressed="true"]').waitFor();
    assert.match(await page.locator('#modal .pvp-players tbody tr').first().innerText(), /Nyra/);
    await page.locator('#modal .pvp-players .pager-step.older:not(.edge)').click();
    await page.locator('#modal .pvp-players .pager-at', { hasText: 'Page 2 of 2' }).waitFor();
    assert.equal(await page.locator('#modal .pvp-players tbody tr:not(.pager-filler)').count(), 3);
    // Another period asks the server again.
    await page.locator('#modal [data-pvp-days="7"]').click();
    await page.locator('#modal [data-pvp-days="7"][aria-pressed="true"]').waitFor();
    assert.deepEqual(await page.locator('#modal .pvp-figure strong').allInnerTexts(), ['12', '1', '2', '6.00']);
    await page.locator('#modal [data-action="close-dialog"]').click();
    // A room member sees the counts and the dialog too.
    const other = await open(friend, '#/room/' + roomId);
    try {
      const theirs = other.page.locator('.member-card', { hasText: 'Hero' }).locator('.pvp-line');
      await theirs.filter({ hasText: '12 kills' }).waitFor();
      assert.equal(
        (await send([{ id: id(40), kind: 'kill', name: 'Late', server: '', region: '', ago: 0 }])).data.stored,
        1,
      );
      await theirs.filter({ hasText: '13 kills' }).waitFor();
      await theirs.click();
      await other.page.locator('#modal .pvp-players', { hasText: 'Late' }).waitFor();
      await shot(other.page, 'room-pvp');
      assert.deepEqual(other.errors, []);
    } finally {
      await other.close();
    }
    // Turned off, the events and the counts go.
    await navigate(page, 'account');
    await form.locator('input[name="pvpStats"]').uncheck();
    await form.locator('[type="submit"]').click();
    await toast(page).filter({ hasText: 'Saved: PvP stats are off, and the saved events are deleted.' }).waitFor();
    const gone = (await request('/api/odyle/pvp/' + c.id, undefined, friend, 'GET')).data;
    assert.deepEqual([gone.enabled, gone.events, gone.opponents, gone.allTime], [false, [], [], null]);
    await navigate(page, 'library');
    await page.locator('.member-card', { hasText: 'Hero' }).waitFor();
    assert.equal(await page.locator('.member-card', { hasText: 'Hero' }).locator('.pvp-line').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test("after an update the dashboard says so once, and What's new lists the changes", async () => {
  const { page, errors, close } = await open(null, '#/');
  try {
    // This browser last saw an older version.
    await page.evaluate(() => localStorage.setItem('odyle.seenVersion', '0.0.1'));
    await page.reload();
    const note = page.locator('.update-note');
    assert.match(
      await note.locator('p').innerText(),
      new RegExp(`^Updated to ${dashboardVersion.replace(/\./g, '\\.')}\\. What's new$`),
    );
    await note.locator('a').click();
    await page.getByRole('heading', { name: "What's new" }).waitFor();
    // This version is marked, its entries listed; the note is gone, also after a reload.
    const current = page.locator('.changelog-entry.is-current');
    assert.match(
      await current.locator('.changelog-version').innerText(),
      new RegExp(`^${dashboardVersion.replace(/\./g, '\\.')}\\s+this version$`),
    );
    assert.ok((await current.locator('li').count()) > 0);
    assert.equal(await page.locator('.update-note').count(), 0);
    await shot(page, 'whats-new');
    await page.goto(url + '/#/');
    await page.locator('.welcome').waitFor();
    assert.equal(await page.locator('.update-note').count(), 0);
    // The footer's version opens it again.
    await page.locator('footer .version-link').click();
    await page.getByRole('heading', { name: "What's new" }).waitFor();
    // Closing the note works too.
    await page.evaluate(() => localStorage.setItem('odyle.seenVersion', '0.0.1'));
    await page.goto(url + '/#/');
    await page.reload();
    await page.locator('.update-note .close-button').click();
    await page.locator('.update-note').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => localStorage.getItem('odyle.seenVersion')), dashboardVersion);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('phones get around with the bar at the bottom, and the pages are links, labelled and readable', async () => {
  // Signed out, a public answer shows the server is reachable.
  const visitor = await open(null, '#/');
  try {
    await visitor.page.locator('.connection.connected:visible', { hasText: 'Connected' }).waitFor();
  } finally {
    await visitor.close();
  }
  const lead = await account('Phone lead');
  const created = (await request('/api/odyle/create', { name: 'Phone room' }, lead)).data,
    roomId = created.room.id;
  const { page, errors, close } = await open(lead, '#/room/' + roomId);
  try {
    await page.locator('.room-page h1').waitFor();
    // The skip link comes first and moves the focus to the page.
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'skip-link');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'MAIN');
    // Wide: the sidebar's pages are links (they open in a new tab too), the brand leads home, a dialog is named by its heading.
    await page.setViewportSize({ width: 1280, height: 900 });
    assert.equal(await page.locator('.sidebar a.nav-item[data-action="tasks"]').getAttribute('href'), './tasks');
    assert.equal(
      await page.locator('.sidebar a.nav-item[data-action="overview"]').getAttribute('href'),
      './room/' + roomId,
    );
    assert.deepEqual(await page.locator('.sidebar nav .nav-label').allInnerTexts(), [
      'Party',
      'Rooms & characters',
      'Tasks',
      'My week',
      'Achievements',
      'Timers',
      'Armory',
      'Builds',
      'Card reading',
      'Calculator',
      'Planner',
    ]);
    assert.equal(await page.locator('.sidebar a.nav-item[data-action="builds"]').getAttribute('href'), './builds');
    assert.equal(await page.locator('.sidebar a.nav-item[data-action="fortune"]').getAttribute('href'), './fortune');
    assert.equal(await page.locator('.sidebar a.nav-item[data-action="timers"]').getAttribute('href'), './timers');
    assert.equal(await page.locator('.sidebar .brand').getAttribute('href'), './');
    await navigate(page, 'help');
    assert.equal(await page.locator('#modal').getAttribute('aria-labelledby'), 'modal-title');
    assert.equal(await page.locator('#modal-title').innerText(), 'Saved characters, fresh readings');
    await page.keyboard.press('Escape');
    // A phone: no sidebar, a bar at the bottom with the pages, nothing smaller than 11 px.
    await page.setViewportSize({ width: 390, height: 800 });
    assert.equal(await page.locator('.sidebar').isVisible(), false);
    const bar = page.locator('.bottom-nav');
    assert.deepEqual(await bar.locator('a > span:not(.nav-num):not(.nav-badge)').allInnerTexts(), [
      'Party',
      'Rooms',
      'Tasks',
      'Armory',
      'Account',
    ]);
    const smallest = await page.evaluate(() =>
      Math.min(
        ...[
          ...document.querySelectorAll(
            '.metric-label, .metric small, .party-line, .refresh-label, .room-switch-text small, footer, .member-meta, .status-why, .row-changed, .card-actions button, .group-count, .group-you, .bottom-nav a',
          ),
        ].map(e => parseFloat(getComputedStyle(e).fontSize)),
      ),
    );
    assert.ok(smallest >= 11, `smallest text ${smallest}px`);
    await shot(page, 'phone-room');
    for (const [label, hash, ready] of [
      ['Rooms', '', '.personal-characters'],
      ['Party', 'room/' + roomId, '.deck-table'],
      ['Tasks', 'tasks', '.tasks-page'],
      ['Armory', 'armory', '#armory-form'],
      ['Account', 'account', '.account-page'],
    ]) {
      await bar.locator('a', { hasText: label }).click();
      await page.waitForURL(url + '/' + hash);
      await page.locator(ready).waitFor();
      assert.equal((await bar.locator('a.active').count()) <= 1, true);
    }
    // Invitations, Reader & privacy and the pages the bar has no room for are in the account menu at the top; it closes on Escape.
    await page.locator('.topbar .account-menu summary').click();
    assert.ok(
      (await page.locator('.topbar .account-menu [data-action="invite"]').isVisible()) &&
        (await page.locator('.topbar .account-menu [data-action="help"]').isVisible()),
    );
    assert.deepEqual(
      await page.locator('.topbar .account-menu .phone-only span:not(.nav-badge):not(.sr-only)').allInnerTexts(),
      ['My week', 'Achievements', 'Timers', 'Builds', 'Card reading', 'Calculator', 'Planner'],
    );
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.topbar .account-menu[open]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a build is copied from an armory profile, edited by clicking, shared with a link and copied', async () => {
  const builder = await account('Builder'),
    copier = await account('Copier');
  const profileAt = '/armory/eu/2304/' + armorer[0];
  const planOf = async id => (await request('/api/odyle/builds/' + id, undefined, builder, 'GET')).data.build;
  // What the page saved a moment after a change, within five seconds.
  const until = async check => {
    for (let i = 0; i < 50; i++) {
      if (await check()) return;
      await delay(100);
    }
    assert.fail('the build was not saved');
  };
  const { page, errors, close } = await open(builder, '#' + profileAt);
  let id, code, copyId;
  try {
    // Copy to builds: the profile's gear, skills and nodes become a build of the account.
    await page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor();
    await page.locator('[data-action="build-from-profile"]').click();
    await page.waitForURL(/\/builds\/[a-z0-9]{15}$/);
    id = page.url().split('/').pop();
    await page.getByRole('heading', { name: "Armorer's build" }).waitFor();
    assert.equal(await page.title(), "Armorer's build · Chanter build · Odyle");
    await page.locator('.armory-note', { hasText: 'the armory keeps' }).waitFor();
    const rod = page.locator('[data-build-slot="MainHand"]');
    assert.match(await rod.innerText(), /Enraged Kromede Rod/);
    let saved = await planOf(id);
    assert.equal(saved.plan.from.name, 'Armorer');
    assert.equal(saved.plan.gear.find(g => g.slot === 'MainHand').name, 'Enraged Kromede Rod');
    await shot(page, 'build-gear');

    // A slot's editor: the item's enchantment, then Done; the build saves itself.
    await rod.click();
    const form = page.locator('#build-slot-form');
    await form.waitFor();
    assert.match(await form.locator('.build-item-list').innerText(), /Enraged Kromede Rod/);
    await form.locator('select[name="enchant"]').selectOption('15');
    await form.locator('select[name="exceed"]').selectOption('5');
    await shot(page, 'build-slot');
    await form.locator('[type="submit"]').click();
    await page.locator('.build-save-slot', { hasText: 'Saved' }).waitFor();
    saved = await planOf(id);
    const main = saved.plan.gear.find(g => g.slot === 'MainHand');
    assert.deepEqual([main.enchant, main.exceed], [15, 5]);
    // An empty slot: the helmet gets nothing to choose but Empty and stays empty.
    await page.locator('[data-build-slot="Helmet"]').click();
    await form.waitFor();
    await form.locator('[data-action="close-dialog"]').click();

    // Notes save as they are typed.
    await page.locator('#build-notes').fill('Bolt, then Bolt again.');
    await page.locator('.build-save-slot', { hasText: 'Saved' }).waitFor();
    await until(async () => (await planOf(id)).plan.notes === 'Bolt, then Bolt again.');

    // The board: a closed node opens when pressed, and Enter closes it again.
    await page.locator('.armory-tabs a', { hasText: 'Daevanion' }).click();
    await page.waitForURL(/\/daevanion$/);
    const node = page.locator('[data-build-node="1,2"]');
    assert.equal(await node.getAttribute('aria-pressed'), 'false');
    await node.click();
    await page.locator('[data-build-node="1,2"][aria-pressed="true"]').waitFor();
    await page.locator('.build-save-slot', { hasText: 'Saved' }).waitFor();
    await until(async () => JSON.stringify((await planOf(id)).plan.boards) === '[{"id":71,"nodes":["1,1","1,2"]}]');
    await shot(page, 'build-daevanion');
    await page.keyboard.press('Enter');
    await page.locator('[data-build-node="1,2"][aria-pressed="false"]').waitFor();
    // As in the game: closing the node next to the start closes the one beyond it, which cannot
    // open on its own; each node costs its points (orange 4, green 2).
    await node.click();
    await page.locator('[data-build-node="1,2"][aria-pressed="true"]').waitFor();
    assert.match(await page.locator('.build-pools').innerText(), /Daevanion points\s+6\s+of 6/);
    await page.locator('[data-build-node="1,1"]').click();
    await page.locator('[data-build-node="1,2"][aria-pressed="false"][aria-disabled="true"]').waitFor();
    await until(async () => JSON.stringify((await planOf(id)).plan.boards) === '[]');
    await node.focus();
    await page.keyboard.press('Enter');
    assert.equal(
      await toast(page).innerText(),
      'Open a node next to it first: a node opens next to the start or an open node.',
    );
    await page.locator('[data-build-node="1,1"]').click();
    await page.locator('[data-build-node="1,2"][aria-pressed="false"]:not([aria-disabled])').waitFor();

    // Skills: a stigma chosen is learned at level 1, and a level more.
    await page.locator('.armory-tabs a', { hasText: 'Skills' }).click();
    await page.waitForURL(/\/skills$/);
    await page.locator('[data-build-bar="Absolution"]').click();
    await page.locator('[data-build-bar="Absolution"][aria-pressed="true"]').waitFor();
    await page.locator('[data-build-level="Absolution"][data-step="1"]').click();
    await page.locator('.build-save-slot', { hasText: 'Saved' }).waitFor();
    await until(async () => {
      const skill = (await planOf(id)).plan.skills.find(s => s.name === 'Absolution');
      return skill?.level === 2 && skill.bar === true;
    });
    await shot(page, 'build-skills');

    // Compare: the character it was made from lacks two exceed levels of the rod and the stigma.
    await page.locator('.armory-tabs a', { hasText: 'Compare' }).click();
    await page.locator('.build-gap.is-gear').waitFor();
    assert.match(
      await page.locator('.build-gap.is-gear').innerText(),
      /Enraged Kromede Rod[\s\S]*2 more exceed levels/,
    );
    assert.match(
      await page.locator('.build-gap.is-skills').innerText(),
      /Absolution\s+level 0 → 2 · put on the skill bar/,
    );
    await shot(page, 'build-compare');

    // Shared: a link anyone opens.
    await page.locator('[data-action="build-share"]').click();
    await page.locator('[data-action="build-unshare"]').waitFor();
    code = (await planOf(id)).share;
    assert.match(code, /^[A-Z2-9]{16}$/);

    // Make a copy: a private build of its own with the same plan, opened on the same tab.
    await page.locator('[data-action="build-duplicate"]').click();
    await page.waitForURL(u => /\/builds\/[a-z0-9]{15}\/compare$/.test(u.pathname) && !u.pathname.includes(id));
    copyId = page.url().split('/').at(-2);
    await page.getByRole('heading', { name: "Armorer's build (copy)" }).waitFor();
    const copied = await planOf(copyId);
    assert.equal(copied.share, '');
    assert.equal(copied.plan.from.name, 'Armorer');
    assert.deepEqual(copied.plan.gear, (await planOf(id)).plan.gear);
    await shot(page, 'build-copy');
  } finally {
    assert.deepEqual(errors, []);
    await close();
  }

  // Signed out, an armory profile offers Copy to builds and asks to sign in first.
  const stranger = await open(null, '#' + profileAt);
  try {
    await stranger.page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor();
    await stranger.page.locator('[data-action="build-from-profile"]').click();
    await stranger.page.locator('#modal', { hasText: 'Sign in to copy Armorer into your builds' }).waitFor();
    await stranger.page.locator('#modal [data-action="discord"]').waitFor();
    assert.deepEqual(stranger.errors, []);
  } finally {
    await stranger.close();
  }

  // Signed out, the shared link shows the build read-only and offers to sign in to copy it.
  const visitor = await open(null, '#/builds/shared/' + code);
  try {
    await visitor.page.getByRole('heading', { name: "Armorer's build" }).waitFor();
    await visitor.page.waitForURL(url + '/builds/shared/' + code);
    assert.equal(await visitor.page.locator('[data-build-slot]').count(), 0);
    await visitor.page.locator('[data-action="build-sign-in"]').waitFor();
    await visitor.page.locator('.armory-tabs a', { hasText: 'Daevanion' }).click();
    await visitor.page.waitForURL(/\/daevanion$/);
    assert.equal(await visitor.page.locator('[data-build-node]').count(), 0);
    await shot(visitor.page, 'build-shared');
    assert.deepEqual(visitor.errors, []);
  } finally {
    await visitor.close();
  }

  // Another player copies it into their own builds.
  const reader = await open(copier, '#/builds/shared/' + code);
  try {
    await reader.page.locator('[data-action="build-save-copy"]').click();
    await reader.page.waitForURL(/\/builds\/[a-z0-9]{15}$/);
    assert.notEqual(reader.page.url().split('/').pop(), id);
    await reader.page.locator('[data-build-slot="MainHand"]').waitFor();
    assert.deepEqual(reader.errors, []);
  } finally {
    await reader.close();
  }

  // Back on the list: the build, shared, and its copy; a card's button copies it once more; the
  // sharing stopped, its link ends; deleted, it goes and its copies stay.
  const again = await open(builder, '#/builds');
  try {
    const { page } = again;
    const card = page.locator(`.build-card[href$="/${id}"]`);
    await card.waitFor();
    assert.match(await card.innerText(), /Shared[\s\S]*from Armorer/);
    assert.equal(await page.locator('.build-card').count(), 2);
    await page.locator(`[data-build-copy="${copyId}"]`).click();
    await page.locator('.build-card', { hasText: "Armorer's build (copy) (copy)" }).waitFor();
    assert.equal(await page.locator('.build-card').count(), 3);
    await shot(page, 'builds');
    await card.click();
    await page.locator('[data-action="build-unshare"]').click();
    await page.locator('[data-action="build-share"]').waitFor();
    assert.equal((await request('/api/odyle/builds/shared/' + code, undefined, null, 'GET')).status, 404);
    await page.locator('[data-action="build-delete"]').click();
    await page.locator('#modal [data-build-remove]').click();
    await page.waitForURL(url + '/builds');
    await page.locator('.build-card').first().waitFor();
    assert.equal(await page.locator(`.build-card[href$="/${id}"]`).count(), 0);
    assert.equal(await page.locator('.build-card').count(), 2);
    assert.deepEqual(again.errors, []);
  } finally {
    await again.close();
  }
});

test('the main pages pass the axe accessibility check, signed out and in', async () => {
  const lead = await account('Axe lead');
  const created = (await request('/api/odyle/create', { name: 'Axe room' }, lead)).data;
  const profileAt = '#/armory/eu/2304/' + armorer[0];
  const build = (await request('/api/odyle/build', { name: 'Axe build', class: 'Chanter' }, lead)).data.build;
  const shared = (await request('/api/odyle/build', { id: build.id, share: true }, lead)).data.build;
  const pages = [
    [null, '#/'],
    [null, '#/armory'],
    [null, profileAt],
    [null, profileAt + '/skills'],
    [null, profileAt + '/daevanion'],
    [null, profileAt + '/titles'],
    [null, profileAt + '/upgrade'],
    [null, profileAt + '/card'],
    [null, profileAt + '/compare/eu/2304/' + armorer[0]],
    [null, '#/armory/top/Chanter'],
    [null, '#/changelog'],
    [null, '#/privacy'],
    [null, '#/demo'],
    [lead, '#/'],
    [lead, '#/room/' + created.room.id],
    [lead, '#/tasks'],
    [lead, '#/account'],
    [null, '#/timers'],
    [null, '#/achievements'],
    [lead, '#/timers'],
    [lead, '#/achievements'],
    [lead, '#/week'],
    [lead, '#/planner'],
    [lead, '#/builds'],
    [lead, '#/builds/' + build.id],
    [lead, '#/builds/' + build.id + '/skills'],
    [lead, '#/builds/' + build.id + '/daevanion'],
    [null, '#/builds/shared/' + shared.share],
  ];
  const found = [];
  for (const [auth, path] of pages) {
    const { page, close } = await open(auth, path);
    try {
      await page.locator('main').first().waitFor();
      await delay(500);
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      for (const v of result.violations.filter(v => ['serious', 'critical'].includes(v.impact)))
        found.push(
          `${auth ? 'signed in' : 'signed out'} ${path}: ${v.id} (${v.nodes.length}) ${v.nodes
            .slice(0, 2)
            .map(n => n.target.join(' '))
            .join(' | ')}`,
        );
    } finally {
      await close();
    }
  }
  assert.deepEqual(found, []);
});

test('timers, achievements and your week: open game rules, milestones with their card readings and a week to share', async () => {
  // Signed out: the timers count down by the second, and the achievements show what there is to reach.
  const visitor = await open(null, '#/timers');
  try {
    const { page, errors } = visitor;
    await page.locator('.timer-card').first().waitFor();
    assert.ok((await page.locator('.timer-card').count()) >= 3);
    const before = await page.locator('.timer-value').first().innerText();
    // The countdown ticks by itself; a busy CI machine may take longer than a second to show it.
    await page.waitForFunction(was => document.querySelector('.timer-value')?.innerText !== was, before, {
      timeout: 5000,
    });
    assert.equal(await page.locator('.tick-strip li').count(), 8);
    assert.ok(await page.locator('.timers-cta [data-action="discord"]').isVisible());
    await shot(page, 'timers');
    await page.locator('.timers-cta a[href$="achievements"]').click();
    await page.locator('.ach-card').first().waitFor();
    assert.ok((await page.locator('.ach-card.is-secret').count()) >= 2);
    assert.equal(await page.locator('[data-wear-item]').count(), 0);
    await shot(page, 'achievements-signed-out');
    assert.deepEqual(errors, []);
  } finally {
    await visitor.close();
  }
  const czech = await open(null, '#/timers', 'cs');
  try {
    await czech.page.getByRole('heading', { name: 'Časovače.' }).waitFor();
    assert.deepEqual(czech.errors, []);
  } finally {
    await czech.close();
  }
  // Signed in: a room and a first reading reach achievements before the page is open; a spend of
  // 1,000 while it is open tells the player at once, apart from the page's own messages.
  const player = await account('Progress player');
  await request('/api/odyle/create', { name: 'Progress room' }, player);
  const session = (await request('/api/odyle/session', {}, player)).data;
  const reading = {
    sessionId: session.sessionId,
    characterName: 'Climber',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  const c = (
    await request(
      '/api/odyle/report',
      { ...reading, sequence: 1, value: 1500, base: 500, bonus: 1000, kind: 'snapshot' },
      player,
    )
  ).data.character;
  // The room, the paired PC and the first reading are counted before the page opens, so the spend
  // below is the only news the page hears (otherwise it races the page's own first look).
  assert.equal((await request('/api/odyle/achievements', undefined, player, 'GET')).status, 200);
  const { page, errors, close } = await open(player, '#/');
  try {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url });
    await page.locator('.personal-characters').waitFor();
    // Climber was saved before the page opened, so no news makes it a new character to offer to
    // the rooms (it did, when news came before the page listed the characters, and its dialog then
    // covered the page).
    await page.locator('.personal-characters .member-card', { hasText: 'Climber' }).waitFor();
    // The week before is offered once; Not now puts it away.
    await page.locator('.week-ready').waitFor();
    assert.equal(await page.locator('#modal[open]').count(), 0);
    await page.locator('.week-ready [data-action="week-later"]').click();
    assert.equal(await page.locator('.week-ready').count(), 0);
    assert.equal(
      (
        await request(
          '/api/odyle/report',
          { ...reading, sequence: 2, characterId: c.id, value: 500, base: 500, bonus: 0, kind: 'spend', delta: -1000 },
          player,
        )
      ).status,
      200,
    );
    await page.locator('#achievement-toast.show', { hasText: 'Cube hunter' }).waitFor({ timeout: 5000 });
    assert.match(
      await page.locator('#achievement-toast p').textContent(),
      /First cube, Cube hunter · \+3 card readings$/,
    );
    await navigate(page, 'achievements');
    await page.locator('.ach-card.is-reached').first().waitFor();
    assert.ok((await page.locator('.ach-card.is-reached').count()) >= 4);
    assert.ok((await page.locator('.ach-new').count()) >= 4);
    // Achievements give card readings only: no deck colour to wear (3.1.0).
    assert.equal(
      await page.locator('.ach-card', { hasText: 'Cube hunter' }).locator('.ach-spins').textContent(),
      '+2 card readings',
    );
    assert.equal(await page.locator('.ach-summary .metric').count(), 3);
    assert.equal(await page.locator('a[data-action="achievements"] .nav-badge').count(), 0);
    await shot(page, 'achievements');
    // Your week: its numbers, a picture and a text to share.
    await navigate(page, 'week');
    // For two days after the weekly reset the page opens on the week before, in which this new
    // player has no readings: then it is asked for this week (Later).
    await page.locator('.week-page .week-nav').waitFor();
    if ((await request('/api/odyle/week', undefined, player, 'GET')).data.week.back === 1)
      await page.locator('.week-page [data-week-back="0"]').click();
    await page.locator('.week-page .metric-panel').waitFor();
    assert.match(await page.locator('.week-page .metric.is-main strong').innerText(), /≈25/);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-action="week-image"]').click(),
    ]);
    assert.match(download.suggestedFilename(), /^odyle-week-\d{4}-\d{2}-\d{2}\.png$/);
    const picture = await readFile(await download.path());
    assert.deepEqual([...picture.subarray(1, 4)], [80, 78, 71]);
    await page.locator('[data-action="week-copy"]').click();
    await toast(page).filter({ hasText: 'Copied. Paste it in Discord.' }).waitFor();
    assert.match(
      await page.evaluate(() => navigator.clipboard.readText()),
      /^\*\*My week in Odyle\*\*[\s\S]*25 cubes opened · 1,000 Odyle spent[\s\S]*Odyle for your whole party: http/,
    );
    await shot(page, 'week');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

// The Odyle planner: how much can be spent now with a run and a reserve still covered. The numbers
// are worked out here from the ticks (15 at 01, 04, … 22 UTC) the page counts until each moment.
test('the planner says what can be spent now for the runs ahead and a reserve, and keeps a scenario apart', async () => {
  const player = await account('Planner player');
  const roomId = (await request('/api/odyle/create', { name: 'Planner room' }, player)).data.room.id;
  const session = (await request('/api/odyle/session', {}, player)).data;
  const reading = {
    sessionId: session.sessionId,
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  let sequence = 0;
  const report = async (characterName, base, bonus) => {
    const answer = await request(
      '/api/odyle/report',
      { ...reading, characterName, sequence: ++sequence, value: base + bonus, base, bonus, kind: 'snapshot' },
      player,
    );
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    const { id } = answer.data.character;
    assert.equal((await request('/api/odyle/sharing', { roomId, characterId: id, enabled: true }, player)).status, 200);
    return id;
  };
  const other = await report('Alternate', 500, 0),
    main = await report('Planned', 90, 30);
  const minute = 60000,
    hour = 60 * minute,
    start = Math.floor(Date.now() / minute) * minute;
  const plan = async (dungeon, at, character) => {
    const planned = await request('/api/odyle/plan', { roomId, dungeon, startsAt: new Date(at).toISOString() }, player);
    assert.equal(planned.status, 200, JSON.stringify(planned.data));
    const run = planned.data.runs.find(r => r.dungeon === dungeon);
    if (character)
      assert.equal(
        (await request('/api/odyle/plan', { roomId, id: run.id, going: true, character }, player)).status,
        200,
      );
    return run;
  };
  const listed = (await request('/api/odyle/planner', undefined, player, 'GET')).data;
  const cost = listed.odylePerCube;
  await plan('Fire Temple', start + 90 * minute, main);
  await plan('Draupnir Cave', start + 3 * hour);
  const ticks = until => {
    let n = 0;
    for (let at = (Math.floor(Date.now() / hour) + 1) * hour; at <= until; at += hour)
      if (listed.clock.tickHours.includes(new Date(at).getUTCHours())) n++;
    return n * listed.clock.tick;
  };
  const target = start + 8 * hour,
    reserve = 60;
  // What is left at the date with nothing spent now, and the most that can go now.
  const left = (runs = 1) => 120 + ticks(target) - runs * cost,
    most = (runs = 1) =>
      Math.max(
        0,
        Math.min(
          120,
          120 + ticks(start + 90 * minute) - cost,
          runs > 1 ? 120 + ticks(start + 3 * hour) - 2 * cost : Infinity,
          left(runs) - reserve,
        ),
      );
  const { page, errors, close } = await open(player, '#/planner');
  // The page's number, given a moment to follow (and a tick that comes in between).
  const shows = async (selector, expected) => {
    let seen;
    for (let i = 0; i < 40; i++) {
      seen = (await page.locator(selector).first().innerText()).replace(/\s+/g, ' ');
      if (seen.includes(expected())) return;
      await delay(150);
    }
    assert.fail(`${selector} shows "${seen}", not "${expected()}"`);
  };
  const usable = '.planner-tiles .metric.is-main strong';
  const field = async (name, value) => {
    await page.locator(`#planner-form [name="${name}"]`).fill(value);
    await page.locator(`#planner-form [name="${name}"]`).dispatchEvent('change');
  };
  const local = at =>
    page.evaluate(ms => {
      const d = new Date(ms);
      return new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }, at);
  try {
    await page.getByRole('heading', { name: 'Planner.' }).waitFor();
    assert.equal(await page.title(), 'Your Odyle planner');
    await page.locator('.planner-answer').waitFor();
    const kept = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage))),
      before = await kept(),
      sent = [];
    page.on('request', r => {
      if (r.method() !== 'GET' && r.url().includes('/api/odyle/')) sent.push(r.url());
    });
    await page.locator('#planner-form [name="character"]').selectOption(main);
    await field('target', await local(target));
    await field('reserve', String(reserve));
    await shows(usable, () => '≈' + most());
    await shows('.planner-answer', () => (most() ? `You can spend about ${most()} Odyle now` : 'Nothing to spare'));
    // Step by step: now, the run and the date, each with what is left.
    assert.deepEqual(
      (await page.locator('.planner-table tbody th').allInnerTexts()).map(text => text.split('\n')[0]),
      ['Now', 'Fire Temple', 'Your date'],
    );
    assert.match(await page.locator('.planner-table tbody tr').first().innerText(), /90 natural \+ 30 from items/);
    await shows('.planner-table tbody tr:last-child td', () => String(left()));
    // The run without a picked character is not counted until ticked.
    const unsure = page.locator('.planner-run', { hasText: 'Draupnir Cave' });
    assert.match(await unsure.innerText(), /You have not picked the character you bring\.[\s\S]*Not counted/);
    await shot(page, 'planner');
    await unsure.locator('input').check();
    await page.locator('.planner-run', { hasText: 'Draupnir Cave' }).getByText('Counted', { exact: true }).waitFor();
    await shows(usable, () => '≈' + most(2));
    await shows('.planner-table tbody tr:last-child td', () => String(left(2)));
    await page.locator('.planner-run input').uncheck();
    await shows(usable, () => '≈' + most());
    // Expected Odyle is a scenario: it says what would change and leaves the answer alone.
    await page.locator('#planner-reward-form [name="amount"]').fill('500');
    await page.locator('#planner-reward-form [name="at"]').fill(await local(start + 60 * minute));
    await page.locator('#planner-reward-form [type="submit"]').click();
    await shows('.planner-scenario-result', () => 'If you get them, you can spend about 120 Odyle now');
    await shows(usable, () => '≈' + most());
    await shot(page, 'planner-scenario');
    // A form being filled in survives the page's own redraws.
    await page.locator('#planner-reward-form [name="amount"]').fill('77');
    await report('Planned', 80, 30);
    await shows('.planner-table tbody tr', () => '80 natural + 30 from items');
    assert.equal(await page.locator('#planner-reward-form [name="amount"]').inputValue(), '77');
    await page.locator('[data-planner-drop]').click();
    assert.equal(await page.locator('.planner-scenario-result').count(), 0);
    // A reserve out of reach: nothing to spare, and by how much it falls short.
    await field('reserve', '5000');
    await shows('.planner-answer', () => 'Nothing to spare: even if you spend nothing now, your reserve on');
    await shows(usable, () => '≈0');
    await shot(page, 'planner-short');
    // Its warnings are readable on the ivory panels of the default skin, on a light page and on a dark one.
    const worn = await page.evaluate(() => document.documentElement.dataset.skin || '');
    for (const skin of ['', 'porcelain', 'emerald']) {
      await page.evaluate(id => {
        if (id) document.documentElement.dataset.skin = id;
        else delete document.documentElement.dataset.skin;
      }, skin);
      const { violations } = await new AxeBuilder({ page })
        .include('.planner-page')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      assert.deepEqual(
        violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', ')),
        [],
        skin || 'ivory',
      );
      await shot(page, 'planner-short-' + (skin || 'ivory'));
    }
    await page.evaluate(id => {
      if (id) document.documentElement.dataset.skin = id;
      else delete document.documentElement.dataset.skin;
    }, worn);
    // The other character has no run of its own; the runs of another are not its.
    await page.locator('#planner-form [name="character"]').selectOption(other);
    await field('reserve', '0');
    await shows('.planner-answer', () => 'You can spend all 500 Odyle now');
    assert.equal(await page.locator('.planner-table tbody tr', { hasText: 'Fire Temple' }).count(), 0);
    // Nothing typed is kept or sent.
    assert.deepEqual(await kept(), before);
    assert.deepEqual(sent, []);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    assert.deepEqual(
      axe.violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id),
      [],
    );
    // A phone: no part of the page is wider than the screen.
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await shot(page, 'planner-phone');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
  const czech = await open(player, '#/planner', 'cs');
  try {
    await czech.page.getByRole('heading', { name: 'Plánovač.' }).waitFor();
    await czech.page.locator('.planner-answer').waitFor();
    await czech.page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await czech.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await shot(czech.page, 'planner-cs-phone');
    await czech.page.setViewportSize({ width: 1280, height: 900 });
    await shot(czech.page, 'planner-cs');
    assert.deepEqual(czech.errors, []);
  } finally {
    await czech.close();
  }
});

test('a changed announcement shows on an open page at once, without asking the server', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    viewer = await account('News viewer');
  const { page, errors, close } = await open(viewer, '#/tasks');
  try {
    await page.getByRole('heading', { name: 'Daily & weekly' }).first().waitFor();
    const asked = [];
    page.on('request', r => {
      if (/\/api\/odyle\/(announcement|rooms|tasks)/.test(r.url())) asked.push(new URL(r.url()).pathname);
    });
    assert.equal(
      (
        await request(
          '/api/odyle/admin/settings',
          { announcement: 'Maintenance at 08:00 UTC', announcementLevel: 'warning' },
          operator,
        )
      ).status,
      200,
    );
    await page.locator('.announcement.warning', { hasText: 'Maintenance at 08:00 UTC' }).waitFor({ timeout: 3000 });
    assert.equal((await request('/api/odyle/admin/settings', { announcement: '' }, operator)).status, 200);
    await page.locator('.announcement').waitFor({ state: 'detached', timeout: 3000 });
    assert.deepEqual(asked, []);
    assert.deepEqual(errors, []);
  } finally {
    await close();
    await request('/api/odyle/admin/settings', { announcement: '' }, operator);
  }
});
test('an open room checks no health while live, waits while hidden and draws its own changes from their answers', async () => {
  const [lead, mate] = await Promise.all([account('Quiet lead'), account('Quiet mate')]);
  const created = (await request('/api/odyle/create', { name: 'Quiet room' }, lead)).data,
    roomId = created.room.id;
  assert.equal((await request('/api/odyle/join', { code: created.invites[0].code }, mate)).status, 200);
  // The join's room news (sent 150 ms later) is out before the page subscribes; on a slow
  // machine it could otherwise arrive after, and the page would rightly fetch the room once.
  await delay(1000);
  const { page, errors, close } = await open(lead, '#/room/' + roomId);
  try {
    await page.locator('.room-page h1').waitFor();
    // The realtime stream reconnecting is noted too: the page then fetches the room once to catch up.
    const asked = [];
    page.on('request', r => {
      const path = new URL(r.url()).pathname;
      if (/^\/api\/(health|odyle\/(snapshot|announcement))/.test(path))
        asked.push(path.split('/').slice(0, 4).join('/'));
      else if (path === '/api/realtime' && r.resourceType() === 'eventsource') asked.push('reconnect');
    });
    // Realtime is connected, so no health checks; the snapshot already brought the announcement, and
    // the room is fetched again only to catch up after a reconnect (a busy CI machine drops it at times).
    await delay(21000);
    const reconnects = asked.filter(p => p === 'reconnect').length;
    assert.deepEqual(
      asked.filter(p => p !== 'reconnect' && p !== '/api/odyle/snapshot'),
      [],
    );
    assert.ok(
      asked.filter(p => p === '/api/odyle/snapshot').length <= reconnects,
      `${asked.join(', ')}: the room was fetched without a reconnect`,
    );
    asked.length = 0;
    // A hidden tab leaves room news for later and catches up as soon as it is shown.
    const visibility = hidden =>
      page.evaluate(h => {
        for (const [name, value] of [
          ['hidden', h],
          ['visibilityState', h ? 'hidden' : 'visible'],
        ])
          Object.defineProperty(document, name, { configurable: true, get: () => value });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await visibility(true);
    assert.equal(
      (await request('/api/odyle/wishlist', { roomId, dungeon: 'Fire Temple', wanted: true }, mate)).status,
      200,
    );
    await delay(2000);
    assert.deepEqual(
      asked.filter(p => p !== 'reconnect'),
      [],
    );
    assert.equal(await page.locator('.wishlist:not(.runs) .wish-row').count(), 0);
    await visibility(false);
    await page.locator('.wishlist:not(.runs) .wish-row', { hasText: 'Fire Temple' }).waitFor();
    assert.deepEqual(
      asked.filter(p => p !== 'reconnect'),
      ['/api/odyle/snapshot'],
    );
    // The page's own change shows from the route's answer, even while snapshots fail.
    await page.route('**/api/odyle/snapshot/**', route => route.abort());
    // From the keyboard: the redraw keeps the focus on the dungeon's button, now Remove me (#199).
    await page.locator('[data-wish="Fire Temple"][data-wanted="true"]').focus();
    await page.keyboard.press('Enter');
    await page.locator('[data-wish="Fire Temple"][data-wanted="false"]').waitFor();
    assert.match(await page.locator('.wishlist .wish-row').first().innerText(), /2 members need it/);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.wish), 'Fire Temple');
    await page.unroute('**/api/odyle/snapshot/**');
    // An answer that arrives after leaving the room is not drawn over the next page.
    let answered;
    const answer = new Promise(r => {
      answered = r;
    });
    await page.route('**/api/odyle/rename', async route => {
      await delay(1500);
      await route.continue();
      setTimeout(answered, 300);
    });
    await page.locator('[data-action="room-settings"]').click();
    await page.locator('#rename-form [name=name]').fill('Late name');
    await page.locator('#rename-form [type=submit]').click();
    await page.keyboard.press('Escape');
    await navigate(page, 'library');
    await page.locator('.heading-actions [data-action="desktop"]').waitFor();
    await answer;
    await delay(300);
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).hash, '/');
    assert.equal(await page.locator('.room-page h1').count(), 0);
    assert.equal(await page.locator('#modal[open] #rename-form').count(), 0);
    await page.locator('.heading-actions [data-action="desktop"]').waitFor();
    await page.unroute('**/api/odyle/rename');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test("a room's card shows its place, PvP and every entry count without cutting a line off", async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    record = async (collection, data) => {
      const res = await request(`/api/collections/${collection}/records`, data, operator);
      assert.equal(res.status, 200, JSON.stringify(res.data));
      return res.data;
    };
  const lead = await account('Card filler'),
    roomId = (await request('/api/odyle/create', { name: 'Full cards' }, lead)).data.room.id,
    at = new Date().toISOString(),
    count = (base, bonus) => ({ base, bonus, at }),
    location = { map: 1110, x: 1, y: 2, z: 3, at },
    pvp = { kills: 12044, assists: 9, deaths: 10165 };
  // Everything a card can hold at once, the widest numbers, and a place or PvP alone.
  for (const [i, lines] of [{ location, pvp }, { location }, { pvp }].entries()) {
    const player = i ? await account('Card filler ' + i) : lead,
      c = await record('characters', {
        user: player.record.id,
        characterName: 'Full' + 'abc'[i],
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        value: 12345,
        parts: { base: 60, bonus: 12285 },
        confirmed: true,
        valid: true,
        source: 'packet',
        lastReadingAt: at,
        lastSeenAt: at,
        main: true,
        keys: { nightmare: count(14, 27), ludra: count(1, 10) },
        ...lines,
      });
    await record('server_counts', {
      user: player.record.id,
      region: 'GLOBAL_EU',
      server: 'Lumiel',
      counts: { shugo: count(21, 13), invasion: count(10, 0), daily: count(14, 30), ascension: count(13, 30) },
    });
    if (i) await record('room_members', { room: roomId, user: player.record.id, role: 'reporter' });
    assert.equal(
      (await request('/api/odyle/sharing', { roomId, characterId: c.id, enabled: true }, player)).status,
      200,
    );
  }
  for (const language of ['en', 'cs']) {
    const { page, errors, close } = await open(lead, '#/room/' + roomId, language);
    try {
      await page.locator('.deck-card .entries-line').nth(2).waitFor();
      const cards = await page.locator('.deck-card').evaluateAll(list =>
        list.map(card => {
          const box = card.querySelector('.deck-lines').getBoundingClientRect(),
            foot = card.querySelector('.deck-foot').getBoundingClientRect(),
            parts = [...card.querySelectorAll('.deck-lines *:not(.sr-only)')].map(x => x.getBoundingClientRect());
          return {
            counts: card.querySelectorAll('.entry-count').length,
            above: Math.min(...parts.map(p => p.top)) - box.top,
            below: Math.min(box.bottom, foot.top) - Math.max(...parts.map(p => p.bottom)),
            right:
              box.right -
              Math.max(
                ...[...card.querySelectorAll('.entry-numbers, .pvp-count')].map(x => x.getBoundingClientRect().right),
              ),
          };
        }),
      );
      assert.equal(cards.length, 3);
      for (const card of cards)
        assert.ok(
          card.counts === 6 && card.above >= 0 && card.below >= 0 && card.right >= -0.5,
          `${language}: a line is cut off: ${JSON.stringify(card)}`,
        );
      await shot(page, 'room-full-cards-' + language);
      assert.deepEqual(errors, []);
    } finally {
      await close();
    }
  }
});

test('the daily and weekly checklist adds, ticks, renames, orders and removes tasks', async () => {
  const user = await account('Checklist owner');
  const { page, errors, close } = await open(user, '#/tasks');
  try {
    await page.getByRole('heading', { name: 'Daily & weekly.' }).waitFor();
    for (const title of ['Daily dungeon', 'Arena']) {
      await page.locator('#task-form-daily [name=title]').fill(title);
      await page.locator('#task-form-daily [type=submit]').click();
      await page.locator('.task-panel .task-row', { hasText: title }).waitFor();
    }
    const titles = () => page.locator('.task-panel').first().locator('.task-text strong').allInnerTexts();
    assert.deepEqual(await titles(), ['Daily dungeon', 'Arena']);
    await page.locator('.task-panel .task-main', { hasText: 'Daily dungeon' }).click();
    await page.locator('.task-row.done', { hasText: 'Daily dungeon' }).waitFor();
    assert.match(await page.locator('.task-panel').first().locator('h2').innerText(), /1 \/ 2/);
    await page.locator('.task-row', { hasText: 'Arena' }).locator('[data-move="up"]').click();
    await page.waitForFunction(() => document.querySelector('.task-panel .task-text strong')?.textContent === 'Arena');
    await page.locator('.task-row', { hasText: 'Arena' }).locator('[data-edit-task]').click();
    await page.locator('#task-edit-form [name=title]').fill('Arena x3');
    await page.locator('#task-edit-form [type=submit]').click();
    await page.locator('.task-row', { hasText: 'Arena x3' }).waitFor();
    assert.deepEqual(await titles(), ['Arena x3', 'Daily dungeon']);
    await shot(page, 'tasks');
    await page.locator('.task-row', { hasText: 'Arena x3' }).locator('[data-remove-task]').click();
    assert.match(await page.locator('#modal').innerText(), /Remove Arena x3\?/);
    await page.locator('#modal [data-confirm-remove-task]').click();
    await page.waitForFunction(() => document.querySelectorAll('.task-panel:first-child .task-row').length === 1);
    assert.deepEqual(
      (await request('/api/odyle/tasks', undefined, user, 'GET')).data.tasks.map(t => t.title),
      ['Daily dungeon'],
    );
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('a list fetched before a task was saved does not bring the old one back', async () => {
  const user = await account('Checklist racer');
  await request('/api/odyle/task', { title: 'Arena', cadence: 'daily' }, user);
  const { page, errors, close } = await open(user);
  try {
    // Once the page hears the account's news, so none of what follows is missed.
    const listening = page.waitForResponse(
      r => r.url().endsWith('/api/realtime') && r.request().method() === 'POST' && r.ok(),
    );
    await page.reload();
    await listening;
    await navigate(page, 'tasks');
    await page.locator('.task-row', { hasText: 'Arena' }).waitFor();
    // Every first title of the daily list from here on, also one shown for a moment only.
    await page.evaluate(() => {
      window.titlesShown = [];
      new MutationObserver(() => {
        const title = document.querySelector('.task-panel .task-text strong')?.textContent;
        if (title && title !== window.titlesShown.at(-1)) window.titlesShown.push(title);
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    let release, sent;
    const gate = new Promise(resolve => (release = resolve)),
      asked = new Promise(resolve => (sent = resolve));
    await page.route(
      '**/api/odyle/tasks',
      async route => {
        const response = await route.fetch();
        sent();
        await gate;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    // News of a task added elsewhere fetches the list; meanwhile a task is renamed here.
    await request('/api/odyle/task', { title: 'Elsewhere', cadence: 'weekly' }, user);
    await asked;
    await page.locator('[data-edit-task]').first().click();
    await page.locator('#task-edit-form [name=title]').fill('Arena x3');
    await page.locator('#task-edit-form [type=submit]').click();
    await page.locator('.task-row', { hasText: 'Arena x3' }).waitFor();
    release();
    await page.locator('.task-row', { hasText: 'Elsewhere' }).waitFor();
    await delay(500);
    const shown = await page.evaluate(() => window.titlesShown);
    assert.deepEqual(shown.slice(shown.indexOf('Arena x3')), ['Arena x3']);
    // The other way round: the list comes while a tick is still on its way to the server.
    let send;
    const held = new Promise(resolve => (send = resolve));
    await page.route(
      '**/api/odyle/task',
      async route => {
        await held;
        await route.continue();
      },
      { times: 1 },
    );
    await page.locator('.task-row', { hasText: 'Arena x3' }).locator('.task-main').click();
    const listed = page.waitForResponse('**/api/odyle/tasks');
    await request('/api/odyle/task', { title: 'Elsewhere too', cadence: 'weekly' }, user);
    await listed;
    await delay(500);
    assert.ok(await page.locator('.task-row', { hasText: 'Arena x3' }).locator('input[data-task]').isChecked());
    send();
    await page.locator('.task-row.done', { hasText: 'Arena x3' }).waitFor();
    await page.locator('.task-row', { hasText: 'Elsewhere too' }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('each character keeps its own checklist, filled from the Global list, and the navigation says what is left (#38)', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    user = await account('Alt keeper');
  const session = (await request('/api/odyle/session', {}, user)).data;
  await request(
    '/api/odyle/report',
    {
      sessionId: session.sessionId,
      characterName: 'Altie',
      server: 'Lumiel',
      region: 'GLOBAL_EU',
      source: 'packet',
      parserVersion: 'test-fixture-v1',
      confirmed: true,
      sequence: 1,
      value: 10,
    },
    user,
  );
  assert.equal(
    (
      await request(
        '/api/odyle/admin/settings',
        {
          taskTemplates: [
            { title: 'Nightmare', cadence: 'weekly' },
            { title: 'Daily dungeon', cadence: 'daily' },
          ],
        },
        operator,
      )
    ).status,
    200,
  );
  const { page, errors, close } = await open(user, '#/tasks');
  try {
    await page.getByRole('heading', { name: 'Daily & weekly.' }).waitFor();
    // The account's list first; a task added there stays there.
    assert.equal(await page.locator('[data-task-scope=""]').getAttribute('aria-pressed'), 'true');
    await page.locator('#task-form-daily [name=title]').fill('Arena');
    await page.locator('#task-form-daily [type=submit]').click();
    await page.locator('.task-panel .task-row', { hasText: 'Arena' }).waitFor();
    // The character's list: empty, filled from the Global list in one go.
    await page.locator('.task-scopes button', { hasText: 'Altie' }).click();
    await page.waitForFunction(() =>
      document.querySelector('.task-scopes [aria-pressed="true"]')?.textContent.startsWith('Altie'),
    );
    assert.equal(await page.locator('.task-panel .task-row').count(), 0);
    assert.match(await page.locator('.task-size').innerText(), /^0 of 40 tasks in this list$/);
    await page.locator('[data-action="task-templates"]').click();
    assert.match(await page.locator('#modal h2, #modal h3, #modal-title').first().innerText(), /Add to Altie/);
    await page.locator('#task-templates-form [type=submit]').click();
    assert.match(
      await page.locator('#task-templates-form .form-error[role=alert]').innerText(),
      /Choose tasks from the Global list\./,
    );
    for (const title of ['Nightmare', 'Daily dungeon'])
      await page.locator('#task-templates-form .check-row', { hasText: title }).locator('input').check();
    await page.locator('#task-templates-form [type=submit]').click();
    await toast(page).filter({ hasText: '2 tasks added.' }).waitFor();
    assert.deepEqual(await page.locator('.task-panel .task-text strong').allInnerTexts(), [
      'Daily dungeon',
      'Nightmare',
    ]);
    // What is left: per list on its button, in all lists on the navigation.
    assert.match(await page.locator('.task-scopes button', { hasText: 'Account' }).innerText(), /1 left/);
    assert.match(await page.locator('.task-scopes button', { hasText: 'Altie' }).innerText(), /2 left/);
    assert.equal(await page.locator('.sidebar [data-action="tasks"] .nav-badge').innerText(), '3');
    await page.locator('.task-panel .task-main', { hasText: 'Nightmare' }).click();
    await page.waitForFunction(
      () => document.querySelector('.sidebar [data-action="tasks"] .nav-badge')?.textContent === '2',
    );
    await shot(page, 'tasks-character');
    // Added again: the list keeps one of each.
    await page.locator('[data-action="task-templates"]').click();
    assert.equal(await page.locator('#task-templates-form input:checked:disabled').count(), 2);
    await page.keyboard.press('Escape');
    const saved = (await request('/api/odyle/tasks', undefined, user, 'GET')).data.tasks.map(t => [
      t.title,
      t.characterName,
    ]);
    assert.deepEqual(saved.sort(), [
      ['Arena', ''],
      ['Daily dungeon', 'Altie'],
      ['Nightmare', 'Altie'],
    ]);
    assert.deepEqual(errors, []);
  } finally {
    await close();
    await request('/api/odyle/admin/settings', { taskTemplates: [] }, operator);
  }
});

test('the account page lists paired PCs, removes one and signs out everywhere', async () => {
  const user = await account('PC owner');
  const key = (await request('/__test__/paired-app', { user: user.record.id, name: 'GAMING-PC' })).data.deviceKey;
  const { page, errors, close } = await open(user, '#/account');
  try {
    await page.locator('.device-row', { hasText: 'GAMING-PC' }).waitFor();
    await shot(page, 'account-devices');
    // Pairing shows a one-time connection link and the download.
    await page.locator('.account-page [data-action="desktop"]').click();
    assert.match(
      await page.locator('#modal [data-copied]').first().getAttribute('data-copy'),
      /#odyle-pair=[A-Z2-9]{16}$/,
    );
    assert.match(await page.locator('#modal .app-panel').innerText(), /Open the latest release/);
    await page.keyboard.press('Escape');
    await page.locator('[data-forget-device]').click();
    await page.locator('#modal [data-confirm-forget-device]').click();
    await toast(page).filter({ hasText: 'The PC was unpaired.' }).waitFor();
    assert.equal(await page.locator('.device-row').count(), 0);
    assert.equal((await request('/api/odyle/desktop-sign-in', { deviceKey: key })).status, 401);
    await page.locator('[data-action="sign-out-everywhere"]').click();
    await page.locator('#modal [data-action="confirm-sign-out-everywhere"]').click();
    await toast(page).filter({ hasText: 'Signed out everywhere else' }).waitFor();
    assert.equal((await request('/api/odyle/rooms', undefined, user, 'GET')).status, 401);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('notifications are kept for the account, reach its other tabs and time the browser run reminders', async () => {
  const lead = await account('Reminded lead');
  const roomId = (await request('/api/odyle/create', { name: 'Reminder room' }, lead)).data.room.id;
  // A run in 100 minutes, which its planner goes to: the default 15 minutes do not remind yet.
  assert.equal(
    (
      await request(
        '/api/odyle/plan',
        { roomId, dungeon: 'Fire Temple', startsAt: new Date(Date.now() + 100 * 60000).toISOString() },
        lead,
      )
    ).status,
    200,
  );
  // This browser's push service is one on this machine (test backends may post there).
  const { page, errors, close } = await open(lead, '#/account'),
    other = await open(lead, '#/account'),
    service = await pushService();
  try {
    // Notifications allowed: headless browsers may report them blocked even when granted, so the
    // page is told they are, and what it shows is recorded below.
    await page.context().grantPermissions(['notifications'], { origin: url });
    await page.context().addInitScript(
      ([endpoint, keys]) => {
        if (window.Notification) {
          Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
          Notification.requestPermission = async () => 'granted';
        }
        if (!window.PushManager) return;
        let current = null;
        const subscription = {
          endpoint,
          toJSON: () => ({ endpoint, keys }),
          unsubscribe: async () => {
            current = null;
            return true;
          },
        };
        PushManager.prototype.getSubscription = async () => current;
        PushManager.prototype.subscribe = async () => (current = subscription);
      },
      [service.endpoint, service.keys],
    );
    await page.reload();
    await page.getByRole('heading', { name: 'Account & data.' }).waitFor();
    await page.evaluate(() => {
      window.shown = [];
      const record = title => {
        window.shown.push(title);
        return Promise.resolve();
      };
      if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = record;
      window.Notification = class extends window.Notification {
        constructor(title, options) {
          super(title, options);
          record(title);
        }
      };
    });
    assert.match(await page.locator('#notifications-form').innerText(), /This browser may show them\./);
    await other.page.getByRole('heading', { name: 'Account & data.' }).waitFor();
    // Two hours instead of 15 minutes, no Windows tray, quiet hours at night.
    const form = page.locator('#notifications-form');
    const chip = minutes => form.locator(`.chip-check:has(input[value="${minutes}"])`);
    await chip(15).click();
    await chip(120).click();
    await form.locator('[name=tray]').uncheck();
    // Quiet hours later today, so they never silence this test.
    const [quietFrom, quietTo] = await page.evaluate(() =>
      [2, 3].map(hours => new Date(Date.now() + hours * 3600000).toTimeString().slice(0, 5)),
    );
    await form.locator('[name=quietFrom]').fill(quietFrom);
    await form.locator('[name=quietTo]').fill(quietTo);
    await form.locator('[type=submit]').click();
    await toast(page).filter({ hasText: 'Notifications saved.' }).waitFor();
    const saved = (await request('/api/odyle/account', undefined, lead, 'GET')).data.notifications;
    assert.deepEqual(
      [saved.leadMinutes, saved.channels.tray, saved.quiet.from, saved.quiet.to, saved.saved],
      [[120], false, quietFrom, quietTo, true],
    );
    assert.equal(saved.quiet.timeZone, await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone));
    // The other tab hears of it at once, and this one reminds of the run within the 2 hours.
    await other.page
      .locator('#notifications-form .chip-check input[value="120"]:checked')
      .waitFor({ state: 'attached' });
    assert.equal(await other.page.locator('#notifications-form [name=tray]').isChecked(), false);
    await page.waitForFunction(() => window.shown.length > 0, null, { timeout: 15000 });
    const shown = await page.evaluate(() => window.shown);
    assert.equal(shown.length, 1);
    assert.match(shown[0], /^Fire Temple starts in 1h (39|40)m$/);
    // Push on this device: the browser subscribes, the server keeps it and a test arrives, encrypted for it.
    await form.locator('[data-action="push-on"]').click();
    await toast(page).filter({ hasText: 'Push notifications are on for this device.' }).waitFor();
    assert.match(
      await form.innerText(),
      /This device takes push notifications\.[\s\S]*Push is on for 1 device: \w[\w ]* on \w+/,
    );
    await form.locator('[data-action="push-test"]').click();
    await toast(page).filter({ hasText: 'Sent a test to 1 device.' }).waitFor();
    assert.equal(service.received.at(-1).message.title, 'Odyle notifications work');
    // The service worker shows what a push service brings, and its click opens the page it names.
    const worker = page.context().serviceWorkers()[0] || (await page.context().waitForEvent('serviceworker'));
    // What it would show is recorded: headless browsers need not display notifications.
    const titles = await worker.evaluate(async () => {
      const shown = [],
        text = JSON.stringify({
          title: 'Fire Temple starts in 15 min',
          body: 'Evening',
          tag: 'push-check',
          page: '#/tasks',
        });
      self.registration.showNotification = async (title, options) => {
        shown.push([title, options.body, options.tag, options.data.page]);
      };
      const event = globalThis.PushEvent
        ? new globalThis.PushEvent('push', { data: text })
        : Object.assign(new globalThis.ExtendableEvent('push'), {
            data: { json: () => JSON.parse(text), text: () => text },
          });
      self.dispatchEvent(event);
      for (let i = 0; i < 20 && !shown.length; i++) await new Promise(done => setTimeout(done, 50));
      return shown;
    });
    assert.deepEqual(titles, [['Fire Temple starts in 15 min', 'Evening', 'push-check', '#/tasks']]);
    // Cap alerts: on in the card, a character 15 Odyle below the cap is told of when the job runs.
    await form.locator('[name=cap]').check();
    await form.locator('[name=capTicks]').selectOption('1');
    await form.locator('[type=submit]').click();
    await toast(page).filter({ hasText: 'Notifications saved.' }).waitFor();
    const session = (await request('/api/odyle/session', {}, lead)).data;
    assert.equal(
      (
        await request(
          '/api/odyle/report',
          {
            sessionId: session.sessionId,
            sequence: 1,
            characterName: 'Nearly',
            server: 'Lumiel',
            region: 'GLOBAL_EU',
            value: 645,
            source: 'packet',
            parserVersion: 'test-fixture-v1',
            confirmed: true,
            base: 545,
            bonus: 100,
            kind: 'snapshot',
          },
          lead,
        )
      ).status,
      200,
    );
    const operator = (await request('/__test__/superuser', { password: 'ui-test-cap-' + Date.now() })).data;
    assert.equal((await runJob('odyle-cap-alerts', operator)).status, 200);
    await page.waitForFunction(() => window.shown.length > 1, null, { timeout: 15000 });
    assert.equal((await page.evaluate(() => window.shown))[1], 'Nearly caps soon');
    // And by push; the minute's run reminders may be pushed around it, so it is looked for, not taken as the last.
    for (let i = 0; i < 50 && !service.received.some(r => r.message.title === 'Nearly caps soon'); i++)
      await delay(100);
    assert.ok(
      service.received.some(r => r.message.title === 'Nearly caps soon'),
      'and by push',
    );
    // Push off on this device.
    await form.locator('[data-action="push-off"]').click();
    await toast(page).filter({ hasText: 'Push notifications are off for this device.' }).waitFor();
    await form.locator('[data-action="push-on"]').waitFor();
    // More than three reminder times are refused in the form.
    for (const minutes of [5, 30, 60]) await chip(minutes).click();
    await form.locator('[type=submit]').click();
    assert.match(await form.locator('.form-error').innerText(), /Choose one to three reminder times\./);
    await shot(page, 'account-notifications');
    assert.deepEqual([...errors, ...other.errors], []);
  } finally {
    await close();
    await other.close();
    service.close();
  }
});
test('the alerts a player chooses are set in the Notifications form and shown in the browser', async () => {
  const lead = await account('Alert chooser'),
    operator = (await request('/__test__/superuser', { password: 'ui-test-alerts-' + Date.now() })).data;
  const catalog = [
    { name: 'Fire Temple', cost: 40 },
    { name: 'Abyssal Forge: Ludra', cost: 80 },
  ];
  assert.equal((await request('/api/odyle/admin/settings', { catalog }, operator)).status, 200);
  const session = (await request('/api/odyle/session', {}, lead)).data;
  let sequence = 0;
  const read = async (base, kind) => {
    const { status, data } = await request(
      '/api/odyle/report',
      {
        sessionId: session.sessionId,
        sequence: ++sequence,
        characterName: 'Chooser',
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        value: base,
        source: 'packet',
        parserVersion: 'test-fixture-v1',
        confirmed: true,
        base,
        bonus: 0,
        kind,
      },
      lead,
    );
    assert.equal(status, 200, JSON.stringify(data));
  };
  await read(5, 'snapshot');
  const { page, errors, close } = await open(lead, '#/account');
  try {
    await page.context().grantPermissions(['notifications'], { origin: url });
    await page.context().addInitScript(() => {
      window.shown = [];
      const record = (title, options) => {
        window.shown.push([title, options.body]);
        return Promise.resolve();
      };
      window.Notification = class {
        static permission = 'granted';
        static requestPermission = async () => 'granted';
        constructor(title, options) {
          record(title, options);
        }
      };
      if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = record;
    });
    await page.reload();
    const form = page.locator('#notifications-form');
    await form.waitFor();
    for (const name of ['short', 'entries'])
      assert.equal(await form.locator(`[name=${name}]`).isChecked(), false, name + ' is off');
    assert.equal(await form.locator('.afford-chip').count(), 0);
    // A pair is kept as it is added; what else was changed stays as it is until the form is saved.
    await form.locator('[name=entries]').check();
    await form.locator('[name=affordDungeon]').selectOption('Fire Temple');
    await form.locator('[data-action="afford-add"]').click();
    await toast(page).filter({ hasText: 'Notifications saved.' }).waitFor();
    await form.locator('.afford-chip').filter({ hasText: 'Chooser · Fire Temple · 40' }).waitFor();
    const saved = async () => (await request('/api/odyle/account', undefined, lead, 'GET')).data.notifications;
    assert.deepEqual(
      (await saved()).affordable.map(p => p.dungeon),
      ['Fire Temple'],
    );
    assert.equal((await saved()).kinds.entries, false);
    assert.equal(await form.locator('[name=entries]').isChecked(), true);
    await form.locator('[name=short]').check();
    await form.locator('[name=entryHours]').selectOption('48');
    await form.locator('[type=submit]').click();
    await page.waitForFunction(() => document.querySelector('[name=entryHours] option[selected]')?.value === '48');
    const now = await saved();
    assert.deepEqual([now.kinds.short, now.kinds.entries, now.entryHours, now.affordable.length], [true, true, 48, 1]);
    // The alert itself: 5 Odyle, then enough.
    const run = async () => assert.equal((await runJob('odyle-player-alerts', operator)).status, 200);
    await run();
    await read(45, 'other');
    await run();
    await page.waitForFunction(() => window.shown.length > 0, null, { timeout: 15000 });
    assert.deepEqual(await page.evaluate(() => window.shown), [
      ['Chooser has enough Odyle', '45 Odyle now, enough for: Fire Temple (40).'],
    ]);
    assert.equal(await form.evaluate(el => el.scrollWidth > el.clientWidth), false, 'nothing sticks out of the form');
    await shot(page, 'account-alerts');
    // One change at a time: while an answer is held, neither another change nor the form goes out.
    const chips = form.locator('.afford-chip'),
      add = form.locator('[data-action="afford-add"]'),
      submit = form.locator('[type=submit]'),
      focused = () => page.evaluate(() => document.activeElement?.innerText || document.activeElement?.name || '');
    let release,
      asked = 0;
    const held = new Promise(done => (release = done));
    await page.route('**/api/odyle/notifications', async route => {
      asked++;
      await held;
      await route.continue();
    });
    await form.locator('[name=affordDungeon]').selectOption('Abyssal Forge: Ludra');
    await add.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.afford').disabled);
    assert.equal(await add.isDisabled(), true);
    assert.equal(await submit.isDisabled(), true);
    await chips.first().click({ force: true });
    await add.click({ force: true });
    await form.evaluate(el => el.requestSubmit());
    release();
    await chips.nth(1).waitFor();
    assert.equal(asked, 1);
    assert.equal(await add.isDisabled(), false);
    assert.match(await focused(), /^Add$/i);
    assert.deepEqual(
      (await saved()).affordable.map(p => p.dungeon),
      ['Fire Temple', 'Abyssal Forge: Ludra'],
    );
    assert.equal((await saved()).kinds.short, true, 'the rest of the settings stays');
    // After an error the controls are back and nothing changed.
    await page.unroute('**/api/odyle/notifications');
    await page.route('**/api/odyle/notifications', route =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Out of order."}' }),
    );
    await chips.first().focus();
    await page.keyboard.press('Enter');
    await toast(page).filter({ hasText: 'Out of order.' }).waitFor();
    assert.equal(await chips.first().isEnabled(), true);
    assert.equal(await submit.isEnabled(), true);
    assert.equal(await chips.count(), 2);
    assert.match(await focused(), /Fire Temple/);
    await page.unroute('**/api/odyle/notifications');
    // A dungeon off the list is shown, stays over a save and can be removed; the keyboard goes on
    // to the next chip, then to the characters.
    assert.equal((await request('/api/odyle/admin/settings', { catalog: catalog.slice(0, 1) }, operator)).status, 200);
    await page.reload();
    await chips.filter({ hasText: 'Chooser · Abyssal Forge: Ludra · no longer in the list' }).waitFor();
    await form.locator('[name=tray]').uncheck();
    await submit.click();
    await toast(page).filter({ hasText: 'Notifications saved.' }).waitFor();
    assert.equal((await saved()).affordable.length, 2);
    await chips.first().focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.afford-chip').length === 1);
    await page.waitForFunction(() => /Ludra/.test(document.activeElement?.innerText));
    await page.keyboard.press('Enter');
    await chips.waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.activeElement?.name === 'affordCharacter');
    assert.deepEqual((await saved()).affordable, []);
    assert.deepEqual(errors, []);
  } finally {
    await close();
    await request('/api/odyle/admin/settings', { catalog: [] }, operator);
  }
});
test('the account page renames, switches to Czech, exports data, deletes characters and the account', async () => {
  const user = await account('Account owner');
  await request('/api/odyle/character', { characterName: 'Doomed', server: 'Lumiel', region: 'GLOBAL_EU' }, user);
  const { page, errors, close } = await open(user, '#/account');
  try {
    await page.getByRole('heading', { name: 'Account & data.' }).waitFor();
    await page.locator('#profile-form [name=displayName]').fill('Renamed owner');
    await page.locator('#profile-form [type=submit]').click();
    await toast(page).filter({ hasText: 'Display name saved.' }).waitFor();
    const download = page.waitForEvent('download');
    await page.locator('[data-action="export"]').click();
    const file = await download;
    assert.match(file.suggestedFilename(), /^odyle-data-\d{4}-\d{2}-\d{2}\.json$/);
    await shot(page, 'account');
    await page.locator('#language-select').selectOption('cs');
    await page.getByRole('heading', { name: 'Účet a data.' }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'cs');
    // The longer Czech notes wrap inside their cards on phones, so the page never scrolls sideways.
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await shot(page, 'account-cs');
    // Characters are deleted from My rooms & characters after confirming.
    await navigate(page, 'library');
    await page.locator('[data-delete-character]').click();
    await page.locator('#modal [data-confirm-delete-character]').click();
    await page.locator('.personal-characters .info-panel').waitFor();
    // Deleting the account needs the display name typed in.
    await page.goto(url + '/#/account');
    await page.locator('[data-action="delete-account"]').waitFor();
    await page.locator('[data-action="delete-account"]').click();
    await page.locator('#delete-confirm').fill('wrong');
    await page.locator('[data-action="confirm-delete-account"]').click();
    assert.equal((await request('/api/odyle/tasks', undefined, user, 'GET')).status, 200);
    await page.locator('#delete-confirm').fill('Renamed owner');
    await page.locator('[data-action="confirm-delete-account"]').click();
    await page.locator('[data-action="discord"]').waitFor();
    assert.equal((await request('/api/odyle/tasks', undefined, user, 'GET')).status, 401);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a skin chosen on the account page colours the dashboard in this browser, before its code runs after a reload', async () => {
  const user = await account('Skin chooser');
  // No service worker, so the reload below fetches the dashboard's code where the test can hold it back;
  // out of every season, so it wears what it chose.
  const { page, errors, close } = await open(user, '#/account', 'en', { serviceWorkers: 'block', at: summerDay });
  const other = await page.context().newPage();
  try {
    await page.locator('.skin-choices').waitFor();
    const skin = p => p.evaluate(() => document.documentElement.dataset.skin ?? '');
    const felt = p => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const ivory = await felt(page);
    assert.equal(await skin(page), '');
    assert.ok(await page.locator('.skin-card [data-skin-choice="ivory"]').isChecked());
    assert.equal(await page.locator('.skin-choice').count(), skins.filter(s => !s.season).length);
    await other.goto(url + '/#/timers');
    await other.locator('.timer-card').first().waitFor();
    // A tile puts its skin on at once, keeps it in the browser and recolours the other tab too.
    const kept = page.waitForResponse(r => r.url().endsWith('/api/odyle/skin'));
    await page.locator('.skin-choice', { hasText: 'Midnight' }).click();
    assert.equal((await kept).status(), 200);
    assert.equal(await skin(page), 'midnight');
    assert.notEqual(await felt(page), ivory);
    assert.equal(await page.evaluate(() => localStorage.getItem('odyle.skin')), 'midnight');
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#0d0c0b');
    await other.waitForFunction(() => document.documentElement.dataset.skin === 'midnight');
    await shot(page, 'account-skin-midnight');
    // public/skin.js puts it on before the dashboard's code: here that code never comes.
    await page.route('**/assets/index-*.js', route => route.abort());
    await page.reload();
    assert.equal(await skin(page), 'midnight');
    await page.unroute('**/assets/index-*.js');
    await page.reload();
    await page.locator('.skin-choices').waitFor();
    assert.ok(await page.locator('.skin-card [data-skin-choice="midnight"]').isChecked());
    // Ivory, the default, takes the attribute off again.
    await page.locator('.skin-choice', { hasText: 'Starlight' }).click();
    assert.equal(await skin(page), 'starlight');
    await page.locator('.skin-choice', { hasText: 'Ivory' }).click();
    assert.equal(await skin(page), '');
    assert.equal(await felt(page), ivory);
    await other.waitForFunction(() => !document.documentElement.dataset.skin);
    assert.deepEqual(errors, []);
  } finally {
    await other.close();
    await close();
  }
});

test('a skin chosen on the account page goes with the account to its other browsers, at once to open ones', async () => {
  const user = await account('Skin traveller');
  // Out of every season, so each browser wears what was chosen.
  const { page, errors, close } = await open(user, '#/account', 'en', { at: summerDay });
  // Another browser of the account (its own storage) on a page of the account, and one signed out.
  const elsewhere = await open(user, '#/account', 'en', { at: summerDay }),
    stranger = await open(null, '#/timers', 'en', { at: summerDay });
  const skin = p => p.evaluate(() => document.documentElement.dataset.skin ?? '');
  try {
    // It hears the account's news once it subscribed to them: loaded again, it does so for sure.
    const subscribed = elsewhere.page.waitForResponse(
      r =>
        r.url().includes('/api/realtime') &&
        r.request().method() === 'POST' &&
        (r.request().postData() || '').includes('odyle.user.'),
    );
    await elsewhere.page.reload();
    await subscribed;
    await elsewhere.page.locator('.skin-choices').waitFor();
    await page.locator('.skin-choices').waitFor();
    await page.locator('.skin-choice', { hasText: 'Emerald' }).click();
    assert.equal(await skin(page), 'emerald');
    // The open browser of the account puts it on at once and keeps it for its next visit.
    await elsewhere.page.waitForFunction(() => document.documentElement.dataset.skin === 'emerald');
    assert.equal(await elsewhere.page.evaluate(() => localStorage.getItem('odyle.skin')), 'emerald');
    assert.ok(await elsewhere.page.locator('.skin-card [data-skin-choice="emerald"]').isChecked());
    assert.equal(await skin(stranger.page), '');
    // A browser signed in later (its kept record from before the choice) wears it from the sign-in's renewal.
    const later = await open(user, '#/', 'en', { at: summerDay });
    try {
      await later.page.waitForFunction(() => document.documentElement.dataset.skin === 'emerald');
      assert.deepEqual(later.errors, []);
    } finally {
      await later.close();
    }
    // Ivory, the default, goes along like the others.
    await page.locator('.skin-choice', { hasText: 'Ivory' }).click();
    await elsewhere.page.waitForFunction(() => !document.documentElement.dataset.skin);
    assert.equal(await elsewhere.page.evaluate(() => localStorage.getItem('odyle.skin')), 'ivory');
    assert.deepEqual(errors, []);
    assert.deepEqual(elsewhere.errors, []);
  } finally {
    await stranger.close();
    await elsewhere.close();
    await close();
  }
});

test('the main pages pass the axe check in every skin', async () => {
  const lead = await account('Skin axe lead');
  const created = (await request('/api/odyle/create', { name: 'Skin axe room' }, lead)).data;
  const profileAt = '#/armory/eu/2304/' + armorer[0];
  const pages = [
    [null, '#/'],
    [null, '#/armory'],
    [null, profileAt],
    [null, profileAt + '/upgrade'],
    [null, profileAt + '/daevanion'],
    [null, '#/demo'],
    [lead, '#/'],
    [lead, '#/room/' + created.room.id],
    [lead, '#/tasks'],
    [lead, '#/account'],
    [lead, '#/timers'],
    [lead, '#/achievements'],
    [lead, '#/fortune'],
    [lead, '#/builds'],
  ];
  const found = [];
  // The lasting skins out of season, Christmas in its season.
  for (const skin of skins.filter(s => s.id !== 'ivory').map(s => s.id))
    for (const [auth, path] of pages) {
      const { page, close } = await open(auth, path, 'en', { at: skin === 'christmas' ? christmasDay : summerDay });
      try {
        await page.evaluate(s => localStorage.setItem('odyle.skin', s), skin);
        await page.reload();
        await page.locator('main').first().waitFor();
        await delay(500);
        assert.equal(await page.evaluate(() => document.documentElement.dataset.skin), skin);
        await shot(
          page,
          `skin-${skin}-${auth ? 'in' : 'out'}-${path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'start'}`,
        );
        const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        for (const v of result.violations.filter(v => ['serious', 'critical'].includes(v.impact)))
          found.push(
            `${skin} ${auth ? 'signed in' : 'signed out'} ${path}: ${v.id} (${v.nodes.length}) ${v.nodes
              .slice(0, 2)
              .map(n => n.target.join(' '))
              .join(' | ')}`,
          );
      } finally {
        await close();
      }
    }
  assert.deepEqual(found, []);
});

test('in its season everyone wears Christmas, hears of it once and can turn it off with Look for the season', async () => {
  const user = await account('Season wearer'),
    season = seasonOn(christmasDay).id;
  const { page, errors, close } = await open(user, '#/', 'en', { at: christmasDay, seasonNote: true });
  // Another browser of the account on a page of the account (pages open to anyone hear no account
  // news), which saw the note already.
  const elsewhere = await open(user, '#/account', 'en', { at: christmasDay });
  const skin = p => p.evaluate(() => document.documentElement.dataset.skin ?? '');
  const look = p => p.locator(`${lookPlace} .skin-menu`);
  try {
    const subscribed = elsewhere.page.waitForResponse(
      r =>
        r.url().includes('/api/realtime') &&
        r.request().method() === 'POST' &&
        (r.request().postData() || '').includes('odyle.user.'),
    );
    await elsewhere.page.reload();
    await subscribed;
    // Over the skin it would wear otherwise, with a note above the page that says until when.
    const note = page.locator('.season-note');
    await note.waitFor();
    assert.equal(await skin(page), 'christmas');
    assert.equal(await skin(elsewhere.page), 'christmas');
    assert.match(await note.innerText(), /Merry Christmas!.*until 6 January/s);
    assert.equal(await elsewhere.page.locator('.season-note').count(), 0);
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#2c0b12');
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    assert.deepEqual(
      result.violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id),
      [],
    );
    await shot(page, 'season-christmas');
    // Look, above the membership, offers it with the lasting skins, and it is the one on.
    await look(page).locator('summary').click();
    assert.deepEqual(
      await look(page).locator('.skin-menu-choice').allInnerTexts(),
      skins.map(s => s.name()),
    );
    assert.ok(await look(page).locator('[data-skin-choice="christmas"]').isChecked());
    await page.keyboard.press('Escape');
    assert.equal(await look(page).getAttribute('open'), null);
    // Back to my look: the skin chosen before, for this season, in every browser of the account.
    const kept = page.waitForResponse(r => r.url().endsWith('/api/odyle/skin'));
    await note.getByRole('button', { name: 'Back to my look' }).click();
    const answer = await kept;
    assert.equal(answer.status(), 200);
    assert.deepEqual(JSON.parse(answer.request().postData()), { skin: 'ivory', season });
    assert.equal(await skin(page), '');
    assert.equal(await page.locator('.season-note').count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('odyle.seasonSkinOff')), season);
    await elsewhere.page.waitForFunction(() => !document.documentElement.dataset.skin);
    await page.reload();
    await look(page).waitFor();
    assert.equal(await skin(page), '');
    assert.equal(await page.locator('.season-note').count(), 0);
    // A lasting skin chosen with Look stays for the season; Christmas chosen with it comes back everywhere.
    await look(page).locator('summary').click();
    await look(page).locator('.skin-menu-choice', { hasText: 'Midnight' }).click();
    assert.equal(await skin(page), 'midnight');
    await elsewhere.page.waitForFunction(() => document.documentElement.dataset.skin === 'midnight');
    await look(page).locator('.skin-menu-choice', { hasText: 'Christmas' }).click();
    assert.equal(await skin(page), 'christmas');
    await elsewhere.page.waitForFunction(() => document.documentElement.dataset.skin === 'christmas');
    assert.ok(await look(elsewhere.page).locator('[data-skin-choice="christmas"]').isChecked());
    // After the season the account wears what it chose last, and Look no longer offers Christmas.
    const after = await open(user, '#/', 'en', { at: summerDay, seasonNote: true });
    try {
      await after.page.waitForFunction(() => document.documentElement.dataset.skin === 'midnight');
      await look(after.page).locator('summary').click();
      assert.equal(await look(after.page).locator('.skin-menu-choice').count(), skins.filter(s => !s.season).length);
      assert.equal(await after.page.locator('.season-note').count(), 0);
      assert.deepEqual(after.errors, []);
    } finally {
      await after.close();
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(elsewhere.errors, []);
  } finally {
    await elsewhere.close();
    await close();
  }
});

test('a signed-out browser wears Christmas in its season, says so once and keeps it when the note is closed', async () => {
  const { page, errors, close } = await open(null, '#/', 'cs', { at: christmasDay, seasonNote: true });
  try {
    const note = page.locator('.season-note');
    await note.waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.skin), 'christmas');
    assert.match(await note.innerText(), /Veselé Vánoce!.*do 6\. ledna/s);
    await note.getByRole('button', { name: 'Skrýt tuto zprávu' }).click();
    assert.equal(await note.count(), 0);
    await page.reload();
    await page.locator('main').first().waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.skin), 'christmas');
    assert.equal(await page.locator('.season-note').count(), 0);
    // Turned off without an account: this browser only, until the season is over.
    await page.locator(`${lookPlace} .skin-menu summary`).click();
    await page.locator(`${lookPlace} .skin-menu-choice`, { hasText: 'Hvězdná noc' }).click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.skin), 'starlight');
    await page.reload();
    await page.locator('main').first().waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.skin), 'starlight');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('pairing shows one link with a countdown, confirms the PC it paired and names the reader', async () => {
  const user = await account('Pairing player');
  const { page, errors, close } = await open(user, '#/');
  // The open dialog's link: a closed dialog keeps its old content until it opens again.
  const linkOf = () => page.locator('#modal[open] .link-field').inputValue();
  // Every new link the page asks the server for.
  const asked = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/api/odyle/desktop-code')) asked.push(request.url());
  });
  try {
    await page.locator('.personal-characters .reader-button', { hasText: 'Connect reader' }).click();
    const first = await linkOf();
    assert.match(first, /#odyle-pair=[A-Z2-9]{16}$/);
    // Open in Odyle hands the same link to the Windows app.
    assert.equal(
      await page.locator('#modal .pairing-open a').getAttribute('href'),
      'odyle://pair?link=' + encodeURIComponent(first),
    );
    assert.match(await page.locator('#modal .scope-note').innerText(), /unofficial fan project/);
    // The countdown runs while the dialog is open.
    const left = await page.locator('#modal [data-pair-expires]').innerText();
    assert.match(left, /^[45]:\d\d$/);
    await page.waitForFunction(
      before => document.querySelector('#modal [data-pair-expires]')?.textContent !== before,
      left,
    );
    await shot(page, 'pairing');
    // The unused link comes back after closing the dialog and after a reload, instead of a new one.
    await page.keyboard.press('Escape');
    await page.locator('#modal:not([open])').waitFor({ state: 'attached' });
    await page.locator('.personal-characters .reader-button').click();
    assert.equal(await linkOf(), first);
    assert.equal(asked.length, 1, 'the dialog opened again asks for no new link: ' + JSON.stringify(errors));
    await page.reload();
    await page.locator('.personal-characters .reader-button').click();
    assert.equal(await linkOf(), first);
    assert.equal(asked.length, 1, 'the dialog after a reload asks for no new link: ' + JSON.stringify(errors));
    // A new link replaces the old one on the server too.
    await page.locator('#modal [data-action="new-pairing"]').click();
    await page.waitForFunction(old => {
      const field = document.querySelector('#modal .link-field');
      return field && field.value !== old;
    }, first);
    const link = await linkOf(),
      code = link.split('odyle-pair=')[1];
    assert.equal(
      (await request('/api/odyle/pair', { code: first.split('odyle-pair=')[1], name: 'Old link' })).status,
      400,
    );
    // The Windows app pairs with it: the open dialog names the PC, then the character it reads.
    const paired = (await request('/api/odyle/pair', { code, name: 'UI-DESK' })).data,
      app = { token: paired.token };
    await page.locator('#modal .pairing-done', { hasText: 'Paired with UI-DESK' }).waitFor();
    assert.match(await page.locator('#modal .pairing-done').innerText(), /Waiting for the game/);
    const session = (await request('/api/odyle/session', { deviceKey: paired.deviceKey }, app)).data;
    const reading = await request(
      '/api/odyle/report',
      {
        sessionId: session.sessionId,
        sequence: 1,
        characterName: 'Pairlight',
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        value: 120,
        source: 'packet',
        parserVersion: 'test-fixture-v1',
        confirmed: true,
      },
      app,
    );
    assert.equal(reading.status, 200, JSON.stringify(reading.data));
    await page.locator('#modal .pairing-done', { hasText: 'Reading Pairlight' }).waitFor();
    await shot(page, 'pairing-done');
    await page.locator('#modal [data-action="close-dialog"].button').click();
    // An account whose reader is online is not asked to connect one: the button names the PC.
    await page.locator('.personal-characters .reader-online', { hasText: 'Reader online on UI-DESK' }).waitFor();
    await shot(page, 'reader-online');
    await page.locator('.personal-characters .reader-online').click();
    await page.locator('#modal .pairing-done', { hasText: 'Reader online on UI-DESK' }).waitFor();
    assert.match(await page.locator('#modal .pairing-done').innerText(), /Reading Pairlight/);
    assert.equal(await page.locator('#modal .link-field').count(), 0);
    await page.keyboard.press('Escape');
    const created = (await request('/api/odyle/create', { name: 'Reading room' }, user)).data;
    await request('/api/odyle/heartbeat', { sessionId: session.sessionId }, app);
    await page.goto(url + '/#/room/' + created.room.id);
    // The sidebar says which PC reads; on phones the account menu does.
    if (!(await page.locator('.sidebar').isVisible())) await page.locator('.account-menu:visible summary').click();
    await page.locator('.reader-online:visible', { hasText: 'Reader online on UI-DESK' }).first().waitFor();
    await shot(page, 'room-reader-online');
    // Paused pairing still opens the dialog: it says why and keeps the downloads.
    const operator = (await request('/__test__/superuser', {})).data;
    assert.equal((await request('/api/odyle/admin/settings', { pairingPaused: true }, operator)).status, 200);
    try {
      await navigate(page, 'library');
      await page.locator('.heading-actions [data-action="desktop"]').click();
      await page.locator('#modal .pairing-problem', { hasText: 'Pairing new PCs is paused' }).waitFor();
      assert.match(await page.locator('#modal').innerText(), /download and install the app now/);
      assert.equal(await page.locator('#modal .app-panel').count(), 1);
      await shot(page, 'pairing-paused');
    } finally {
      await request('/api/odyle/admin/settings', { pairingPaused: false }, operator);
    }
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('an unreachable server keeps the sign-in and the connection state follows it', async () => {
  const user = await account('Outage');
  // English whatever the machine's language, as the checks read English text.
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' });
  await context.addInitScript(
    session => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('odyle.account', session);
      }
    },
    JSON.stringify({ token: user.token, record: user.record }),
  );
  const page = await context.newPage();
  try {
    // The server is down at load: the page says so, keeps the sign-in and opens once it answers.
    await page.route('**/api/**', route => route.abort());
    await page.goto(url + '/#/');
    await page.getByRole('heading', { name: 'The Odyle server is out of reach.' }).waitFor();
    await shot(page, 'unreachable');
    assert.ok(await page.evaluate(() => localStorage.getItem('odyle.account')));
    await page.unroute('**/api/**');
    await page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor({ timeout: 15000 });
    await page.locator('.connection.connected:visible').waitFor();
    // Losing the server later flips the indicator without a reload. A server going away
    // ends the realtime stream too, which otherwise stands in for the health check.
    await page.route('**/api/**', route => route.abort());
    assert.equal((await request('/__test__/drop-realtime', {})).status, 200);
    await page.locator('.connection:not(.connected):visible').waitFor({ timeout: 30000 });
    await page.unroute('**/api/**');
    await page.locator('.connection.connected:visible').waitFor({ timeout: 30000 });
  } finally {
    await context.close();
  }
});
test('a page that fails to load says so, replaces the page before it and loads by itself (#173)', async () => {
  const user = await account('Halfway');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' });
  await context.addInitScript(
    session => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('odyle.account', session);
      }
    },
    JSON.stringify({ token: user.token, record: user.record }),
  );
  const page = await context.newPage();
  try {
    // The sign-in refresh works, the page's own request does not (a deploy or a restart).
    await page.route('**/api/odyle/rooms', route =>
      route.fulfill({ status: 502, contentType: 'application/json', body: '{"message":"Bad gateway."}' }),
    );
    await page.goto(url + '/#/');
    await page.getByRole('heading', { name: 'This page could not be loaded.' }).waitFor();
    assert.match(await page.locator('main .intro').innerText(), /The Odyle server did not answer\./);
    await shot(page, 'page-failed');
    await page.unroute('**/api/odyle/rooms');
    await page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor({ timeout: 15000 });
    // Moving on to a page that fails replaces the page before it, and Try again now loads it.
    await page.route('**/api/odyle/tasks', route => route.abort());
    await page.evaluate(() => {
      location.hash = '#/tasks';
    });
    await page.getByRole('heading', { name: 'This page could not be loaded.' }).waitFor();
    assert.equal(await page.locator('.personal-characters').count(), 0);
    await page.unroute('**/api/odyle/tasks');
    await page.locator('[data-action=reload-page]').click();
    await page.getByRole('heading', { name: 'Daily & weekly.' }).waitFor();
  } finally {
    await context.close();
  }
});
test('the privacy notice is a page of the dashboard, and no page loads anything from another site (#39)', async () => {
  const { page, errors, close } = await open(null, '#/');
  const elsewhere = [];
  page.on('request', request => {
    if (new URL(request.url()).host !== `127.0.0.1:${port}`) elsewhere.push(request.url());
  });
  try {
    await page.locator('.welcome-note a[href="./privacy"]').click();
    await page.getByRole('heading', { name: 'Privacy.' }).waitFor();
    const text = await page.locator('.privacy-text').innerText();
    assert.match(text, /odyle\.account/);
    assert.match(text, /odyle\.taskScope/);
    assert.match(text, /no font service or tracker sees your address/);
    assert.equal(
      await page.locator('.privacy-help a[href="https://github.com/oldbear24/odyle-dashboard/issues"]').count(),
      1,
    );
    assert.equal(await page.locator('footer a[href="./privacy"]').count(), 1);
    // The fonts come with the dashboard.
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(
      await page.evaluate(() => [
        document.fonts.check('16px "DM Sans Variable"'),
        document.fonts.check('16px "Manrope Variable"'),
      ]),
      [true, true],
    );
    await page.goto(url + '/#/armory');
    await page.locator('#armory-form').waitFor();
    await shot(page, 'privacy');
    assert.deepEqual(elsewhere, []);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('Discord sign-in offers this page in another browser when its window cannot work', async () => {
  // An app's built-in browser that opens no windows: a note before anything is clicked, then the link to copy.
  const embedded = await browser.newContext({
    viewport: { width: Number(process.env.ODYLE_UI_WIDTH) || 1280, height: 900 },
    locale: 'en-GB',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A.240505.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Instagram 312.0.0.32.112',
  });
  await embedded.addInitScript(() => {
    window.open = () => null;
  });
  try {
    const page = await embedded.newPage(),
      errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url + '/#/join/ABCD-EFGH-2345');
    await page.locator('.in-app-note').waitFor();
    await shot(page, 'signin-in-app');
    await page.locator('[data-action="discord"]').click();
    // The invite link stays whole, so the invite still works in the other browser.
    assert.equal(await page.locator('#modal .link-field').inputValue(), url + '/#/join/ABCD-EFGH-2345');
    assert.equal(await page.locator('#modal [data-copied]').getAttribute('data-copy'), url + '/#/join/ABCD-EFGH-2345');
    assert.match(await page.locator('#modal').innerText(), /could not open here[\s\S]*keeps your invite/);
    await shot(page, 'signin-elsewhere');
    assert.deepEqual(errors, []);
  } finally {
    await embedded.close();
  }
  // A desktop browser gets no note; once the Discord window is open, help waits under the button.
  const { page, errors, close } = await open(null, '#/');
  try {
    await page.locator('[data-action="discord"]').waitFor();
    assert.match(
      await page.locator('.welcome .scope-note').innerText(),
      /not affiliated with or endorsed by NCSOFT[\s\S]*at your own risk/,
    );
    assert.equal(await page.locator('.in-app-note').count(), 0);
    assert.equal(await page.locator('.signin-help').isVisible(), false);
    await page.evaluate(() => {
      window.open = () => ({ location: {}, close() {} });
    });
    await page.locator('[data-action="discord"]').click();
    await page.locator('.signin-help').waitFor();
    // The test backend has no Discord sign-in configured, and the page says so.
    await toast(page).filter({ hasText: 'Discord sign-in needs backend configuration' }).waitFor();
    await page.locator('.signin-help [data-action="open-elsewhere"]').click();
    assert.equal(await page.locator('#modal .link-field').inputValue(), url + '/');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('Discord sign-in opens its window, signs in and joins the room of an invite link', async () => {
  // Stands in for Discord's token and user endpoints; PocketBase still exchanges the code and creates the account.
  const oauth = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/token' && req.method === 'POST') {
      req.resume();
      res.end(JSON.stringify({ access_token: 'test-discord-access', token_type: 'Bearer', expires_in: 3600 }));
    } else if (req.url === '/user' && req.headers.authorization === 'Bearer test-discord-access')
      res.end(
        JSON.stringify({
          id: '100000000000000077',
          username: 'window-tester',
          global_name: 'Window Tester',
          email: 'window@test.invalid',
          verified: true,
        }),
      );
    else {
      res.writeHead(401);
      res.end('{}');
    }
  });
  await new Promise(r => oauth.listen(0, '127.0.0.1', r));
  assert.equal(
    (await request('/__test__/oauth-provider', { url: 'http://127.0.0.1:' + oauth.address().port })).status,
    200,
  );
  const lead = await account('Window lead'),
    created = (await request('/api/odyle/create', { name: 'Window room' }, lead)).data;
  const { page, errors, close } = await open(null, '#/join/' + created.invites[0].code);
  try {
    // Discord's authorize page sends the window straight back with a code for the state it was given.
    await page.context().route('https://discord.com/**', route => {
      const asked = new URL(route.request().url());
      return route.fulfill({
        status: 302,
        headers: {
          location: asked.searchParams.get('redirect_uri') + '?code=test-code&state=' + asked.searchParams.get('state'),
        },
      });
    });
    await page.locator('.join-note').waitFor();
    const opened = page.waitForEvent('popup');
    await page.locator('[data-action="discord"]').click();
    await opened;
    // Signed in with the Discord name, the invite joins at once.
    await page.locator('.room-page h1').waitFor();
    assert.match(page.url(), /\/room\/[a-z0-9]+$/);
    assert.equal(await page.locator('.room-page h1').innerText(), 'Window room');
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem('odyle.account')).record.displayName),
      'Window Tester',
    );
    assert.deepEqual(errors, []);
  } finally {
    await close();
    oauth.close();
  }
});
test('the service worker opens the dashboard without a connection', async () => {
  const { page, errors, close } = await open(null, '#/');
  try {
    await page.locator('[data-action="discord"]').waitFor();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.context().setOffline(true);
    await page.reload();
    await page.locator('[data-action="discord"]').waitFor();
    await page.context().setOffline(false);
    assert.deepEqual(
      errors.filter(e => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e)),
      [],
    );
  } finally {
    await close();
  }
});
test('pages load with their first visit, and a tab from before an update loads the new one once when a page it opens is gone', async () => {
  // Without the service worker, which keeps the files it has fetched.
  const { page, errors, close } = await open(null, '#/', 'en', { serviceWorkers: 'block' });
  try {
    await page.locator('[data-action="discord"]').waitFor();
    // The first page names only the dashboard's start; the pages load when they are opened.
    assert.doesNotMatch(
      await (await fetch(url + '/')).text(),
      /(armory|card|whatsnew|privacy|account|history|pairing|timers|achievements|week|progress)-[\w-]+\.(js|css)/,
    );
    // The server runs a newer build: What's new and the privacy notice of the build this tab
    // started with are gone. Loading the page again brings the new build, whose What's new is there.
    let updated = false,
      loads = 0;
    await page.route('**/assets/whatsnew-*.js', route =>
      updated ? route.continue() : route.fulfill({ status: 404, body: 'gone' }),
    );
    await page.route('**/assets/privacy-*.js', route => route.fulfill({ status: 404, body: 'gone' }));
    await page.reload();
    await page.locator('[data-action="discord"]').waitFor();
    page.on('request', request => {
      if (request.isNavigationRequest()) {
        updated = true;
        loads++;
      }
    });
    await page.locator('footer .version-link').click();
    await page.locator('main.changelog h1').waitFor();
    assert.equal(loads, 1);
    assert.match(
      await page.locator('.changelog-entry.is-current').innerText(),
      new RegExp(dashboardVersion.replace(/\./g, '\\.')),
    );
    // A page that stays gone says so in its place (#173), instead of loading the tab again and again.
    await page.locator('footer .footer-link').click();
    await page.getByRole('heading', { name: 'This page could not be loaded.' }).waitFor();
    assert.match(await page.locator('main .intro').innerText(), /This part of Odyle could not load\./);
    assert.equal(loads, 1);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('room owners connect Discord reminders and a bad webhook says why in the form', async () => {
  const lead = await account('Discord lead'),
    roomId = (await request('/api/odyle/create', { name: 'Discord room' }, lead)).data.room.id;
  const { page, errors, close } = await open(lead, '#/room/' + roomId);
  try {
    await page.locator('[data-action="room-settings"]').click();
    await page.locator('#discord-form [name=webhook]').fill('https://example.com/not-discord');
    await page.locator('#discord-form [type=submit]').click();
    assert.match(await page.locator('#discord-form .form-error[role=alert]').innerText(), /Discord webhook URL/);
    await shot(page, 'room-discord');
    const before = discordPosts;
    await page
      .locator('#discord-form [name=webhook]')
      .fill(discordUrl + '/api/webhooks/123456789012/' + 'b'.repeat(68));
    await page.locator('#discord-form [type=submit]').click();
    await toast(page).filter({ hasText: 'Discord reminders are on' }).waitFor();
    assert.equal(discordPosts, before + 1);
    // Connected: its name in Discord, and when runs are posted (15 minutes until chosen).
    assert.match(
      await page.locator('#modal').innerText(),
      /Reminders are on: each planned run is posted to your Discord channel 15 min before it starts\. Posting as Odyle hook, in English\./,
    );
    assert.match(await page.locator('#modal .discord-status.ok').innerText(), /^Last post delivered /);
    const options = page.locator('#discord-options-form'),
      chip = minutes => options.locator(`.chip-check:has(input[value="${minutes}"])`);
    for (const minutes of [60, 30, 5]) await chip(minutes).click();
    await options.locator('[type=submit]').click();
    assert.match(await options.locator('.form-error[role=alert]').innerText(), /Choose one to three reminder times\./);
    await chip(30).click();
    await chip(5).click();
    await options.locator('[name=startPost]').check();
    await options.locator('[name=readiness]').check();
    await options.locator('[type=submit]').click();
    await toast(page).filter({ hasText: 'Discord reminder settings saved.' }).waitFor();
    assert.match(
      await page.locator('#modal').innerText(),
      /posted to your Discord channel 1 h and 15 min before it starts, and as it starts\./,
    );
    const saved = (await request('/api/odyle/rooms', undefined, lead, 'GET')).data.rooms.find(r => r.id === roomId);
    assert.deepEqual(
      [
        saved.discordLeads,
        saved.discordStartPost,
        saved.discordReadiness,
        saved.discordReminders,
        'discordWebhook' in saved,
      ],
      [[60, 15], true, true, true, false],
    );
    await shot(page, 'room-discord-on');
    await page.locator('#modal [data-action="discord-off"]').click();
    assert.match(await page.locator('#modal').innerText(), /Stop Discord reminders\?/);
    await page.locator('#modal [data-action="confirm-discord-off"]').click();
    await toast(page).filter({ hasText: 'Discord reminders are off.' }).waitFor();
    assert.match(await page.locator('#modal').innerText(), /Post each planned run/);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('an expired sign-in returns to the welcome page', async () => {
  const user = await account('Expiring');
  const { page, close } = await open({ ...user, token: user.token.slice(0, -4) + 'AAAA' }, '#/tasks');
  try {
    await page.locator('[data-action="discord"]').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('odyle.account')), null);
  } finally {
    await close();
  }
});
test('the logo clicked seven times opens the card reading, whose readings win deck colours', async () => {
  const user = await account('Lucky');
  // A character the reader reads brings a reading of the day (and the first reading an achievement's).
  const session = (await request('/api/odyle/session', {}, user)).data;
  await request(
    '/api/odyle/report',
    {
      sessionId: session.sessionId,
      characterName: 'Seer',
      server: 'Lumiel',
      region: 'GLOBAL_EU',
      source: 'packet',
      parserVersion: 'test-fixture-v1',
      confirmed: true,
      sequence: 1,
      value: 600,
      base: 600,
      bonus: 0,
      kind: 'snapshot',
    },
    user,
  );
  const { page, errors, close } = await open(user, '#/');
  try {
    const logo = page.locator('a.brand:visible').first();
    await page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    for (let i = 0; i < 7; i++) await logo.click();
    await page.waitForURL(/\/fortune$/);
    await page.locator('.fortune-page [data-action="fortune-read"]').waitFor();
    const left = Number(await page.locator('.fortune-tile.is-ivory strong').innerText());
    assert.ok(left >= 1, `readings: ${left}`);
    // A quick reading is remembered in this browser.
    await page.locator('[data-action="fortune-quick"]').click();
    await page.locator('[data-action="fortune-quick"][aria-pressed="true"]').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('odyle.fortuneQuick')), 'on');
    // A reading the server refuses gives the button back, with the reason.
    await page.route(
      '**/api/odyle/fortune-read',
      route =>
        route.fulfill({
          status: 400,
          json: {
            message:
              'No readings left. The first character the reader reads each day brings one, and achievements bring more.',
          },
        }),
      { times: 1 },
    );
    await page.locator('[data-action="fortune-read"]').click();
    await toast(page).filter({ hasText: 'No readings left.' }).waitFor();
    await page.locator('[data-action="fortune-read"]').waitFor();
    // The real one: the result shows only once the wheel stops.
    await page.locator('[data-action="fortune-read"]').click();
    await page.locator('.fortune-page.is-playing').waitFor();
    assert.equal(await page.locator('.fortune-history').count(), 0, 'no history before the wheel stops');
    // Five cards turn, the wheel stops and says what came out.
    await page.locator('.fate-outcome:not([hidden])').waitFor({ timeout: 15000 });
    assert.equal(await page.locator('.fortune-slot.is-open').count(), 5);
    assert.match(await page.locator('.fate-result').innerText(), /fortune smiles on you|no fortune/i);
    assert.equal(Number(await page.locator('.fortune-tile.is-ivory strong').innerText()), left - 1);
    assert.equal(await page.locator('.fortune-history tbody tr').count(), 1);
    // A colour won can be worn at once.
    if (await page.locator('.fate-result [data-fortune-wear]').count()) {
      await page.locator('.fate-result [data-fortune-wear]').click();
      await page.locator('.fate-result .prize-worn').waitFor();
    }
    await shot(page, 'fortune');
    // The preview is the deck as rooms show it: strips of the other sample characters over the
    // main one, and a strip brings its card to the front, which keeps the focus and stays there.
    const decked = page.locator('.fortune-collection .deck-preview');
    assert.equal(await decked.locator('.deck-strip').count(), 3);
    assert.match(await decked.locator('.deck-card').getAttribute('class'), /is-main/);
    await decked.locator('[data-preview-pick="preview-ranger"]').click();
    await decked.locator('.deck-card.state-offline:focus').waitFor();
    assert.equal(await decked.locator('.deck-strip.is-main').count(), 1);
    // The line and accent are free: a named colour with a click, one of your own from the field.
    const preview = name =>
      page.locator('.fortune-collection .deck-preview').evaluate((el, n) => el.style.getPropertyValue(n), name);
    await page.locator('.colour-chip[data-kind="line"][data-fortune-wear="line-teal"]').click();
    await page.locator('.colour-chip[data-fortune-wear="line-teal"][aria-pressed="true"]').waitFor();
    assert.equal(await preview('--deck-line'), '#1D6B6A');
    assert.equal(await decked.locator('.deck-card.state-offline').count(), 1, 'the picked card stays in front');
    await page.locator('[data-fortune-colour="accent"]').fill('#e0569b');
    await page.locator('.colour-own.is-worn [data-fortune-colour="accent"]').waitFor();
    assert.equal(await preview('--deck-accent'), '#e0569b');
    // The look is saved as a preset, by its name; it is worn, so there is nothing new to save.
    const presets = page.locator('.preset-group'),
      dialog = page.locator('#modal[open]');
    await presets.locator('.preset-add').click();
    assert.equal(await dialog.locator('[name="name"]').inputValue(), 'Preset 1');
    await dialog.locator('[name="name"]').fill('Teal raid');
    await dialog.locator('[type="submit"]').click();
    await presets.locator('.preset.is-worn', { hasText: 'Teal raid' }).waitFor();
    assert.equal(await dialog.count(), 0);
    assert.equal(await presets.locator('.preset-add').isDisabled(), true);
    // The deck changes and a click on the small card brings the whole look back.
    await page.locator('.colour-chip[data-kind="line"][data-fortune-wear="line-ink"]').click();
    await presets.locator('.preset:not(.is-worn) [data-preset-wear]').waitFor();
    assert.equal(await presets.locator('.preset-add').isDisabled(), false);
    await shot(page, 'fortune-presets');
    const small = await presets.locator('.preset .deck-thumb').first().boundingBox();
    await page.mouse.click(small.x + small.width / 2, small.y + small.height / 2);
    await presets.locator('.preset.is-worn', { hasText: 'Teal raid' }).waitFor();
    assert.equal(await preview('--deck-line'), '#1D6B6A');
    assert.equal(await preview('--deck-accent'), '#e0569b');
    await page.locator('[data-preset-edit]:focus').waitFor();
    // Changed to what the deck wears now, under another name.
    await page.locator('.colour-chip[data-kind="line"][data-fortune-wear="line-ink"]').click();
    await presets.locator('.preset:not(.is-worn) [data-preset-edit]').click();
    await dialog.locator('[name="name"]').fill('Ink raid');
    await dialog.locator('[name="update"]').check();
    await shot(page, 'fortune-preset-dialog');
    await dialog.locator('[type="submit"]').click();
    await presets.locator('.preset.is-worn', { hasText: 'Ink raid' }).waitFor();
    assert.equal(await presets.locator('.preset:not(.is-new)').count(), 1);
    // Deleted after a question; the deck keeps what it wears.
    await presets.locator('[data-preset-edit]').click();
    await dialog.locator('[data-preset-delete]').click();
    await dialog.locator('[data-preset-remove]').click();
    await presets.locator('.preset-add:not([disabled])').waitFor();
    assert.equal(await presets.locator('.preset:not(.is-new)').count(), 0);
    assert.equal(await preview('--deck-accent'), '#e0569b');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
// A PocketBase dashboard tab signed in as the test superuser.
async function superuser() {
  const password = 'ui-test-' + Date.now() + '-Password',
    operator = (await request('/__test__/superuser', { password })).data;
  const tab = await open(null, '_/#/login');
  await tab.page.locator('#login_identity').fill('operator@test.invalid');
  await tab.page.locator('#login_pass').fill(password);
  await tab.page.locator('.auth-with-password-form button.next').click();
  await tab.page.locator('.page-header').first().waitFor();
  return { operator, ...tab };
}
test('superusers keep the data retention, the dungeon catalog, the game rules and the classes and maps, each on its own page', async () => {
  const { operator, page, errors, close } = await superuser();
  const settings = async () => (await request('/api/odyle/admin/settings', undefined, operator, 'GET')).data.settings;
  // Every page saves what it shows and says so.
  const save = async said => {
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText(said).waitFor();
  };
  try {
    await page.goto(url + '/_/#/odyle/retention');
    await page.locator('#odyle-inactive').fill('365');
    // The Odyle history for a year, the places for 90 days, PvP events for 180.
    await page.locator('#odyle-history-days').fill('365');
    await page.locator('#odyle-location-days').fill('90');
    assert.equal(await page.locator('#odyle-pvp-days').inputValue(), '90');
    await page.locator('#odyle-pvp-days').fill('180');
    await page.getByText('Each kill, assist and death of a player with PvP stats on is kept for 180 days').waitFor();
    await page.getByText("Each change of a character's Odyle is kept for 365 days (1 year)").waitFor();
    assert.match(await page.locator('#odyle-inactive').locator('xpath=../..').innerText(), /365 days/);
    // Before saving, the page counts the accounts the next clean-up would delete with that period.
    await page
      .locator('#odyle-inactive')
      .locator('xpath=../..')
      .getByText(/With this period the next run at 03:17 UTC \(.+ here\) would delete/)
      .waitFor();
    await save('Saved how long data is kept.');
    const kept = await settings();
    assert.deepEqual(
      [kept.inactiveAccountDays, kept.historyDays, kept.locationDays, kept.pvpDays],
      [365, 365, 90, 180],
    );
    await shot(page, 'admin-retention');
    await page.goto(url + '/_/#/odyle/dungeons');
    // Dungeons come in from a list typed line by line, as a superuser would, or pasted.
    await page.getByRole('button', { name: 'Add several from a list' }).click();
    await page.locator('#odyle-dungeons').click();
    await page.keyboard.type('Fire Temple\n fire temple \nUdas Temple | 80 | 10 | Sanctuary | unconfirmed\n');
    await page.getByRole('button', { name: 'Add to the catalog' }).click();
    assert.deepEqual(
      await page.locator('.odyle-catalog [id$="-name"]').evaluateAll(inputs => inputs.map(i => i.value)),
      ['Fire Temple', 'Udas Temple'],
    );
    // Then each row is edited in the table: its own cost and party size, a row added and removed again.
    await page.locator('#odyle-dungeon-0-cost').fill('60');
    await page.locator('#odyle-dungeon-0-party').selectOption('5');
    assert.equal(await page.locator('#odyle-dungeon-1-category').inputValue(), 'Sanctuary');
    assert.equal(await page.locator('#odyle-dungeon-1-unconfirmed').isChecked(), true);
    // The combat power of each mode, as a superuser types it: 180k and 220,000 both count.
    await page.locator('#odyle-dungeon-0-power').fill('Normal 180k, Hard 220,000');
    await page.locator('#odyle-dungeon-0-power').blur();
    assert.equal(await page.locator('#odyle-dungeon-0-power').inputValue(), 'Normal 180000, Hard 220000');
    // Thousands with a space or a point read as one number, and what is no combat power is marked.
    for (const [typed, kept, valid] of [
      ['Stage 1 180 500, Stage 2 220.500', 'Stage 1 180500, Stage 2 220500', true],
      ['Normal 180000 Hard 220000', 'Normal 180000 Hard 220000', false],
      ['Stage 1', 'Stage 1', false],
      ['Normal 180k, Hard', 'Normal 180k, Hard', false],
      ['Normal 180 000, Hard 220 000', 'Normal 180000, Hard 220000', true],
    ]) {
      const power = page.locator('#odyle-dungeon-0-power');
      await power.fill(typed);
      await power.blur();
      assert.equal(await power.inputValue(), kept);
      assert.equal(await power.evaluate(el => el.validity.valid), valid, typed);
    }
    await page.getByRole('button', { name: 'Add dungeon' }).click();
    await page.locator('#odyle-dungeon-2-name').fill('Krao Cave');
    await page.getByRole('button', { name: 'Remove Krao Cave' }).click();
    assert.match(
      await page.locator('.odyle-catalog').locator('xpath=../..').innerText(),
      /2 dungeons\. New wishlist entries/,
    );
    await save('Saved the dungeon catalog.');
    await shot(page, 'admin-dungeons');
    await page.goto(url + '/_/#/odyle/settings');
    // The Odyle clock's rules: hours typed in any order, a tick size and the caps.
    assert.equal(await page.locator('#odyle-clock-hours').inputValue(), '1, 4, 7, 10, 13, 16, 19, 22');
    await page.locator('#odyle-clock-hours').fill('22, 2, 5');
    await page.locator('#odyle-clock-hours').blur();
    assert.match(
      await page.locator('#odyle-clock-hours').locator('xpath=../..').innerText(),
      /Ticks at 22:00, 02:00, 05:00 UTC/,
    );
    await page.locator('#odyle-clock-tick').fill('20');
    await page.locator('#odyle-clock-caps').fill('600, 900');
    await page.locator('#odyle-clock-caps').blur();
    assert.equal(await page.locator('#odyle-clock-bonus-cap').inputValue(), '2000');
    await page.locator('#odyle-clock-bonus-cap').fill('2500');
    await save('Saved the game rules.');
    assert.equal(await page.locator('#odyle-clock-hours').inputValue(), '2, 5, 22');
    await shot(page, 'admin-settings');
    await page.goto(url + '/_/#/odyle/classes');
    await page.locator('#odyle-role-8-role').waitFor();
    // Class roles (#45): the default table of AION 2's classes, each role changed in its row.
    assert.deepEqual(
      await page.locator('.odyle-roles [id$="-class"]').evaluateAll(inputs => inputs.map(i => i.value)),
      ['Templar', 'Gladiator', 'Assassin', 'Ranger', 'Sorcerer', 'Spiritmaster', 'Brawler', 'Cleric', 'Chanter'],
    );
    await page.locator('#odyle-role-8-role').selectOption('healer');
    // Maps: a name TH.GL lists links its TH.GL map, and a TH.GL map of one place names the row.
    // Rows keep their elements while others are added or removed: the field typed in keeps its focus.
    const map = (row, field) => page.locator('.odyle-maps tbody tr').nth(row).getByLabel(field, { exact: true }),
      rows = await page.locator('.odyle-maps [aria-label="Map id"]').count();
    await page.getByRole('button', { name: 'Add a map' }).click();
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Map id');
    await page.keyboard.type('600101');
    await map(rows, 'Name').fill('Valka’s Nest');
    await map(rows, 'Name').blur();
    assert.equal(await map(rows, 'TH.GL map').inputValue(), "Herb Cave / Valka's Nest (+3)");
    await page.getByRole('button', { name: 'Add a map' }).click();
    await map(rows + 1, 'Map id').fill('600102');
    await map(rows + 1, 'TH.GL map').fill('fire temple arena');
    await map(rows + 1, 'TH.GL map').blur();
    assert.deepEqual(
      [await map(rows + 1, 'Name').inputValue(), await map(rows + 1, 'TH.GL map').inputValue()],
      ['Fire Temple Arena', 'Fire Temple Arena'],
    );
    await page.getByRole('button', { name: 'Add a map' }).click();
    await map(rows + 2, 'Map id').fill('600103');
    const first = await map(rows, 'Name').elementHandle();
    await map(rows + 2, 'Name').focus();
    await page.getByRole('button', { name: 'Remove map 600103' }).click();
    assert.equal(await first.evaluate(input => input.isConnected), true, 'the other rows were not drawn again');
    assert.equal(await page.locator('#odyle-thgl-maps option').count(), 153);
    await save('Saved the class roles and maps.');
    await shot(page, 'admin-classes');
    // Saved one page after the other, each kept what the others had saved.
    const saved = await settings();
    assert.deepEqual(saved.clock, { tickHours: [2, 5, 22], tick: 20, caps: [600, 900], bonusCap: 2500, paused: false });
    assert.deepEqual(saved.classRoles.at(-1), { class: 'Chanter', role: 'healer' });
    assert.deepEqual(saved.maps.slice(-2), [
      { id: 600101, name: 'Valka’s Nest', thgl: "Herb Cave / Valka's Nest (+3)" },
      { id: 600102, name: 'Fire Temple Arena', thgl: 'Fire Temple Arena' },
    ]);
    assert.deepEqual(
      [saved.catalog, saved.inactiveAccountDays],
      [
        [
          {
            name: 'Fire Temple',
            cost: 60,
            partySize: 5,
            category: '',
            unconfirmed: false,
            modes: [
              { name: 'Normal', combatPower: 180000 },
              { name: 'Hard', combatPower: 220000 },
            ],
          },
          { name: 'Udas Temple', cost: 80, partySize: 10, category: 'Sanctuary', unconfirmed: true },
        ],
        365,
      ],
    );
    assert.deepEqual([saved.historyDays, saved.locationDays, saved.pvpDays], [365, 90, 180]);
    // On a phone PocketBase's header scrolls sideways; the Odyle link must still be in sight.
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(url + '/_/#/collections');
    await page.locator('.page-header').first().waitFor();
    const header = await page.locator('.app-main-nav').evaluate(nav => ({
      fits: nav.scrollWidth <= nav.clientWidth,
      odyle: [...nav.querySelectorAll('.header-link')].some(
        a => a.textContent.trim() === 'Odyle' && a.getBoundingClientRect().right <= nav.getBoundingClientRect().right,
      ),
    }));
    assert.deepEqual(header, { fits: true, odyle: true }, 'every header link fits a phone');
    await page.locator('.app-header').getByRole('link', { name: 'Odyle', exact: true }).click();
    await page.getByText('Connected apps').waitFor();
    await shot(page, 'admin-phone-header');
    // A changed extension entry reaches browsers on their next load, not after 14 days.
    assert.equal((await fetch(url + '/_/extensions.js')).headers.get('cache-control'), 'no-cache');
    // A browser still holding an entry from before that drops its cache once, on its next visit.
    const visit = await fetch(url + '/_/'),
      again = await fetch(url + '/_/', { headers: { Cookie: 'odyle_entry=1' } });
    assert.equal(visit.headers.get('clear-site-data'), '"cache"');
    assert.match(visit.headers.get('set-cookie'), /^odyle_entry=1; Path=\/_\/;/);
    assert.equal(again.headers.get('clear-site-data'), null);
    assert.deepEqual(
      errors.filter(e => !/extensions|favicon/.test(e)),
      [],
    );
  } finally {
    await close();
    await request(
      '/api/odyle/admin/settings',
      {
        catalog: [],
        inactiveAccountDays: 0,
        historyDays: 30,
        locationDays: 30,
        pvpDays: 90,
        clock: { tickHours: [1, 4, 7, 10, 13, 16, 19, 22], tick: 15, caps: [560, 840], bonusCap: 2000, paused: false },
        classRoles: (await request('/api/odyle/admin/settings', undefined, operator, 'GET')).data.defaults.classRoles,
      },
      operator,
    );
  }
});
test('superusers set the announcement with its schedule, the switches, the armory controls and the adapters', async () => {
  const { operator, page, errors, close } = await superuser();
  // Tomorrow at 10:00 in this time zone, as a datetime-local input holds it.
  const start = new Date(Date.now() + 86400000);
  start.setHours(10, 0, 0, 0);
  const local = at => new Date(at - at.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  try {
    await page.goto(url + '/_/#/odyle/controls');
    await page.locator('#odyle-announcement').fill('Maintenance on Thursday');
    await page.locator('.alert', { hasText: 'Maintenance on Thursday' }).waitFor();
    await page.locator('.odyle-timing', { hasText: 'Players see it now.' }).waitFor();
    // Scheduled for tomorrow: the page says so before it is saved, and an end before the start is refused.
    await page.locator('#odyle-announcement-from').fill(local(start));
    await page.locator('.odyle-timing', { hasText: /^Scheduled: players see it from / }).waitFor();
    await page.locator('#odyle-announcement-until').fill(local(new Date(start - 3600000)));
    await page.locator('.odyle-timing', { hasText: 'The end must come after the start.' }).waitFor();
    await page.locator('#odyle-announcement-until').fill('');
    await page.locator('label[for="odyle-remindersPaused"]').click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Saved the announcement and switches.').waitFor();
    await shot(page, 'admin-controls');
    // The page names the last change and links the audit log.
    assert.match(
      await page.locator('.odyle-last-change').innerText(),
      /^Last change \d+s ago by operator@test\.invalid: Announcement none → “Maintenance on Thursday” · Announcement shown from none → .+ · Pause Discord reminders: on · Audit log$/,
    );
    // Reloaded, the page shows what was saved.
    await page.reload();
    assert.equal(await page.locator('#odyle-announcement').inputValue(), 'Maintenance on Thursday');
    assert.equal(await page.locator('#odyle-announcement-from').inputValue(), local(start));
    await page.goto(url + '/_/#/odyle/armory');
    await page.locator('label[for="odyle-armoryPaused"]').click();
    // How many armory lookups run at once: readers' and the scout's.
    assert.deepEqual(
      [await page.locator('#odyle-armory-lanes').inputValue(), await page.locator('#odyle-scout-lanes').inputValue()],
      ['3', '1'],
    );
    await page.locator('#odyle-armory-lanes').fill('5');
    await page.locator('#odyle-scout-lanes').fill('0');
    // The page asks for the status every 10 seconds; what is typed stays until it is saved.
    await page.waitForResponse(r => r.url().endsWith('/api/odyle/admin/status'), { timeout: 15000 });
    assert.deepEqual(
      [await page.locator('#odyle-armory-lanes').inputValue(), await page.locator('#odyle-scout-lanes').inputValue()],
      ['5', '0'],
    );
    assert.equal(await page.locator('#odyle-armoryPaused').isChecked(), true);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Saved the armory controls.').waitFor();
    await page.goto(url + '/_/#/odyle/adapters');
    // Location adapters are listed beside the built-in ones and switch off the same way.
    await page.locator('label[for="odyle-adapter-test-location-v1"]').click();
    assert.equal(
      await page.locator('#odyle-adapter-test-pvp-v1').isChecked(),
      true,
      'the PvP adapter is listed, accepted',
    );
    await page.locator('#odyle-adapters-extra').fill('next-decoder-v3');
    assert.match(await page.getByText('Readings are stored from:').innerText(), /test-fixture-v1, next-decoder-v3/);
    await page.locator('#odyle-windows-blocked').fill('0.18.0');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Saved the adapters and held-back versions.').waitFor();
    await shot(page, 'admin-adapters');
    const saved = (await request('/api/odyle/admin/settings', undefined, operator, 'GET')).data.settings;
    assert.deepEqual(
      [
        saved.announcement,
        saved.remindersPaused,
        saved.armoryPaused,
        saved.armoryLanes,
        saved.scoutLanes,
        saved.adapters,
        saved.windowsBlocked,
      ],
      [
        'Maintenance on Thursday',
        true,
        true,
        5,
        0,
        { extra: ['next-decoder-v3'], disabled: ['test-location-v1'] },
        ['0.18.0'],
      ],
    );
    assert.deepEqual([saved.announcementFrom, saved.announcementUntil], [start.toISOString(), '']);
    // Nobody sees it before its start.
    assert.equal((await request('/api/odyle/announcement', undefined, null, 'GET')).data.announcement, null);
    // Reloaded, the page shows what was saved.
    await page.reload();
    await page.locator('#odyle-windows-blocked').waitFor();
    assert.equal(await page.locator('#odyle-windows-blocked').inputValue(), '0.18.0');
    assert.equal(await page.locator('#odyle-adapter-test-location-v1').isChecked(), false);
    assert.deepEqual(
      errors.filter(e => !/extensions|favicon/.test(e)),
      [],
    );
  } finally {
    await close();
    await request(
      '/api/odyle/admin/settings',
      {
        announcement: '',
        announcementFrom: '',
        announcementUntil: '',
        remindersPaused: false,
        armoryPaused: false,
        adapters: { extra: [], disabled: [] },
        windowsBlocked: [],
      },
      operator,
    );
  }
});
test('superusers set up the armory AI and let accounts use it on the Armory AI page', async () => {
  const { operator, page, errors, close } = await superuser();
  const aiko = await account('Aiko Asks');
  try {
    await page.goto(url + '/_/#/odyle/ai');
    await page.locator('#odyle-ai-key').waitFor();
    assert.equal(await page.locator('#odyle-ai-key').getAttribute('placeholder'), 'sk-ant-…');
    await page.locator('#odyle-ai-key').fill('sk-ant-api03-ui-test-0123456789abcdefWXYZ');
    await page.locator('#odyle-ai-questions').fill('5');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Saved the armory AI settings.').waitFor();
    // The key is never shown again, only its end.
    assert.equal(await page.locator('#odyle-ai-key').inputValue(), '');
    assert.match(await page.locator('#odyle-ai-key').getAttribute('placeholder'), /^Saved: sk-ant-…WXYZ/);
    const saved = (await request('/api/odyle/admin/settings', undefined, operator, 'GET')).data.settings;
    assert.deepEqual([saved.aiKeyHint, saved.aiQuestions, saved.aiModel], ['sk-ant-…WXYZ', 5, 'claude-opus-5-6']);
    assert.equal(JSON.stringify(saved).includes('0123456789'), false);
    // An account found by its name may use the AI at once, and then knows it.
    await page.getByPlaceholder('Find an account by its display name').fill('aiko');
    await page.getByPlaceholder('Find an account by its display name').press('Enter');
    await page.getByRole('button', { name: 'Let use the AI' }).click();
    await page.getByText('Aiko Asks may use the armory AI.').waitFor();
    // The knowledge base the AI follows, kept under Collections.
    await page.getByText(/The AI follows \d+ best practices in every answer and reads the \d+ guides/).waitFor();
    assert.equal(
      await page
        .locator('p', { hasText: 'The AI follows' })
        .getByRole('link', { name: 'AI knowledge' })
        .getAttribute('href'),
      '#/odyle/knowledge',
    );
    await shot(page, 'admin-ai');
    const status = await request('/api/odyle/armory/ai', undefined, aiko, 'GET');
    assert.deepEqual([status.data.allowed, status.data.ready, status.data.limit], [true, true, 5]);
    assert.deepEqual(errors, []);
  } finally {
    await close();
    await request('/api/odyle/admin/ai/access', { user: aiko.record.id, allowed: false }, operator);
    await request('/api/odyle/admin/settings', { aiKey: '', aiQuestions: 20 }, operator);
  }
});
test('superusers give a player card readings, whose dashboard says so until the note is put away', async () => {
  const player = await account('Gifted Greta'),
    other = await account('Gifted Gus');
  const mine = await open(player, '#/tasks');
  const { page, errors, close } = await superuser();
  const note = mine.page.locator('.gift-note');
  try {
    await mine.page.locator('.tasks-page').waitFor();
    assert.equal(await note.count(), 0);
    await page.goto(url + '/_/#/odyle/fortune');
    const send = page.locator('.odyle-gifts').getByRole('button', { name: 'Send the gift' });
    await send.waitFor();
    assert.ok(await send.isDisabled(), 'nobody picked yet');
    // Everyone needs no list of players.
    const search = page.getByPlaceholder('Find a player by account or character name');
    await page.locator('label[for="odyle-gift-everyone"]').click();
    await page.getByText(/^All \d+ accounts get it/).waitFor();
    assert.equal(await search.count(), 0);
    await page.locator('label[for="odyle-gift-everyone"]').click();
    // Both found and added, one taken off again.
    await search.fill('gifted');
    await search.press('Enter');
    const row = name => page.locator('.odyle-gifts tr', { hasText: name });
    await row('Gifted Greta').getByRole('button', { name: 'Add' }).click();
    await row('Gifted Gus').getByRole('button', { name: 'Add' }).click();
    await page.locator('.odyle-gift-picked button', { hasText: 'Gifted Gus' }).click();
    await row('Gifted Gus').getByRole('button', { name: 'Add' }).waitFor();
    await page.locator('#odyle-gift-readings').fill('3');
    await page.locator('#odyle-gift-message').fill('Merry <b>Christmas</b>!');
    await shot(page, 'admin-gifts');
    await send.click();
    await page.getByText(/Give 3 card readings to Gifted Greta, with the message “Merry <b>Christmas<\/b>!”/).waitFor();
    await shot(page, 'admin-gifts-confirm');
    await page.locator('.modal').getByRole('button', { name: 'Send the gift' }).click();
    await page.getByText('Gave 3 card readings to 1 account.').waitFor();
    const sent = page.locator('.odyle-gifts table').last().locator('tbody tr', { hasText: 'Gifted Greta' });
    await sent.getByRole('button', { name: 'Not yet' }).waitFor();
    // The form starts over, and the page's own settings were never touched.
    await page.locator('.modal').waitFor({ state: 'hidden' });
    assert.ok(await send.isDisabled());
    assert.equal(await page.getByRole('button', { name: 'Save changes' }).count(), 0);
    // The player's open page says so at once, as text.
    await note.waitFor({ timeout: 5000 });
    assert.match(await note.innerText(), /You got 3 card readings\s+Merry <b>Christmas<\/b>!/);
    // A panel's ink on a panel: in Ivory the page's own ink is as light as the note.
    assert.ok(
      await note.evaluate(
        el =>
          getComputedStyle(el).getPropertyValue('--ink') ===
          getComputedStyle(document.documentElement).getPropertyValue('--i-ink'),
      ),
    );
    await shot(mine.page, 'gift-note');
    // It is there after a reload too, and leads to the cards, which count them.
    await mine.page.reload();
    await note.locator('[data-action="gift-open"]').click();
    await mine.page.locator('.fortune-page [data-action="fortune-read"]').waitFor();
    assert.equal(Number(await mine.page.locator('.fortune-tile.is-ivory strong').innerText()), 3);
    await note.waitFor({ state: 'detached' });
    // One more while the card reading page is open counts there at once; put away, it stays away.
    const operator = (await request('/__test__/superuser', {})).data;
    const gift = { id: 'ui-' + Date.now(), users: [player.record.id], readings: 2 };
    assert.equal((await request('/api/odyle/admin/gifts', gift, operator)).data.given, 1);
    await mine.page.locator('.fortune-tile.is-ivory strong', { hasText: /^5$/ }).waitFor({ timeout: 5000 });
    await note.waitFor();
    assert.equal(await note.locator('[data-action="gift-open"]').count(), 0);
    await note.locator('[data-action="gift-seen"]').click();
    await note.waitFor({ state: 'detached' });
    await mine.page.reload();
    await mine.page.locator('.fortune-page [data-action="fortune-read"]').waitFor();
    assert.equal(await note.count(), 0);
    assert.equal((await request('/api/odyle/rooms', undefined, other, 'GET')).data.gifts.length, 0);
    // The operator sees who has seen it.
    await page.reload();
    await sent.first().getByRole('button', { name: 'Seen' }).click();
    await page.locator('.odyle-gifts .label.success', { hasText: 'Gifted Greta ✓' }).waitFor();
    await shot(page, 'admin-gifts-sent');
    assert.deepEqual(mine.errors, []);
    assert.deepEqual(errors, []);
  } finally {
    await mine.close();
    await close();
  }
});
test('superusers read, edit, switch off, add and delete the armory AI knowledge on its page', async () => {
  const { operator, page, errors, close } = await superuser();
  const knowledge = async () => (await request('/api/odyle/admin/ai/knowledge', undefined, operator, 'GET')).data;
  const guide = (await knowledge()).entries.find(e => e.kind === 'guide' && !e.disabled);
  try {
    await page.goto(url + '/_/#/odyle/knowledge');
    await page.locator('.odyle-kb-row').first().waitFor();
    assert.ok((await page.locator('.odyle-kb-list').first().locator('.odyle-kb-row').count()) > 1);
    await shot(page, 'admin-ai-knowledge');
    // A guide opens as the AI reads it: its Markdown drawn, its sources as links.
    await page.locator('.odyle-kb-open', { hasText: guide.title }).first().click();
    await page.locator('.odyle-md').waitFor();
    assert.ok((await page.locator('.odyle-md > *').count()) > 1);
    assert.ok((await page.locator('.odyle-kb-sources a[href^="https://"]').count()) > 0);
    await shot(page, 'admin-ai-knowledge-guide');
    // Edited, it is saved and written to the audit log.
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('#odyle-kb-summary').fill(guide.summary + ' Checked.');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText('Saved the guide ' + guide.title + '. The AI uses it from the next question.').waitFor();
    assert.equal((await knowledge()).entries.find(e => e.id === guide.id).summary, guide.summary + ' Checked.');
    const audit = (await request('/api/odyle/admin/audit?kind=ai-knowledge', undefined, operator, 'GET')).data.entries;
    assert.equal(audit[0].summary, 'Changed the AI guide ' + guide.title);
    // A new best practice takes its name from its title and comes last.
    await page.getByRole('button', { name: 'All entries' }).click();
    await page.getByRole('button', { name: 'New best practice' }).click();
    await page.locator('#odyle-kb-title').fill('UI test rule');
    assert.equal(await page.locator('#odyle-kb-name').inputValue(), 'ui-test-rule');
    await page.locator('#odyle-kb-body').fill('Check the armory before you buy.');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText('Saved the best practice UI test rule.', { exact: false }).waitFor();
    const rules = (await knowledge()).entries.filter(e => e.kind === 'rule');
    assert.equal(rules.at(-1).name, 'ui-test-rule');
    // Switched off from the list, the AI leaves it out.
    await page.getByRole('button', { name: 'All entries' }).click();
    await page.locator('label', { hasText: 'Switch off UI test rule' }).click();
    await page.getByText('Switched off the best practice UI test rule.', { exact: false }).waitFor();
    assert.equal((await knowledge()).entries.find(e => e.name === 'ui-test-rule').disabled, true);
    // Deleted after confirming.
    await page.locator('.odyle-kb-open', { hasText: 'UI test rule' }).click();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    const confirm = page.locator('.modal.popup', { hasText: 'Delete the best practice UI test rule?' });
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await page.getByText('Deleted the best practice UI test rule.').waitFor();
    assert.equal(
      (await knowledge()).entries.some(e => e.name === 'ui-test-rule'),
      false,
    );
    assert.deepEqual(errors, []);
  } finally {
    await close();
    const { entries } = await knowledge();
    const left = entries.find(e => e.name === 'ui-test-rule');
    if (left) await request('/api/odyle/admin/ai/knowledge/' + left.id, undefined, operator, 'DELETE');
    await request('/api/odyle/admin/ai/knowledge', { ...guide, id: guide.id }, operator);
  }
});
test('nobody without access to the armory AI sees it: its address opens the armory', async () => {
  for (const who of [null, await account('No Access')]) {
    const { page, errors, close } = await open(who, 'armory/ai');
    try {
      await page.locator('#armory-form').waitFor();
      assert.equal(new URL(page.url()).pathname, '/armory');
      assert.equal(await page.locator('.armory-ai-link, [data-action="ai-ask-about"], #armory-ai-form').count(), 0);
      assert.doesNotMatch(await page.locator('main').innerText(), /\bAI\b/);
      assert.doesNotMatch(await page.title(), /\bAI\b/);
      assert.deepEqual(errors, []);
    } finally {
      await close();
    }
  }
});
test('the armory search box suggests the characters Odyle knows while a name is typed', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    rows = [];
  for (const [name, serverId, combatPower] of [
    ['Suggestia', 2304, 101000],
    ['Suggestor', 1305, 99000],
  ])
    rows.push(
      (
        await request(
          '/api/collections/armory_ranks/records',
          {
            region: 'eu',
            serverId,
            characterId: name + 'AAAAAAAAAAAAAAAAAAAA',
            name,
            class: 'Chanter',
            level: 45,
            combatPower,
            itemLevel: 1650,
            checkedAt: new Date().toISOString(),
          },
          operator,
        )
      ).data.id,
    );
  const { page, errors, close } = await open(null, 'armory');
  try {
    const box = page.locator('#armory-form input[name="name"]');
    await box.pressSequentially('sugges', { delay: 30 });
    await page.locator('#armory-suggestions li').nth(1).waitFor();
    assert.equal(await box.getAttribute('aria-expanded'), 'true');
    assert.match(
      await page.locator('#armory-suggestions li').first().innerText(),
      /Suggestia[\s\S]*Lumiel · Europe[\s\S]*101,000 CP/,
    );
    await shot(page, 'armory-suggestions');
    // The arrow keys pick one and Enter opens its profile; its lookup is answered here, so the armory's
    // queue stays empty for the tests after this one.
    await page.route(/\/api\/odyle\/armory\/eu\/1305\//, route =>
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ status: 404, message: 'This character is not in the armory.', data: {} }),
      }),
    );
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    assert.equal(await box.getAttribute('aria-activedescendant'), 'armory-suggestion-1');
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/armory\/eu\/1305\/SuggestorA+$/);
    assert.deepEqual(errors, []);
  } finally {
    await close();
    // The top players and the scout's list are as the tests after this one expect them.
    for (const id of rows)
      await fetch(url + '/api/collections/armory_ranks/records/' + id, {
        method: 'DELETE',
        headers: { Authorization: operator.token },
      });
  }
});
test('superusers read who changed what in the audit log, narrow it and see new entries arrive', async () => {
  const { operator, page, errors, close } = await superuser();
  let before = null;
  try {
    // Done before the page opens: a job run by hand.
    assert.equal((await runJob('odyle-expiry', operator)).status, 200);
    await page.goto(url + '/_/#/odyle/audit');
    const rows = page.locator('.odyle-audit-feed .odyle-audit-entry');
    await rows.filter({ hasText: 'Ran odyle-expiry by hand' }).first().waitFor();
    await page.locator('.odyle-live').waitFor();
    // Saved while the page is open: it arrives without a refresh, with who saved it.
    before = (await request('/api/odyle/admin/settings', undefined, operator, 'GET')).data.settings.odylePerCube;
    assert.equal((await request('/api/odyle/admin/settings', { odylePerCube: before + 1 }, operator)).status, 200);
    const entry = rows.filter({ hasText: 'Odyle per cube ' + before + ' → ' + (before + 1) }).first();
    await entry.waitFor();
    assert.match(await entry.innerText(), /operator@test\.invalid/);
    // A click opens what it changed.
    await entry.locator('.odyle-packet-text').click();
    assert.match(
      await entry.locator('.odyle-changes').innerText(),
      new RegExp('Odyle per cube\\s+' + before + '\\s+' + (before + 1)),
    );
    await shot(page, 'admin-audit');
    // The kind and words narrow the list.
    await page.locator('.odyle-filters').getByRole('button', { name: 'Jobs' }).click();
    await rows.filter({ hasText: 'Odyle per cube' }).first().waitFor({ state: 'detached' });
    assert.ok((await rows.count()) >= 1);
    for (const text of await rows.allInnerTexts()) assert.match(text, /job run/);
    await page.locator('.odyle-filters').getByRole('button', { name: 'All' }).click();
    await page.locator('#odyle-audit-search').fill('per cube');
    await rows.filter({ hasText: 'Ran odyle-expiry' }).first().waitFor({ state: 'detached' });
    for (const text of await rows.allInnerTexts()) assert.match(text, /Odyle per cube/);
    // The export holds the entries shown.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export' }).click(),
    ]);
    const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.equal(exported.filters.search, 'per cube');
    assert.equal(exported.entries.length, await rows.count());
    assert.ok(
      exported.entries.every(e => e.kind === 'settings' && e.actorEmail === 'operator@test.invalid' && !('fresh' in e)),
    );
    assert.deepEqual(
      errors.filter(e => !/extensions|favicon/.test(e)),
      [],
    );
  } finally {
    await close();
    if (before !== null) await request('/api/odyle/admin/settings', { odylePerCube: before }, operator);
  }
});
test('superusers ask every connected Windows app to update now, after confirming', async () => {
  const { page, errors, close } = await superuser();
  try {
    await page.goto(url + '/_/#/odyle');
    const button = page.getByRole('button', { name: 'Update all apps now' });
    await button.waitFor();
    assert.match(
      await page.locator('.odyle-update').innerText(),
      /Every connected Windows app .*restarts\. The reader hands the live character over\./,
    );
    // Nothing is sent before the confirmation.
    await button.click();
    assert.equal(await page.locator('.odyle-update-result').count(), 0);
    const confirm = page.locator('.modal.popup', { hasText: 'Update all Windows apps now?' });
    await confirm.waitFor();
    await confirm.getByRole('button', { name: 'Update all apps' }).click();
    const result = page.locator('.odyle-update-result');
    await result.waitFor();
    await confirm.waitFor({ state: 'hidden' });
    assert.match(
      await result.innerText(),
      /^Sent to \d+ Windows apps? \(\d+ connections? in all, web dashboards included\) · apps (older than \d+(\.\d+)+ update now|look up the newest release and update if it is newer)$/,
    );
    await shot(page, 'admin-update-apps');
    assert.deepEqual(
      errors.filter(e => !/extensions|favicon/.test(e)),
      [],
    );
  } finally {
    await close();
  }
});
test('superusers search, open and export packets and read the server status, usage, storage and armory', async () => {
  const reader = await account('Status reader');
  const session = (await request('/api/odyle/session', { appVersion: '0.6.0.12' }, reader)).data;
  const reading = {
    sessionId: session.sessionId,
    sequence: 1,
    characterName: 'Statusa',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    value: 390,
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  assert.equal((await request('/api/odyle/report', reading, reader)).status, 200);
  assert.equal((await request('/api/odyle/report', reading, reader)).status, 400);
  assert.equal((await request('/api/odyle/rooms', undefined, reader, 'GET')).status, 200);
  const { page, errors, close } = await superuser();
  try {
    await page.goto(url + '/_/#/odyle');
    const rows = page.locator('.odyle-feed .odyle-packet');
    await rows.filter({ hasText: 'Status reader' }).first().waitFor();
    // The search narrows the list; a packet opens every field it keeps.
    await page.locator('#odyle-search').fill('outdated statusa');
    await page.getByText(/^1 of \d+ packets$/).waitFor();
    assert.match(await rows.first().innerText(), /report rejected[\s\S]*Outdated reading/);
    await rows.first().locator('.odyle-packet-text').click();
    const detail = rows.first().locator('.odyle-packet-detail');
    assert.match(await detail.innerText(), /parserVersion\s+test-fixture-v1/);
    assert.match(await detail.innerText(), /source\s+app/);
    await shot(page, 'admin-packet');
    // Its account narrows the list to that account; the export holds what is shown.
    await page.locator('#odyle-search').fill('');
    await detail.getByRole('button', { name: 'Only this account' }).click();
    await page.locator('.odyle-chip', { hasText: 'Status reader' }).waitFor();
    assert.ok((await rows.count()) >= 3);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export' }).click(),
    ]);
    const exported = JSON.parse(await (await import('node:fs/promises')).readFile(await download.path(), 'utf8'));
    assert.equal(exported.filters.account, reader.record.id);
    assert.equal(exported.packets.length, await rows.count());
    assert.ok(exported.packets.every(p => p.user === reader.record.id));
    assert.deepEqual(exported.packets.map(p => p.kind).slice(0, 3), ['session', 'report', 'report']);
    // Server status: the last hour per minute, routes and rejection reasons.
    await page.goto(url + '/_/#/odyle/status');
    await page.locator('.odyle-minute .odyle-bar').first().waitFor();
    assert.equal(await page.locator('.odyle-minute').count(), 60);
    await page.locator('.odyle-minute').last().hover();
    assert.match(
      await page.locator('.odyle-tip').innerText(),
      /Rejected[\s\S]*Windows app[\s\S]*Reads[\s\S]*requests?/,
    );
    // The keyboard reads the minutes too.
    await page.locator('.odyle-chart').focus();
    await page.keyboard.press('Home');
    assert.equal(
      await page
        .locator('.odyle-minute')
        .first()
        .evaluate(el => el.classList.contains('active')),
      true,
    );
    const reasons = page.locator('tr', { hasText: 'Outdated reading.' });
    assert.match(await reasons.innerText(), /report/);
    assert.match(await page.locator('tr', { hasText: 'GET rooms' }).innerText(), /Read/);
    assert.match(await page.locator('tr', { hasText: '0.6.0.12' }).innerText(), /0\.6\.0\.12\s+[1-9]/);
    // The server's build and Go runtime, and a heap profile saved as a file.
    assert.match(
      await page.locator('.odyle-stat', { hasText: 'Goroutines' }).innerText(),
      /Goroutines\s+[1-9][\d,]*\s+\d+ realtime connections/,
    );
    assert.match(await page.locator('.odyle-stat', { hasText: 'Version' }).innerText(), /Version\s+\S+/);
    const [heap] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Heap' }).click(),
    ]);
    assert.match(heap.suggestedFilename(), /^odyle-heap-.*\.pb\.gz$/);
    assert.deepEqual(
      [...(await (await import('node:fs/promises')).readFile(await heap.path())).subarray(0, 2)],
      [0x1f, 0x8b],
    );
    await shot(page, 'admin-status');
    // Activation totals, the backups and the armory have pages of their own.
    await page.goto(url + '/_/#/odyle/usage');
    await page.locator('.odyle-stat', { hasText: /First reading\s*[1-9]/ }).waitFor();
    assert.match(await page.locator('.odyle-stat', { hasText: 'First reading' }).innerText(), /First reading\s+[1-9]/);
    await shot(page, 'admin-usage');
    await page.goto(url + '/_/#/odyle/storage');
    await page.locator('.odyle-stat', { hasText: 'Daily 03:00 UTC' }).waitFor();
    assert.match(
      await page.locator('.odyle-stat', { hasText: 'Schedule' }).innerText(),
      /Daily 03:00 UTC\s+keeps the newest 7/,
    );
    await shot(page, 'admin-storage');
    await page.goto(url + '/_/#/odyle/armory');
    // The armory's lanes as superusers set them, and its queue, empty now.
    await page.getByText("up to 5 readers' lookups and 0 of the scout's at once").waitFor();
    await page.locator('td', { hasText: 'Nothing waits for PLAYNC.' }).waitFor();
    // What the scout still reads: nothing yet, and no lanes to read gear with.
    assert.match(
      await page.locator('.odyle-stat', { hasText: 'Gear to read' }).innerText(),
      /Gear to read\s+0\s+no scout lanes set above/,
    );
    await page.locator('td', { hasText: 'The gear of every top player is read.' }).waitFor();
    await page.locator('td', { hasText: 'Nothing waits; the next step searches.' }).waitFor();
    await page.locator('td', { hasText: 'No party or force member waits.' }).waitFor();
    assert.match(
      await page.locator('.odyle-stat', { hasText: 'Names to find' }).innerText(),
      /Names to find\s+0\s+party and force members/,
    );
    await shot(page, 'admin-armory');
    await page.goto(url + '/_/#/odyle/status');
    // A route links to its packets, the rejected ones from a reason.
    await reasons.getByRole('link', { name: 'Show packets' }).click();
    await page.locator('.odyle-chip', { hasText: 'report' }).waitFor();
    // The chip comes from the address at once; the list shows a placeholder row until the packets load.
    await rows.filter({ hasText: 'report rejected' }).first().waitFor();
    assert.ok((await rows.count()) >= 1);
    assert.ok((await rows.allInnerTexts()).every(text => /report rejected/.test(text)));
    assert.deepEqual(
      errors.filter(e => !/extensions|favicon/.test(e)),
      [],
    );
  } finally {
    await close();
  }
});
// The Odyle pages of the PocketBase dashboard, as the sidebar lists them. #/odyle/settings,
// /controls and /status are from before the pages were split up, and may be bookmarked.
const adminPages = [
  ['#/odyle', 'Apps & packets', 'Connected apps'],
  ['#/odyle/status', 'Server status', 'Requests per minute'],
  ['#/odyle/usage', 'Usage', 'Activation'],
  ['#/odyle/storage', 'Storage & backups', 'Backups'],
  ['#/odyle/jobs', 'Background jobs', 'Scheduled jobs'],
  ['#/odyle/audit', 'Audit log', 'What superusers did'],
  ['#/odyle/settings', 'Game rules', 'Odyle and resets'],
  ['#/odyle/dungeons', 'Dungeons', 'Dungeon catalog'],
  ['#/odyle/classes', 'Classes & maps', 'Class roles'],
  ['#/odyle/tasks', 'Task list', 'Global task list'],
  ['#/odyle/fortune', 'Card reading', 'Position weights'],
  ['#/odyle/armory', 'Armory', 'Armory scout'],
  ['#/odyle/ai', 'Armory AI', 'Knowledge base'],
  ['#/odyle/knowledge', 'AI knowledge', 'New best practice'],
  ['#/odyle/controls', 'Announcement & switches', 'Switches'],
  ['#/odyle/adapters', 'Apps & adapters', 'Packet adapters'],
  ['#/odyle/retention', 'Data retention', 'Delete inactive accounts after'],
];
test('every Odyle page of the superuser dashboard opens from the sidebar, on a desktop and on a phone', async () => {
  const { page, errors, close } = await superuser();
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));
  const nav = page.locator('.odyle-sidebar'),
    menu = page.locator('.responsive-sidebar-btn');
  try {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(url + '/_/#/odyle/retention');
      await page.locator('#odyle-inactive').waitFor();
      assert.deepEqual(
        await nav.locator('a.nav-item').evaluateAll(links => links.map(a => a.getAttribute('href'))),
        adminPages.map(([href]) => href),
      );
      assert.deepEqual(await nav.locator('details[open] > summary').allTextContents(), [
        'Overview',
        'Game',
        'Armory',
        'Server',
      ]);
      for (const [href, label, text] of adminPages) {
        if (width < 1000) await menu.click();
        await nav.locator(`a.nav-item[href="${href}"]`).click();
        await page.locator('.breadcrumbs', { hasText: label }).waitFor();
        await page.locator('.page-content').getByText(text).first().waitFor();
        assert.match(await page.title(), new RegExp('^' + label + '\\b'), href);
        const active = nav.locator('a.nav-item[aria-current="page"]');
        assert.equal(await active.count(), 1, href + ' marks one page');
        assert.equal(await active.getAttribute('href'), href);
        assert.match(await active.getAttribute('class'), /\bactive\b/);
        // Nothing on the page is wider than the page: tables scroll in themselves.
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          href + ' fits ' + width + ' px',
        );
      }
      // The last page of the sidebar is in sight when it is opened by its address.
      await page.reload();
      if (width < 1000) await menu.click();
      await page.waitForFunction(() => {
        const at = document.querySelector('.odyle-sidebar a[aria-current="page"]')?.getBoundingClientRect();
        return at && at.top >= 0 && at.bottom <= innerHeight && at.left >= 0;
      });
      await shot(page, 'admin-sidebar-' + width);
    }
    assert.deepEqual(
      errors.filter(e => !/favicon/.test(e)),
      [],
    );
  } finally {
    await close();
  }
});
test('signing out in one tab signs out the others, and signing in signs them in (#198)', async () => {
  const user = await account('Two tabs');
  const { page, errors, close } = await open(user);
  try {
    await page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    const other = await page.context().newPage(),
      otherErrors = [];
    other.on('pageerror', error => otherErrors.push(error.message));
    await other.goto(url + '/#/');
    await other.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
    await navigate(page, 'logout');
    await page.locator('[data-action="discord"]').waitFor();
    await other.locator('[data-action="discord"]').waitFor({ timeout: 5000 });
    await toast(other).filter({ hasText: 'You signed out in another tab.' }).waitFor();
    assert.equal(await other.locator('.personal-characters').count(), 0);
    // A sign-in in the first tab (as the SDK stores it) reaches the other one.
    await page.evaluate(
      session => localStorage.setItem('odyle.account', session),
      JSON.stringify({ token: user.token, record: user.record }),
    );
    await other.getByRole('heading', { name: 'Rooms & characters.' }).waitFor({ timeout: 5000 });
    assert.deepEqual(errors, []);
    assert.deepEqual(otherErrors, []);
  } finally {
    await close();
  }
});
test('a newer release says so, and a hidden tab without unsaved input loads it (#197)', async () => {
  const { page, errors, close } = await open(null, '#/armory');
  try {
    // The backend names the release it runs with the announcement; this one is newer.
    await page.route('**/api/odyle/announcement', async route => {
      const answer = await (await route.fetch()).json();
      await route.fulfill({ json: { ...answer, dashboard: '99.0.0' } });
    });
    await page.reload();
    const note = page.locator('.update-note.is-newer');
    assert.match(await note.locator('p').innerText(), /^Odyle 99\.0\.0 is out\. Reload to update$/);
    await page.waitForFunction(
      () => document.querySelector('#live-polite').textContent === 'Odyle 99.0.0 is out. Reload the page to get it.',
    );
    const visibility = hidden =>
      page.evaluate(h => {
        for (const [name, value] of [
          ['hidden', h],
          ['visibilityState', h ? 'hidden' : 'visible'],
        ])
          Object.defineProperty(document, name, { configurable: true, get: () => value });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    // A half-typed search keeps the tab as it is.
    await page.locator('#armory-form [name=name]').fill('Half typed');
    let loads = 0;
    page.on('load', () => loads++);
    await visibility(true);
    await delay(1500);
    assert.equal(loads, 0);
    await visibility(false);
    await page.locator('#armory-form [name=name]').fill('');
    await Promise.all([
      page.waitForEvent('load'),
      visibility(true).catch(() => {
        /* the page went away mid-call */
      }),
    ]);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('odyle.reloadedFor')), '99.0.0');
    // Once per release: hidden again, the reloaded tab stays.
    await note.waitFor();
    loads = 0;
    await visibility(true);
    await delay(1500);
    assert.equal(loads, 0);
    // Hiding the note keeps it hidden.
    await visibility(false);
    await note.locator('.close-button').click();
    await note.waitFor({ state: 'detached' });
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
test('a server rolled back to an older release is no news: no note and no reload (#197)', async () => {
  const { page, errors, close } = await open(null, '#/armory');
  try {
    let asked = 0;
    await page.route('**/api/odyle/announcement', async route => {
      asked++;
      const answer = await (await route.fetch()).json();
      await route.fulfill({ json: { ...answer, dashboard: '0.1.0' } });
    });
    await page.reload();
    await page.locator('#armory-form').waitFor();
    for (let i = 0; i < 50 && !asked; i++) await delay(100);
    assert.ok(asked > 0);
    await delay(300);
    let loads = 0;
    page.on('load', () => loads++);
    await page.evaluate(() => {
      for (const [name, value] of [
        ['hidden', true],
        ['visibilityState', 'hidden'],
      ])
        Object.defineProperty(document, name, { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await delay(1500);
    assert.equal(loads, 0);
    assert.equal(await page.locator('.update-note.is-newer').count(), 0);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('odyle.reloadedFor')), null);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

// Names players choose are shown as text wherever they appear, never as markup: a room, character,
// server, display name, wished dungeon and information board made of HTML run nothing and open
// no element, in the lists, the dialogs and the attributes that carry them.
const pwned = 'window.__pwned=1';
const hostile = {
  room: `"></title><img src=x onerror=${pwned}> room`,
  character: `<img src=x onerror=${pwned}>`,
  other: `"><svg onload=${pwned}>`,
  server: `<b onmouseover=${pwned}>x`,
  lead: `<script>${pwned}</script>`,
  mate: `'"</td><i onclick=${pwned}>`,
  dungeon: `"><img src=x onerror=${pwned}>`,
  board: `See https://example.com/"onmouseover="${pwned} and <img src=x onerror=${pwned}> and [x](javascript:${pwned})`,
};
const injected = 'img[src="x"], svg[onload], [onerror], [onload], [onmouseover], [onclick], script:not([src])';
async function nothingRan(page, where) {
  assert.equal(await page.evaluate(() => window.__pwned), undefined, `${where}: a script ran`);
  assert.equal(await page.locator(injected).count(), 0, `${where}: an element came out of a name`);
}
test('hostile room, character, server, display and dungeon names and a hostile board are only ever text', async () => {
  const [lead, mate] = await Promise.all([account(hostile.lead), account(hostile.mate)]);
  const created = await request('/api/odyle/create', { name: hostile.room }, lead);
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const roomId = created.data.room.id;
  assert.equal(
    (await request('/__test__/member', { room: roomId, user: mate.record.id, role: 'reporter' })).status,
    200,
  );
  const characters = [];
  for (const [owner, characterName] of [
    [lead, hostile.character],
    [mate, hostile.other],
  ]) {
    const saved = await request(
      '/api/odyle/character',
      { characterName, server: hostile.server, region: 'GLOBAL_EU' },
      owner,
    );
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    characters.push(saved.data.character);
    assert.equal(
      (await request('/api/odyle/sharing', { roomId, characterId: saved.data.character.id, enabled: true }, owner))
        .status,
      200,
    );
  }
  assert.equal(
    (await request('/api/odyle/wishlist', { roomId, dungeon: hostile.dungeon, wanted: true }, lead)).status,
    200,
  );
  assert.equal((await request('/api/odyle/board', { roomId, text: hostile.board }, lead)).status, 200);
  for (const [who, auth] of [
    ['lead', lead],
    ['mate', mate],
  ]) {
    const { page, errors, close } = await open(auth, '#/');
    try {
      await page.getByRole('heading', { name: 'Rooms & characters.' }).waitFor();
      assert.ok(
        (await page.locator('.personal-characters').innerText()).includes(
          who === 'lead' ? hostile.character : hostile.other,
        ),
        'the library lists the character as text',
      );
      await nothingRan(page, who + ' library');
      for (const path of ['#/room/' + roomId, '#/tasks', '#/week', '#/planner', '#/achievements', '#/account']) {
        await page.evaluate(path => {
          location.hash = path;
        }, path);
        await page.waitForLoadState('networkidle');
        await delay(400);
        await nothingRan(page, who + ' ' + path);
      }
      await page.evaluate(path => {
        location.hash = path;
      }, '#/room/' + roomId);
      await page.locator('.room-page h1').waitFor();
      assert.ok((await page.locator('.room-page h1').innerText()).includes(hostile.room), 'the room name is text');
      assert.ok(
        // textContent: the deck card shows names in capitals.
        (await page.locator('.member-card .name-text').allTextContents()).some(text =>
          text.includes(hostile.character),
        ),
        'the member card names the character',
      );
      assert.ok(
        (await page.locator('.board-text').innerText()).includes('<img src=x onerror='),
        'the board shows its markup as text',
      );
      // The board's link is a link to the address and nothing else: no attribute came out of its quotes.
      for (const link of await page.locator('.board-text a').all())
        assert.equal(await link.getAttribute('onmouseover'), null);
      assert.equal(await page.locator('.board-text a[href^="javascript:"]').count(), 0);
      assert.equal(
        await page
          .locator('.wishlist [data-plan-wish], .wishlist [data-wish]')
          .first()
          .evaluate(button => button.dataset.planWish || button.dataset.wish),
        hostile.dungeon,
        'the wished dungeon is an attribute value, whole',
      );
      await nothingRan(page, who + ' room');
      await shot(page, 'hostile-room');
      // The dialogs that carry the names: the room's settings, its invites and a character's history.
      await page.locator('[data-action="room-settings"]').click();
      await page.locator('#modal').waitFor();
      if (who === 'lead')
        assert.equal(
          await page.locator('#rename-form [name=name]').inputValue(),
          hostile.room,
          'the rename field holds the name whole',
        );
      await nothingRan(page, who + ' settings');
      await page.keyboard.press('Escape');
      await page.locator(`[data-history="${characters[who === 'lead' ? 0 : 1].id}"]`).click();
      await page.locator('#modal .history-dialog').waitFor();
      assert.ok(
        (await page.locator('#modal').innerText()).includes(who === 'lead' ? hostile.character : hostile.other),
      );
      await nothingRan(page, who + ' history');
      await page.keyboard.press('Escape');
      assert.deepEqual(errors, [], who);
    } finally {
      await close();
    }
  }
  // A display name made of HTML is kept whole in the form that edits it, and the room's rename takes a hostile name too.
  const { page, errors, close } = await open(lead, '#/account');
  try {
    assert.equal(await page.locator('#profile-form [name=displayName]').inputValue(), hostile.lead);
    await nothingRan(page, 'account');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

// A server that answers with markup in its message (a proxy's error page, a message that quotes a
// name) shows it as text, on a page that could not load and under the form of an action that failed.
test('a failed page load and a refused action show their messages as text', async () => {
  const user = await account('Message reader');
  const roomId = (await request('/api/odyle/create', { name: 'Message room' }, user)).data.room.id;
  const message = `<img src=x onerror=${pwned}> down`;
  const { page, errors, close } = await open(user, '#/room/' + roomId);
  try {
    await page.locator('.room-page h1').waitFor();
    // The room page's own request fails, after the page's 5-second tick (session.js) ran meanwhile:
    // it once drew the room still waiting for its snapshot, which then hid the failure.
    await page.route('**/api/odyle/snapshot/*', async route => {
      await new Promise(resolve => setTimeout(resolve, 6000));
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message }) });
    });
    await page.evaluate(() => {
      location.hash = '#/week';
    });
    await page.locator('.week-page').waitFor();
    await page.evaluate(id => {
      location.hash = '#/room/' + id;
    }, roomId);
    await page.getByRole('heading', { name: 'This page could not be loaded.' }).waitFor();
    assert.match(await page.locator('main .intro').innerText(), /The Odyle server did not answer\./);
    await nothingRan(page, 'a room that did not load');
    await page.unroute('**/api/odyle/snapshot/*');
    await page.locator('[data-action=reload-page]').click();
    await page.locator('.room-page h1').waitFor();
    // An action the server refuses with markup in its message.
    await page.route('**/api/odyle/rename', route =>
      route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message }) }),
    );
    await page.locator('[data-action="room-settings"]').click();
    await page.locator('#rename-form [name=name]').fill('Another name');
    await page.locator('#rename-form [type=submit]').click();
    await page.locator('#rename-form .form-error[role=alert]').waitFor();
    assert.ok(
      (await page.locator('#rename-form .form-error').innerText()).includes('<img src=x onerror='),
      'the refusal shows its markup as text',
    );
    await nothingRan(page, 'a refused rename');
    assert.deepEqual(
      errors.filter(e => !/status of 5\d\d|status of 4\d\d/.test(e)),
      [],
    );
  } finally {
    await close();
  }
});

test('a tab whose account another tab replaced reloads as the new one, and clearing the storage signs it out (#198)', async () => {
  const [one, two] = await Promise.all([account('First tab account'), account('Second tab account')]);
  const { page, errors, close } = await open(one, '#/account');
  try {
    assert.equal(await page.locator('#profile-form [name=displayName]').inputValue(), 'First tab account');
    // The second tab shares the storage but runs no dashboard: one would reload by itself when the
    // first tab renews the new account's sign-in, in the middle of what the test does there.
    const other = await page.context().newPage();
    await other.goto(url + '/api/odyle/announcement');
    // Another account signs in in the second tab: the first reloads and is that account.
    const reloaded = page.waitForEvent('load');
    await other.evaluate(
      session => localStorage.setItem('odyle.account', session),
      JSON.stringify({ token: two.token, record: two.record }),
    );
    await reloaded;
    await page.waitForFunction(
      () => document.querySelector('#profile-form [name=displayName]')?.value === 'Second tab account',
    );
    // The browser's storage cleared (a "clear site data"): every tab is signed out.
    await other.evaluate(() => localStorage.clear());
    await page.locator('[data-action="discord"]').waitFor({ timeout: 5000 });
    await toast(page).filter({ hasText: 'You signed out in another tab.' }).waitFor();
    assert.equal(await page.locator('.personal-characters').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a tab still renewing its sign-in follows another tab that switches accounts or signs out meanwhile (#198)', async () => {
  const [one, two] = await Promise.all([account('Renewing first'), account('Renewing second')]);
  const { page, errors, close } = await open(one, '#/account');
  // Loads the page again and holds the answer to its renewal, while the page is drawn already (#186):
  // the server's, a refusal (401) or none at all (0).
  const reloadHeld = async (name, status = 200) => {
    let release, sent;
    const gate = new Promise(resolve => (release = resolve)),
      asked = new Promise(resolve => (sent = resolve));
    await page.route(
      '**/api/collections/users/auth-refresh',
      async route => {
        const response = await route.fetch();
        sent();
        await gate;
        if (!status) await route.abort();
        else if (status === 401) await route.fulfill({ status, json: { status, message: 'Refused.', data: {} } });
        else await route.fulfill({ response });
      },
      { times: 1 },
    );
    await page.reload();
    await asked;
    await showsAccount(name);
    return release;
  };
  const showsAccount = name =>
    page.waitForFunction(wanted => document.querySelector('#profile-form [name=displayName]')?.value === wanted, name);
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('odyle.account') || 'null')?.record?.id);
  // What the other tab does. Browsers bring a change of the storage to the other tabs a moment later,
  // so the held answer waits until this tab has it.
  const signIn = async ({ token, record }) => {
    await other.evaluate(session => localStorage.setItem('odyle.account', session), JSON.stringify({ token, record }));
    await page.waitForFunction(
      id => JSON.parse(localStorage.getItem('odyle.account') || 'null')?.record?.id === id,
      record.id,
    );
  };
  const signOut = async () => {
    await other.evaluate(() => localStorage.removeItem('odyle.account'));
    await page.waitForFunction(() => !localStorage.getItem('odyle.account'));
  };
  const signedInAgain = async () => {
    await signIn(one);
    await page.locator('[data-action="discord"]').waitFor({ state: 'detached' });
    await page.goto(url + '/#/account');
    await showsAccount('Renewing first');
  };
  const signedOut = async () => {
    await page.locator('[data-action="discord"]').waitFor({ timeout: 5000 });
    await toast(page).filter({ hasText: 'You signed out in another tab.' }).waitFor();
    assert.equal(await kept(), undefined);
  };
  // The other tab: the same browser storage without a dashboard of its own that reacts to it.
  const other = await page.context().newPage();
  try {
    await other.goto(url + '/api/odyle/announcement');
    // Another account signs in: the late answer neither puts the first one back nor keeps this tab on it.
    let release = await reloadHeld('Renewing first');
    await signIn(two);
    release();
    await showsAccount('Renewing second');
    assert.equal(await kept(), two.record.id);
    // A sign-out: the late answer does not sign this browser in again.
    release = await reloadHeld('Renewing second');
    await signOut();
    release();
    await signedOut();
    // The server out of reach meanwhile: signed out all the same, not "still signed in".
    await signedInAgain();
    release = await reloadHeld('Renewing first', 0);
    await signOut();
    release();
    await signedOut();
    // The same while the page waits for the next try: at once, not with it ten seconds later.
    await signedInAgain();
    (await reloadHeld('Renewing first', 0))();
    await page.getByRole('heading', { name: 'The Odyle server is out of reach' }).waitFor();
    await signOut();
    await signedOut();
    // Sign out everywhere in the other tab: the refusal of the old token leaves the new one alone.
    await signedInAgain();
    release = await reloadHeld('Renewing first', 401);
    await delay(1100); // tokens of one second are the same
    const renewed = await request('/api/collections/users/auth-refresh', {}, one);
    assert.equal(renewed.status, 200, JSON.stringify(renewed.data));
    await signIn(renewed.data);
    await page.waitForFunction(
      token => JSON.parse(localStorage.getItem('odyle.account')).token === token,
      renewed.data.token,
    );
    release();
    await page.waitForResponse('**/api/odyle/announcement');
    await showsAccount('Renewing first');
    assert.equal(await kept(), one.record.id);
    assert.equal(await page.locator('[data-action="discord"]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a profile compares with another character side by side, picked from a search, and the sides trade places', async () => {
  const left = '/armory/eu/2304/' + armorer[0],
    both = left + '/compare/eu/2304/' + armorerAlt[0];
  const { page, errors, close } = await open(null, '#' + left);
  try {
    await page.getByRole('heading', { name: 'Armorer', exact: true }).waitFor({ timeout: 15000 });
    // Compare opens the picker: the strongest of the class (never the character itself) and a search.
    await page.locator('[data-action="armory-compare"]').click();
    const picker = page.locator('#modal[open] .compare-picker');
    await picker.waitFor();
    assert.equal(await page.locator('#modal-title').innerText(), 'Compare Armorer with…');
    await picker.locator('.compare-picker-top .armory-spinner').waitFor({ state: 'detached' });
    assert.match(await picker.locator('.compare-picker-top').innerText(), /Strongest Chanter characters/i);
    await picker.locator('select[name="region"]').selectOption('GLOBAL_EU');
    await picker.locator('select[name="server"]').selectOption('Lumiel');
    await picker.locator('input[name="name"]').fill('Armorer');
    await picker.locator('[type="submit"]').click();
    const hit = picker.locator('.compare-picker-results [data-compare-pick]');
    await hit.first().waitFor();
    // The search lists the other Armorer, not the one compared.
    assert.equal(await hit.count(), 1);
    assert.equal(await hit.getAttribute('data-compare-pick'), 'eu/2304/' + armorerAlt[0]);
    await shot(page, 'armory-compare-picker');
    await hit.click();
    // The compare page: its own path, the second character fetched from PLAYNC while it shows.
    await page.waitForURL(url + both);
    await page.getByRole('heading', { name: 'Compare characters' }).waitFor();
    await page.locator('.compare-side h2', { hasText: 'Armorerx' }).waitFor({ timeout: 15000 });
    await page.locator('.compare-summary').waitFor();
    assert.equal(await page.title(), 'Armorer vs Armorerx · Odyle Armory');
    assert.match(
      await page.locator('.compare-summary tr', { hasText: 'Combat power' }).innerText(),
      /107,458\s*\+55,458\s*52,000/,
    );
    assert.equal(
      await page.locator('.compare-summary tr', { hasText: 'Combat power' }).locator('td.is-better').count(),
      1,
    );
    // Gear slot by slot: the same rod, better enchanted on the left, with its card on focus.
    const rod = page.locator('.compare-slot', { hasText: 'Main hand' });
    assert.match(await rod.locator('.compare-slot-head').innerText(), /Same item/i);
    assert.equal(
      await rod.locator('.compare-item').first().locator('.compare-chip.is-better').first().innerText(),
      '+15',
    );
    await rod.locator('.compare-item').first().focus();
    assert.ok(await rod.locator('.compare-item').first().locator('.armory-tip').isVisible());
    await page.keyboard.press('Escape');
    assert.match(
      await page.locator('.compare-slot', { hasText: 'Helmet' }).locator('.compare-slot-head').innerText(),
      /Only Armorerx/i,
    );
    assert.match(await page.locator('.compare-skills').innerText(), /Bolt[\s\S]*Shield Bash/);
    // Shared as a path, named after both and kept out of search engines.
    const served = await (await fetch(page.url())).text();
    assert.match(served, /<title>Armorer vs Armorerx · Odyle Armory<\/title>/);
    assert.match(served, /<meta name="robots" content="noindex">/);
    await shot(page, 'armory-compare');
    // The sides trade places. The pointer leaves the gear first: a card it hovers could cover the
    // button on a narrow screen.
    await page.mouse.move(0, 0);
    await page.locator('[data-action="compare-swap"]').click();
    await page.waitForURL(url + '/armory/eu/2304/' + armorerAlt[0] + '/compare/eu/2304/' + armorer[0]);
    await page.locator('.compare-side h2').first().filter({ hasText: 'Armorerx' }).waitFor();
    assert.equal(await page.title(), 'Armorerx vs Armorer · Odyle Armory');
    // Either side can be picked again; the other one stays.
    await page.locator('[data-compare-change="1"]').click();
    await picker.waitFor();
    assert.equal(await page.locator('#modal-title').innerText(), 'Compare Armorerx with…');
    await page.locator('#modal [data-action="close-dialog"]').click();
    // Back to the profile: its own page again, not the comparison under its address.
    await page.goBack();
    await page.waitForURL(url + both);
    await page.goBack();
    await page.waitForURL(url + left);
    await page.locator('main.armory-profile').waitFor();
    assert.equal(await page.locator('.compare-side').count(), 0);
    assert.doesNotMatch(await page.title(), / vs /);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
