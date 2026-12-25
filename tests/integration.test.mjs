import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { connect } from './sse.mjs';
import { createServer } from 'node:http';
import { pushService } from './push-service.mjs';
// The test backend's port; another run on the same machine sets its own (ODYLE_INTEGRATION_PORT).
const port = Number(process.env.ODYLE_INTEGRATION_PORT || 18090);
const url = `http://127.0.0.1:${port}`;
let child,
  directory,
  owner,
  player,
  viewer,
  outsider,
  room,
  code,
  viewerCode,
  publisher,
  playerApp,
  first,
  second,
  oauthServer,
  oauthUrl,
  playncServer,
  playncUrl,
  legacyId,
  legacyRoomId,
  legacyInvites;
let releaseServer,
  releaseUrl,
  releaseHits = 0,
  releaseDown = false;
// Stands in for Discord's webhook API; `discordAnswer` is the status it answers with.
let discordServer,
  discordUrl,
  discordPosts = [],
  discordAnswer = 204;
// Synthetic official portraits served by the PLAYNC stand-in; bump the version to change one.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
let portraitVersion = 1;
// The first start leaves these migrations out, so the legacy data the upgrade tests
// check is written to an older database; every later start applies them, in order. A later
// migration that builds on one of them is left out with it, as a real upgrade runs it after:
// the owners' indexes need the invite links' maker, room_shares the sharing lists and Season 2's
// dungeons the catalog's entries.
const upgrades = [
  '1791763203_packet_only.js',
  '1791763204_character_sharing.js',
  '1791763230_catalog_entries.go',
  '1791763231_invite_links.go',
  '1791763273_lookup_indexes.go',
  '1791763277_room_shares.go',
  '1791763302_season_2_rules.go',
];
let upgraded = false;
async function request(path, body, auth, method = 'POST') {
  const res = await fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth.token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json() };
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
const action = (name, body, auth) => request('/api/odyle/' + name, body, auth);
// The Windows app of a PC paired with the account, as the pair route pairs it (without its rate
// limit): its app token, its account and its device key; name names the PC. Since 1.0.0 the reader
// routes take only a paired PC: /session its device key, /report and /character its token.
async function pairedApp(user, name) {
  const paired = await request('/__test__/paired-app', { user: user.record.id, ...(name ? { name } : {}) });
  assert.equal(paired.status, 200, JSON.stringify(paired.data));
  return paired.data;
}
// A reader session of the paired app.
const openSession = (app, extra = {}) => action('session', { deviceKey: app.deviceKey, ...extra }, app);
// A server time is not later than now. Go reads the precise Windows clock and Node a
// coarser one, so a time the server just wrote can be a few milliseconds ahead.
const past = at => Date.parse(at) <= Date.now() + 1000;
// Realtime news is delivered a moment after a change; this delivers what is pending, so a
// stream opened next hears only of later changes.
const settle = async () => assert.equal((await request('/__test__/settle', {})).status, 200);
const snapshot = auth => request('/api/odyle/snapshot/' + room.id, undefined, auth, 'GET');
async function snapshot2(id, auth) {
  const res = await request('/api/odyle/snapshot/' + id, undefined, auth, 'GET');
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data;
}
async function stop() {
  if (child && child.exitCode === null) {
    const closed = new Promise(resolve => child.once('exit', resolve));
    child.kill();
    await closed;
  }
}
async function start() {
  // The test build of the backend (npm run backend:build): it approves only the synthetic
  // test-fixture-v1 adapter and adds the /__test__ routes (backend/odyle/testing.go).
  child = spawn(
    resolve('.runtime', process.platform === 'win32' ? 'odyle-test.exe' : 'odyle-test'),
    ['serve', `--http=127.0.0.1:${port}`, '--dir=' + join(directory, 'data')],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        DISCORD_CLIENT_ID: 'test-application',
        DISCORD_CLIENT_SECRET: 'test-only-secret',
        PLAYNC_SEARCH_URL: playncUrl + '/search',
        PLAYNC_ARMORY_URL: playncUrl,
        PLAYNC_IMAGE_URL: playncUrl,
        ODYLE_WINDOWS_RELEASE_URL: releaseUrl,
        ODYLE_DISCORD_WEBHOOK_BASE: discordUrl,
        ODYLE_TEST_SKIP_MIGRATIONS: upgraded ? '' : upgrades.join(','),
      },
    },
  );
  let log = '';
  child.stdout.on('data', v => (log += v));
  child.stderr.on('data', v => (log += v));
  // Up to 30 seconds: a busy machine takes a while to start the backend with all its migrations.
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(url + '/api/health')).ok) {
        const configured = await request('/__test__/oauth-provider', { url: oauthUrl });
        assert.equal(configured.status, 200, JSON.stringify(configured.data));
        return;
      }
    } catch {}
    await delay(100);
  }
  throw new Error(
    'The backend failed to start (build it with npm run backend:build): ' +
      log.replace(/http[^\s]*pbinstall[^\s]*/g, '[redacted]'),
  );
}
before(async () => {
  // Mock only Discord's remote responses; PocketBase still performs its real
  // OAuth code exchange, account creation, access rules and identity linking.
  oauthServer = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/token' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      if (new URLSearchParams(body).get('code') !== 'valid-test-discord-code') {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'invalid_grant' }));
        return;
      }
      res.end(JSON.stringify({ access_token: 'test-discord-access', token_type: 'Bearer', expires_in: 3600 }));
    } else if (req.url === '/user' && req.headers.authorization === 'Bearer test-discord-access') {
      res.end(
        JSON.stringify({
          id: '100000000000000001',
          username: 'oauth-tester',
          global_name: 'OAuth Tester',
          email: 'oauth@test.invalid',
          verified: true,
        }),
      );
    } else {
      res.writeHead(401);
      res.end('{}');
    }
  });
  await new Promise(resolve => oauthServer.listen(0, '127.0.0.1', resolve));
  oauthUrl = 'http://127.0.0.1:' + oauthServer.address().port;
  // Stands in for PLAYNC's public character search and portrait host. Lumiel EU is
  // server 2304; Nezekan on NA West is 1202 (NA East 1102 is searched first).
  playncServer = createServer((req, res) => {
    const query = new URL(req.url, 'http://x').searchParams,
      listed = { 'Pictured|2304|eu': '/images?charKey=1', 'Western|1202|naw': '/images?charKey=2' };
    if (req.url.startsWith('/search')) {
      if (query.get('keyword') === 'Broken') {
        res.writeHead(503);
        return res.end('{}');
      }
      const hit = listed[[query.get('keyword'), query.get('serverId'), query.get('region')].join('|')];
      res.setHeader('Content-Type', 'application/json');
      return res.end(
        JSON.stringify({
          list: hit
            ? [
                {
                  name: '<strong>' + query.get('keyword') + '</strong>',
                  serverId: Number(query.get('serverId')),
                  profileImageUrl: hit,
                },
              ]
            : [],
        }),
      );
    }
    if (req.url.startsWith('/images')) {
      res.setHeader('Content-Type', 'image/png');
      return res.end(Buffer.concat([png, Buffer.from([portraitVersion])]));
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise(resolve => playncServer.listen(0, '127.0.0.1', resolve));
  playncUrl = 'http://127.0.0.1:' + playncServer.address().port;
  // Stands in for GitHub's "latest release" API of the Windows companion repository.
  releaseServer = createServer((req, res) => {
    releaseHits++;
    if (releaseDown) {
      res.writeHead(503);
      return res.end('{}');
    }
    const asset = (name, size) => ({
      name,
      size,
      browser_download_url: 'https://github.com/oldbear24/odyle-windows/releases/download/v0.5.0.2/' + name,
    });
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        tag_name: 'v0.5.0.2',
        name: 'Odyle 0.5.0.2',
        html_url: 'https://github.com/oldbear24/odyle-windows/releases/tag/v0.5.0.2',
        published_at: '2026-10-13T22:34:09Z',
        draft: false,
        prerelease: false,
        assets: [
          asset('odyle-0.5.0.2-win-x64-self-contained.zip', 71595826),
          asset('odyle-0.5.0.2-win-x64-self-contained.zip.sha256', 108),
          asset('odyle-0.5.0.2-win-x64.zip', 217557),
          asset('odyle-0.5.0.2-win-x64.zip.sha256', 93),
          asset('odyle-0.5.0.2-win-arm64.zip', 210000),
          asset('odyle-0.5.0.2-win-arm64-self-contained.zip', 70000000),
          asset('odyle-0.5.0.2-win-x64-setup.exe', 52428800),
          asset('odyle-0.5.0.2-win-x64-setup.exe.sha256', 100),
        ],
      }),
    );
  });
  await new Promise(resolve => releaseServer.listen(0, '127.0.0.1', resolve));
  releaseUrl = 'http://127.0.0.1:' + releaseServer.address().port + '/releases/latest';
  discordServer = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    // The webhook's name, read when it is connected.
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ name: 'Raid hook', channel_id: '1' }));
      return;
    }
    discordPosts.push({ method: req.method, path: req.url, body: JSON.parse(body || '{}') });
    res.writeHead(discordAnswer);
    res.end(discordAnswer === 204 ? '' : '{}');
  });
  await new Promise(resolve => discordServer.listen(0, '127.0.0.1', resolve));
  discordUrl = 'http://127.0.0.1:' + discordServer.address().port;
  directory = await mkdtemp(join(tmpdir(), 'odyle-account-test-'));
  // Synthetic accounts, the jobs run on demand and records written directly come from the
  // test build's /__test__ routes. There is no password login, test auth route or
  // Discord bypass in production.
  await start();
  const users = await Promise.all(
    ['Owner', 'Player', 'Viewer', 'Outsider'].map(name => request('/__test__/account', { name })),
  );
  for (const result of users) assert.equal(result.status, 200, JSON.stringify(result.data));
  [owner, player, viewer, outsider] = users.map(r => r.data);
  const legacy = await request('/__test__/legacy', { user: outsider.record.id });
  assert.equal(legacy.status, 200);
  legacyId = legacy.data.id;
  const legacyRoom = await request('/__test__/legacy-room', { user: outsider.record.id });
  assert.equal(legacyRoom.status, 200, JSON.stringify(legacyRoom.data));
  legacyRoomId = legacyRoom.data.id;
  assert.equal((await request('/__test__/legacy-catalog', {})).status, 200);
  // Invite links made before links had a maker, a label or a use limit.
  const made = await request('/__test__/legacy-invites', { room: legacyRoomId, user: outsider.record.id });
  assert.equal(made.status, 200, JSON.stringify(made.data));
  legacyInvites = made.data.invites;
  await stop();
  upgraded = true;
  await start();
});
after(async () => {
  await stop();
  for (const server of [oauthServer, playncServer, releaseServer, discordServer])
    if (server) await new Promise(resolve => server.close(resolve));
  if (directory) await rm(directory, { recursive: true, force: true });
});
test('packet-only upgrade preserves legacy totals and removes current confidence', async () => {
  const legacy = await request('/api/collections/characters/records/' + legacyId, undefined, outsider, 'GET');
  assert.equal(legacy.status, 200);
  assert.equal(legacy.data.value, 123);
  assert.equal(legacy.data.confirmed, true);
  assert.equal(legacy.data.valid, false);
  assert.equal(legacy.data.source, 'manual');
  assert.equal(legacy.data.lastReadingAt, '2026-10-12 12:00:00.000Z');
});
test('per-character upgrade keeps every character of a sharing membership shared', async () => {
  const listed = (await request('/api/odyle/rooms', undefined, outsider, 'GET')).data.rooms.find(
    r => r.id === legacyRoomId,
  );
  assert.deepEqual(listed.sharedCharacters, [legacyId]);
  assert.equal(listed.sharing, true);
  const own = (await request('/api/odyle/snapshot/' + legacyRoomId, undefined, outsider, 'GET')).data.members[0];
  assert.equal(own.characters[0].shared, true);
  assert.equal(own.sharing, true);
});
test('invite links from before the upgrade keep working, name the room owner and are listed', async () => {
  const legacyCode = legacyInvites.find(i => i.role === 'reporter').code;
  const shown = await action('invite-preview', { code: legacyCode });
  assert.deepEqual(shown.data, {
    state: 'valid',
    room: 'Legacy room',
    inviter: 'Outsider',
    role: 'reporter',
    members: 1,
  });
  const listed = (await request('/api/odyle/invites/' + legacyRoomId, undefined, outsider, 'GET')).data.invites;
  assert.deepEqual(
    listed.map(l => [l.role, l.label, l.maxUses, l.uses]),
    [
      ['reporter', '', 0, 0],
      ['viewer', '', 0, 0],
    ],
  );
  assert.equal(JSON.stringify(listed).includes(legacyCode), false);
});
test('Web Push sends a test, run reminders and cap alerts that only the browser can read', async () => {
  const user = (await request('/__test__/account', { name: 'Pushed player' })).data,
    operator = (await request('/__test__/superuser', {})).data;
  const service = await pushService();
  try {
    const on = await request(
      '/api/odyle/push-subscribe',
      { endpoint: service.endpoint, keys: service.keys, language: 'cs', device: 'Firefox on Android' },
      user,
    );
    assert.equal(on.status, 200, JSON.stringify(on.data));
    assert.match(on.data.push.publicKey, /^B[A-Za-z0-9_-]{86}$/);
    assert.deepEqual(
      on.data.push.devices.map(d => d.device),
      ['Firefox on Android'],
    );
    const tested = await request('/api/odyle/push-test', {}, user);
    assert.equal(tested.status, 200);
    assert.equal(tested.data.sent, 1);
    assert.deepEqual(service.received.at(-1).message, {
      title: 'Oznámení Odyle fungují',
      body: 'Toto zařízení ukáže připomínky runů a upozornění na strop i se zavřeným dashboardem.',
      tag: 'test',
      page: '#/account',
    });
    const headers = service.received.at(-1).headers;
    assert.equal(headers['content-encoding'], 'aes128gcm');
    assert.match(headers.authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=B[\w-]{86}$/);
    // A run in 10 minutes, which the planner goes to: one reminder at the default 15 minutes.
    const roomId = (await request('/api/odyle/create', { name: 'Push room' }, user)).data.room.id;
    assert.equal(
      (
        await request(
          '/api/odyle/plan',
          { roomId, dungeon: 'Fire Temple', startsAt: new Date(Date.now() + 10 * 60000).toISOString() },
          user,
        )
      ).status,
      200,
    );
    const reminded = await runJob('odyle-push', operator);
    assert.equal(reminded.status, 200, JSON.stringify(reminded.data));
    assert.equal(reminded.data.result.done, 1);
    assert.match(service.received.at(-1).message.title, /^Fire Temple začíná za (9|10) min$/);
    assert.equal(service.received.at(-1).message.page, '#/room/' + roomId);
    assert.equal((await runJob('odyle-push', operator)).data.result.done, 0, 'reminded once');
    // A cap alert: cap alerts on, a character 15 Odyle below the cap.
    assert.equal(
      (
        await request(
          '/api/odyle/notifications',
          {
            channels: { tray: true, browser: true, push: true },
            leadMinutes: [15],
            kinds: { runs: true, cap: true },
            capTicks: 1,
            quiet: { from: '', to: '', timeZone: '' },
          },
          user,
        )
      ).status,
      200,
    );
    const pushReader = await pairedApp(user),
      session = (await openSession(pushReader)).data;
    assert.equal(
      (
        await request(
          '/api/odyle/report',
          {
            sessionId: session.sessionId,
            sequence: 1,
            characterName: 'Pushcap',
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
          pushReader,
        )
      ).status,
      200,
    );
    assert.equal((await runJob('odyle-cap-alerts', operator)).data.result.done, 1);
    assert.equal(service.received.at(-1).message.title, 'Pushcap brzy dosáhne stropu');
    // The export lists the device; a push service that forgot it removes it.
    assert.equal(
      (await request('/api/odyle/export', undefined, user, 'GET')).data.pushSubscriptions[0].device,
      'Firefox on Android',
    );
    service.status = 410;
    assert.equal((await request('/api/odyle/push-test', {}, user)).status, 400);
    assert.deepEqual((await request('/api/odyle/account', undefined, user, 'GET')).data.push.devices, []);
    // Turned off, nothing is sent.
    service.status = 201;
    assert.equal(
      (
        await request(
          '/api/odyle/push-subscribe',
          { endpoint: service.endpoint, keys: service.keys, language: 'en', device: 'Firefox on Android' },
          user,
        )
      ).status,
      200,
    );
    assert.equal((await request('/api/odyle/push-unsubscribe', { endpoint: service.endpoint }, user)).status, 200);
    const count = service.received.length;
    assert.equal((await request('/api/odyle/push-test', {}, user)).status, 400);
    assert.equal(service.received.length, count);
    // Push services other than the known ones are refused.
    assert.equal(
      (await request('/api/odyle/push-subscribe', { endpoint: 'https://10.0.0.1/push', keys: service.keys }, user))
        .status,
      400,
    );
  } finally {
    service.close();
  }
});
test('the alerts a player chose reach their devices by push and their own topic, and an older app keeps them', async () => {
  const user = (await request('/__test__/account', { name: 'Alerted player' })).data,
    operator = (await request('/__test__/superuser', {})).data,
    settings = body => request('/api/odyle/admin/settings', body, operator, body === undefined ? 'GET' : 'POST'),
    { catalog } = (await settings()).data.settings;
  const service = await pushService();
  try {
    assert.equal((await settings({ catalog: [{ name: 'Alert Temple', cost: 40 }] })).status, 200);
    assert.equal(
      (
        await request(
          '/api/odyle/push-subscribe',
          { endpoint: service.endpoint, keys: service.keys, language: 'cs', device: 'Edge on Windows' },
          user,
        )
      ).status,
      200,
    );
    const reader = await pairedApp(user),
      session = (await openSession(reader)).data;
    let sequence = 0;
    const read = async (base, kind) => {
      const res = await request(
        '/api/odyle/report',
        {
          sessionId: session.sessionId,
          sequence: ++sequence,
          characterName: 'Alertia',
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
        reader,
      );
      assert.equal(res.status, 200, JSON.stringify(res.data));
    };
    await read(5, 'snapshot');
    const page = (await request('/api/odyle/account', undefined, user, 'GET')).data;
    assert.deepEqual([page.notifications.affordable, page.notifications.kinds.short], [[], false]);
    assert.deepEqual(page.alertChoices.dungeons, [{ name: 'Alert Temple', cost: 40 }]);
    const character = page.alertChoices.characters[0].id,
      older = {
        channels: { tray: true, browser: true, push: true },
        leadMinutes: [15],
        kinds: { runs: true, cap: false },
        capTicks: 1,
        quiet: { from: '', to: '', timeZone: '' },
      },
      chosen = [{ character, dungeon: 'Alert Temple' }];
    assert.equal((await request('/api/odyle/notifications', { ...older, affordable: chosen }, user)).status, 200);
    // An app that does not know them saves the rest.
    const kept = await request('/api/odyle/notifications', { ...older, capTicks: 2 }, user);
    assert.deepEqual([kept.data.notifications.affordable, kept.data.notifications.capTicks], [chosen, 2]);
    // The job may also run on its schedule meanwhile, so what arrived counts, not what a run did.
    const run = async () => {
      const ran = await runJob('odyle-player-alerts', operator);
      assert.deepEqual([ran.status, ran.data.result.failed], [200, 0], JSON.stringify(ran.data));
    };
    const arrived = () => service.received.filter(r => r.message.tag === 'afford-' + character);
    await run();
    assert.equal(arrived().length, 0);
    await read(45, 'other');
    await run();
    await run();
    assert.deepEqual(
      arrived().map(r => r.message),
      [
        {
          title: 'Alertia má dost Odyle',
          body: 'Teď 45 Odyle, to stačí na: Alert Temple (40).',
          tag: 'afford-' + character,
          page: '#/',
        },
      ],
    );
    const exported = (await request('/api/odyle/export', undefined, user, 'GET')).data;
    assert.deepEqual(exported.notifications.affordable, chosen);
    assert.deepEqual(Object.values(exported.alertsTold), ['enough']);
  } finally {
    service.close();
    assert.equal((await settings({ catalog })).status, 200);
  }
});
test('catalog upgrade turns saved dungeon names into entries that cost Odyle per cube, with Season 2 in them', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    settings = body => request('/api/odyle/admin/settings', body, operator, body === undefined ? 'GET' : 'POST');
  const entry = (name, more = {}) => ({ name, cost: 0, partySize: 0, category: '', unconfirmed: false, ...more }),
    modes = of => Object.entries(of).map(([name, combatPower]) => ({ name, combatPower }));
  // Season 2 adds its two dungeons and the combat power the game asks for where it is known.
  const entries = [
    entry('Fire Temple', { modes: modes({ Normal: 80000, Hard: 120000 }) }),
    entry('Udas Temple'),
    entry('Cradle of Nihility', {
      partySize: 5,
      category: 'Expedition',
      unconfirmed: true,
      modes: modes({ Normal: 180000, Hard: 220000 }),
    }),
    entry('Submerged Life Temple', {
      partySize: 5,
      category: 'Transcendence',
      unconfirmed: true,
      modes: modes({ 'Stage 1': 180000, 'Stage 2': 210000, 'Stage 3': 240000 }),
    }),
  ];
  try {
    const saved = (await settings()).data.settings;
    assert.deepEqual([saved.dungeons, saved.catalog], [undefined, entries]);
    // Rooms get the entries as `catalog` (the names alone as `dungeons` went in 1.0.0).
    const room = await snapshot2(legacyRoomId, outsider);
    assert.deepEqual([room.dungeons, room.catalog, room.room.cost], [undefined, entries, 40]);
    assert.equal(
      (await action('wishlist', { roomId: legacyRoomId, dungeon: 'Old Cave', wanted: true }, outsider)).status,
      400,
    );
  } finally {
    assert.equal((await settings({ catalog: [] })).status, 200);
  }
});
test('first Discord OAuth sign-in creates an account; repeat sign-in retains its rooms', async () => {
  const credentials = {
    provider: 'discord',
    code: 'valid-test-discord-code',
    codeVerifier: 'a'.repeat(43),
    redirectURL: url + '/api/oauth2-redirect',
    createData: { displayName: 'Adventurer' },
  };
  const firstLogin = await request('/api/collections/users/auth-with-oauth2', credentials);
  assert.equal(firstLogin.status, 200, JSON.stringify(firstLogin.data));
  assert.equal(firstLogin.data.meta.isNew, true);
  assert.equal(firstLogin.data.record.email, 'oauth@test.invalid');
  // The dashboard replaces the placeholder name through the profile route; the users
  // collection itself is closed to writes, so its checks cannot be bypassed.
  const profile = await action('profile', { displayName: 'OAuth Tester' }, firstLogin.data);
  assert.equal(profile.status, 200, JSON.stringify(profile.data));
  assert.equal(profile.data.record.displayName, 'OAuth Tester');
  for (const change of [
    { displayName: '   ' },
    { lastActiveAt: '2099-01-01 00:00:00.000Z' },
    { email: 'other@test.invalid' },
  ])
    assert.equal(
      (await request('/api/collections/users/records/' + firstLogin.data.record.id, change, firstLogin.data, 'PATCH'))
        .status,
      403,
    );
  const created = await action('create', { name: 'OAuth room' }, firstLogin.data);
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const again = await request('/api/collections/users/auth-with-oauth2', credentials);
  assert.equal(again.status, 200, JSON.stringify(again.data));
  assert.equal(again.data.meta.isNew, false);
  assert.equal(again.data.record.id, firstLogin.data.record.id);
  const saved = await request('/api/odyle/rooms', undefined, again.data, 'GET');
  assert.equal(saved.data.rooms[0].id, created.data.room.id);
  // The data export names the Discord identity the account signs in with.
  const exported = await request('/api/odyle/export', undefined, again.data, 'GET');
  assert.equal(exported.status, 200, JSON.stringify(exported.data));
  assert.deepEqual(
    exported.data.account.signIns.map(a => [a.provider, a.providerId]),
    [['discord', '100000000000000001']],
  );
  assert.equal(exported.data.account.email, 'oauth@test.invalid');
  const invalid = await request('/api/collections/users/auth-with-oauth2', { ...credentials, code: 'invalid-code' });
  assert.equal(invalid.status, 400);
});
test('character identity can be saved before any game reading without accepting manual energy', async () => {
  const user = await pairedApp((await request('/__test__/account', { name: 'Character metadata' })).data);
  const identity = { characterName: ' NewMain ', server: ' Lumiel ', region: 'GLOBAL_EU' };
  assert.equal((await action('character', identity)).status, 401);
  // A browser's token saves no character (1.0.0): only the app of a paired PC does.
  const browser = (await request('/__test__/account', { name: 'Character metadata' })).data;
  assert.equal((await action('character', identity, browser)).status, 401);
  const saves = await Promise.all(Array.from({ length: 3 }, () => action('character', identity, user)));
  for (const save of saves) assert.equal(save.status, 200, JSON.stringify(save.data));
  const c = saves[0].data.character;
  assert.equal(new Set(saves.map(s => s.data.character.id)).size, 1);
  assert.equal(c.user, user.record.id);
  assert.equal(c.characterName, 'NewMain');
  assert.equal(c.server, 'Lumiel');
  assert.equal(c.confirmed, false);
  assert.equal(c.valid, false);
  assert.equal(c.lastReadingAt, '');
  assert.equal(c.lastSeenAt, '');
  assert.equal(c.source, '');
  for (const extra of [
    { value: 390 },
    { user: owner.record.id },
    { confirmed: true },
    { source: 'packet' },
    { characterId: legacyId },
  ])
    assert.equal((await action('character', { ...identity, ...extra }, user)).status, 400);
  for (const bad of [{ characterName: '' }, { server: '' }, { region: 'KR' }])
    assert.equal((await action('character', { ...identity, ...bad }, user)).status, 400);
  assert.equal((await request('/api/collections/characters/records/' + c.id, undefined, outsider, 'GET')).status, 404);
  const session = (await openSession(user)).data;
  const reported = await action(
    'report',
    {
      ...identity,
      characterId: c.id,
      sessionId: session.sessionId,
      sequence: 1,
      value: 265,
      source: 'packet',
      parserVersion: 'test-fixture-v1',
      confirmed: true,
    },
    user,
  );
  assert.equal(reported.status, 200);
  const again = (await action('character', identity, user)).data.character;
  assert.equal(again.id, c.id);
  assert.equal(again.value, 265);
  assert.equal(again.confirmed, true);
  assert.equal(again.lastReadingAt, reported.data.character.lastReadingAt);
  await stop();
  await start();
  assert.equal((await request('/api/collections/characters/records/' + c.id, undefined, user, 'GET')).data.value, 265);
});
test('characters get their official portrait from the game; players cannot change it', async () => {
  const [author, mate] = await Promise.all(
    ['Portrait owner', 'Portrait mate'].map(async name => (await request('/__test__/account', { name })).data),
  );
  const authorApp = await pairedApp(author);
  const save = async (characterName, server, region = 'GLOBAL_EU') =>
    (await action('character', { characterName, server, region }, authorApp)).data.character;
  // NA East and West share server names; Western is only listed on NA West.
  const c = await save('Pictured', 'Lumiel'),
    western = await save('Western', 'Nezekan', 'GLOBAL_NA');
  // Not listed by the search, an unknown server name and a search outage.
  const missing = [await save('Unlisted', 'Lumiel'), await save('Pictured', 'Atreia'), await save('Broken', 'Lumiel')];
  const made = (await action('create', { name: 'Portrait room' }, author)).data;
  assert.equal((await action('join', { code: made.invites.find(i => i.role === 'reporter').code }, mate)).status, 200);
  const own = async (id = c.id) =>
    (await request('/api/collections/characters/records/' + id, undefined, author, 'GET')).data;
  const file = async name => fetch(url + '/api/files/characters/' + c.id + '/' + name);
  const seen = async auth =>
    (await request('/api/odyle/snapshot/' + made.room.id, undefined, auth, 'GET')).data.members
      .flatMap(m => m.characters)
      .find(x => x.id === c.id);
  // Each cron run handles five characters; other tests leave a few unchecked ones too.
  const refresh = async () => {
    for (let i = 0; i < 3; i++) assert.equal((await request('/__test__/refresh-portraits', {})).status, 200);
  };
  const dayLater = async () => assert.equal((await request('/__test__/age-portrait', { id: c.id })).status, 200);

  // A saved character gets its portrait right away, without waiting for the job.
  for (let i = 0; i < 50 && !(await own()).portrait; i++) await delay(50);
  assert.match((await own()).portrait, /\.png$/);
  await refresh();
  const game = await own();
  assert.match(game.portrait, /\.png$/);
  assert.equal('portraitHash' in game || 'portraitCheckedAt' in game || 'portraitMisses' in game, false);
  assert.equal(game.confirmed, false);
  assert.equal(game.lastReadingAt, '');
  const served = await file(game.portrait);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await served.arrayBuffer()), Buffer.concat([png, Buffer.from([1])]));
  assert.match((await own(western.id)).portrait, /\.png$/);
  for (const m of missing) assert.equal((await own(m.id)).portrait, '', m.characterName + ' on ' + m.server);

  // Rechecked daily; the file is only rewritten when the official image changed.
  await refresh();
  assert.equal((await own()).portrait, game.portrait);
  await dayLater();
  await refresh();
  assert.equal((await own()).portrait, game.portrait);
  portraitVersion = 2;
  await dayLater();
  await refresh();
  const updated = await own();
  assert.notEqual(updated.portrait, game.portrait);
  assert.equal((await file(game.portrait)).status, 404);

  // Rooms see the picture only for characters shared with them.
  assert.equal((await seen(author)).portrait, updated.portrait);
  assert.equal(await seen(mate), undefined);
  assert.equal(
    (await action('sharing', { roomId: made.room.id, characterId: c.id, enabled: true }, author)).status,
    200,
  );
  assert.equal((await seen(mate)).portrait, updated.portrait);

  // Players have no way to set or replace a picture.
  const form = () => {
    const f = new FormData();
    f.append('characterId', c.id);
    f.append('portrait', new Blob([png], { type: 'image/png' }), 'mine.png');
    return f;
  };
  assert.equal(
    (
      await fetch(url + '/api/odyle/portrait', {
        method: 'POST',
        headers: { Authorization: author.token },
        body: form(),
      })
    ).status,
    404,
  );
  assert.equal((await action('portrait', { characterId: c.id, source: 'game' }, author)).status, 404);
  assert.equal(
    (
      await fetch(url + '/api/collections/characters/records/' + c.id, {
        method: 'PATCH',
        headers: { Authorization: author.token },
        body: form(),
      })
    ).status,
    403,
  );
  assert.equal((await own()).portrait, updated.portrait);
});
test('expiry cron keeps invites three days past their expiry, so they still name their room, and keeps pairing codes', async () => {
  // Stored dates read '2026-10-13 21:40:00.000Z'; comparing them with an ISO 'T' timestamp
  // treated anything later on the same UTC day as expired, so fresh codes died at the next tick.
  const [author, guest] = await Promise.all(
    ['Expiry owner', 'Expiry guest'].map(async name => (await request('/__test__/account', { name })).data),
  );
  const made = (await action('create', { name: 'Expiry room' }, author)).data;
  const [fresh, stale] = ['reporter', 'viewer'].map(role => made.invites.find(i => i.role === role).code);
  const old = (await action('invite-create', { roomId: made.room.id, expiresIn: 1800 }, author)).data.invite.code;
  const pairing = (await action('desktop-code', {}, author)).data;
  assert.equal((await request('/__test__/expire-invite', { code: stale })).status, 200);
  assert.equal((await request('/__test__/expire-invite', { code: old, days: 3 })).status, 200);
  const swept = await request('/__test__/cleanup', { codes: [fresh, stale, old] });
  assert.equal(swept.status, 200, JSON.stringify(swept.data));
  assert.deepEqual(swept.data.kept, [fresh, stale]);
  assert.equal((await action('join', { code: stale }, guest)).status, 400);
  const joined = await action('join', { code: fresh }, guest);
  assert.equal(joined.status, 200, JSON.stringify(joined.data));
  // A member opening an expired link of the room lands in it.
  assert.equal((await action('join', { code: stale }, guest)).data.alreadyMember, true);
  // The expired link names only its room; the purged one nothing.
  assert.deepEqual((await action('invite-preview', { code: stale })).data, { state: 'expired', room: 'Expiry room' });
  assert.deepEqual((await action('invite-preview', { code: old })).data, { state: 'unknown' });
  const paired = await action('pair', { code: pairing.code });
  assert.equal(paired.status, 200, JSON.stringify(paired.data));
});
test('owners make invite links one by one, list them from any browser and revoke one; previews name the room', async () => {
  const [lead, guest, second, stranger] = await Promise.all(
    ['Link lead', 'Link guest', 'Link second', 'Link stranger'].map(
      async name => (await request('/__test__/account', { name })).data,
    ),
  );
  const made = (await action('create', { name: 'Link room' }, lead)).data,
    roomId = made.room.id;
  // A new room starts with a player and a viewer link for a day, player first, each with its id.
  assert.deepEqual(
    made.invites.map(i => [i.role, typeof i.id, i.maxUses]),
    [
      ['reporter', 'string', 0],
      ['viewer', 'string', 0],
    ],
  );
  assert.ok(Date.parse(made.invites[0].expiresAt.replace(' ', 'T')) - Date.now() > 23 * 3600000);
  const created = await action(
    'invite-create',
    { roomId, role: 'viewer', expiresIn: 604800, maxUses: 1, label: 'Discord' },
    lead,
  );
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const { invite } = created.data;
  assert.match(invite.code, /^[A-Z2-9]{12}$/);
  // The list never carries codes; player links come first.
  const listed = (await request('/api/odyle/invites/' + roomId, undefined, lead, 'GET')).data.invites;
  assert.deepEqual(
    listed.map(l => [l.role, l.label, l.maxUses, l.uses]),
    [
      ['reporter', '', 0, 0],
      ['viewer', 'Discord', 1, 0],
      ['viewer', '', 0, 0],
    ],
  );
  assert.equal(JSON.stringify(listed).includes(invite.code), false);
  assert.equal('code' in listed[1], false);
  assert.equal((await request('/api/odyle/invites/' + roomId, undefined, stranger, 'GET')).status, 403);
  assert.equal(
    (await action('invite-create', { roomId, expiresIn: 3600 }, lead)).data.message,
    'An invite link lasts 30 minutes, 24 hours or 7 days.',
  );
  // Before signing in: the room, who made the link, the role and the members.
  assert.deepEqual(
    (await action('invite-preview', { code: invite.code.toLowerCase().match(/.{4}/g).join('-') })).data,
    { state: 'valid', room: 'Link room', inviter: 'Link lead', role: 'viewer', members: 1 },
  );
  // Its one join, then it is used up for everyone else; its joiner may open it again.
  const joined = await action('join', { code: invite.code }, guest);
  assert.equal(joined.data.membership.role, 'viewer');
  assert.equal(joined.data.alreadyMember, undefined);
  assert.equal((await action('join', { code: invite.code }, guest)).data.alreadyMember, true);
  assert.equal((await action('join', { code: invite.code }, second)).status, 400);
  assert.deepEqual((await action('invite-preview', { code: invite.code })).data, {
    state: 'expired',
    room: 'Link room',
  });
  // Revoking one link leaves the others working.
  const revoked = await action('invite-revoke', { roomId, inviteId: made.invites[1].id }, lead);
  assert.deepEqual(
    revoked.data.invites.map(l => l.id),
    [made.invites[0].id],
  );
  assert.equal((await action('invite-revoke', { roomId, inviteId: made.invites[0].id }, guest)).status, 403);
  assert.equal((await action('join', { code: made.invites[1].code }, second)).status, 400);
  assert.deepEqual((await action('invite-preview', { code: made.invites[1].code })).data, { state: 'unknown' });
  assert.equal((await action('join', { code: made.invites[0].code }, second)).status, 200);
  // The export lists the links the account made, without codes.
  const exported = (await request('/api/odyle/export', undefined, lead, 'GET')).data.inviteLinks;
  assert.deepEqual(exported.map(l => [l.name, l.role, l.uses]).sort(), [
    ['Link room', 'reporter', 1],
    ['Link room', 'viewer', 1],
  ]);
  assert.equal(JSON.stringify(exported).includes(invite.code), false);
});
test('invite links unfurl with the general page tags, the icon under a public Application URL', async () => {
  const page = async (headers = {}) => {
    const res = await fetch(url + '/', { headers });
    return { status: res.status, etag: res.headers.get('etag'), text: await res.text() };
  };
  const plain = await page();
  assert.equal(plain.status, 200);
  assert.ok(plain.text.includes('<meta property="og:title" content="Odyle — Party command">'));
  assert.ok(plain.text.includes('<meta property="og:image" content="./icon-512.png">'));
  assert.ok(!plain.text.includes('rel="canonical"'), 'no address to name without a public Application URL');
  const operator = (await request('/__test__/superuser', {})).data,
    appURL = value => request('/api/settings', { meta: { appURL: value } }, operator, 'PATCH');
  assert.equal((await appURL('https://odyle.example')).status, 200);
  try {
    const named = await page();
    assert.ok(
      named.text.includes('<meta property="og:image" content="https://odyle.example/icon-512.png">'),
      named.text,
    );
    assert.ok(named.text.includes('<link rel="canonical" href="https://odyle.example/">'), named.text);
    assert.notEqual(named.etag, plain.etag);
    assert.equal((await page({ 'If-None-Match': named.etag })).status, 304);
  } finally {
    assert.equal((await appURL('http://localhost:8090')).status, 200);
  }
  assert.equal((await page()).etag, plain.etag);
});
test('room members keep a shared dungeon wishlist', async () => {
  const [author, mate, watcher, stranger] = await Promise.all(
    ['Wish owner', 'Wish mate', 'Wish viewer', 'Wish stranger'].map(
      async name => (await request('/__test__/account', { name })).data,
    ),
  );
  const made = (await action('create', { name: 'Wishlist room' }, author)).data,
    roomId = made.room.id;
  for (const [auth, role] of [
    [mate, 'reporter'],
    [watcher, 'viewer'],
  ])
    assert.equal((await request('/__test__/member', { room: roomId, user: auth.record.id, role })).status, 200);
  const wish = (auth, dungeon, wanted = true, extra = {}) =>
    action('wishlist', { roomId, dungeon, wanted, ...extra }, auth);
  const listed = async auth =>
    (await request('/api/odyle/snapshot/' + roomId, undefined, auth, 'GET')).data.wishlist.map(w => [
      w.dungeon,
      w.users,
    ]);

  // Free-text names: differently typed names join one entry, which keeps its first
  // spelling; the most wanted dungeon comes first and every member sees the list.
  assert.equal((await wish(author, 'Draupnir Cave')).status, 200);
  const added = await wish(mate, '  Fire   Temple ');
  assert.equal(added.status, 200, JSON.stringify(added.data));
  assert.deepEqual(
    added.data.wishlist.map(w => w.dungeon),
    ['Draupnir Cave', 'Fire Temple'],
  );
  for (let i = 0; i < 2; i++) assert.equal((await wish(author, 'FIRE temple')).status, 200);
  const both = [
    ['Fire Temple', [mate.record.id, author.record.id]],
    ['Draupnir Cave', [author.record.id]],
  ];
  assert.deepEqual(await listed(watcher), both);
  assert.deepEqual(await listed(mate), both);

  // Viewers only read it, outsiders get nothing and the collection is closed to direct access.
  await settle();
  const stream = await connect(url, watcher.token, 'odyle.room.' + roomId);
  try {
    assert.equal((await wish(watcher, 'Udas Temple')).status, 403);
    assert.equal((await wish(stranger, 'Udas Temple')).status, 403);
    assert.equal(await stream.next(250), null);
    assert.equal((await wish(mate, 'Udas Temple')).status, 200);
    assert.equal((await stream.next())?.data.refresh, true);
  } finally {
    await stream.close();
  }
  assert.equal((await request('/api/odyle/snapshot/' + roomId, undefined, stranger, 'GET')).status, 403);
  assert.equal((await request('/api/collections/room_wishes/records', undefined, author, 'GET')).status, 403);
  for (const bad of [{ dungeon: '' }, { dungeon: 'x'.repeat(61) }, { wanted: 'yes' }])
    assert.equal(
      (await action('wishlist', { roomId, dungeon: 'Fire Temple', wanted: true, ...bad }, mate)).status,
      400,
    );

  // Members take only themselves off; only the owner clears an entry for everyone.
  assert.equal((await wish(mate, 'fire temple', false)).status, 200);
  assert.equal((await wish(mate, 'Draupnir Cave', false, { everyone: true })).status, 403);
  assert.equal((await wish(author, 'Draupnir Cave', true, { everyone: true })).status, 400);
  assert.deepEqual(await listed(author), [
    ['Draupnir Cave', [author.record.id]],
    ['Fire Temple', [author.record.id]],
    ['Udas Temple', [mate.record.id]],
  ]);
  assert.equal((await wish(author, 'draupnir cave', false, { everyone: true })).status, 200);

  // A member who leaves takes their entries along.
  assert.equal((await action('leave', { roomId }, mate)).status, 200);
  assert.deepEqual(await listed(author), [['Fire Temple', [author.record.id]]]);
});
test('accounts keep private daily and weekly checklists that reset by time', async () => {
  const [me, other] = await Promise.all(
    ['Task owner', 'Task other'].map(async name => (await request('/__test__/account', { name })).data),
  );
  const list = auth => request('/api/odyle/tasks', undefined, auth, 'GET');
  const change = (body, auth = me) => action('task', body, auth);
  // Defaults match the Global service: 07:00 UTC daily, Wednesday weekly; both are server settings.
  const empty = await list(me);
  assert.equal(empty.status, 200, JSON.stringify(empty.data));
  assert.deepEqual(empty.data.tasks, []);
  assert.deepEqual(empty.data.resets, { dailyResetHour: 7, weeklyResetDay: 'wednesday' });
  assert.ok(empty.data.serverNow);
  const added = await change({ title: '  Daily   dungeon ', cadence: 'daily' });
  assert.equal(added.status, 200, JSON.stringify(added.data));
  assert.equal((await change({ title: 'Weekly boss', cadence: 'weekly' })).status, 200);
  for (const bad of [
    { title: '', cadence: 'daily' },
    { title: 'x'.repeat(61), cadence: 'daily' },
    { title: 'Run', cadence: 'monthly' },
    { title: 'Run' },
  ])
    assert.equal((await change(bad)).status, 400);
  const mine = (await list(me)).data.tasks;
  assert.deepEqual(
    mine.map(t => [t.title, t.cadence, t.doneAt]),
    [
      ['Daily dungeon', 'daily', ''],
      ['Weekly boss', 'weekly', ''],
    ],
  );
  const [daily, weekly] = mine;
  // Checking stores the time and unchecking clears it; clients compare it with the reset.
  const before = Date.now() - 1000,
    done = await change({ id: daily.id, done: true });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  const stamp = done.data.tasks.find(t => t.id === daily.id).doneAt;
  assert.ok(Date.parse(stamp.replace(' ', 'T')) >= before, stamp);
  assert.equal(done.data.tasks.find(t => t.id === weekly.id).doneAt, '');
  assert.equal((await change({ id: daily.id, done: false })).data.tasks[0].doneAt, '');
  assert.equal((await change({ id: daily.id })).status, 400);
  // Private: another account neither sees nor changes them, and the collection is closed.
  assert.deepEqual((await list(other)).data.tasks, []);
  assert.equal((await change({ id: daily.id, done: true }, other)).status, 403);
  assert.equal((await change({ id: daily.id, remove: true }, other)).status, 403);
  assert.equal((await change({ id: 'missingtaskid00', done: true })).status, 404);
  assert.equal((await request('/api/collections/user_tasks/records', undefined, me, 'GET')).status, 403);
  assert.equal((await list()).status, 401);
  // Superusers move the reset in odyle_settings and every client follows.
  assert.equal((await request('/__test__/reset-times', { hour: 0, day: 'monday' })).status, 200);
  try {
    assert.deepEqual((await list(me)).data.resets, { dailyResetHour: 0, weeklyResetDay: 'monday' });
  } finally {
    assert.equal((await request('/__test__/reset-times', { hour: 7, day: 'wednesday' })).status, 200);
  }
  const removed = await change({ id: weekly.id, remove: true });
  assert.equal(removed.status, 200, JSON.stringify(removed.data));
  assert.deepEqual(
    removed.data.tasks.map(t => t.id),
    [daily.id],
  );
});
test('superusers watch connected apps and their packets live and edit the server settings', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    reader = await pairedApp((await request('/__test__/account', { name: 'Monitored reader' })).data);
  const monitor = auth => request('/api/odyle/admin/monitor', undefined, auth, 'GET');
  // Only superusers reach the routes and the live topic.
  assert.equal((await monitor()).status, 401);
  assert.equal((await monitor(reader)).status, 403);
  await assert.rejects(() => connect(url, reader.token, 'odyle.admin.packets'));
  const stream = await connect(url, operator.token, 'odyle.admin.packets');
  try {
    const session = (await openSession(reader, { appVersion: '0.6.0.12' })).data;
    const opened = (await stream.next())?.data.packet;
    assert.equal(opened.kind, 'session');
    assert.equal(opened.appVersion, '0.6.0.12');
    const reading = {
      sessionId: session.sessionId,
      sequence: 1,
      characterName: 'Watched',
      server: 'Lumiel',
      region: 'GLOBAL_EU',
      value: 390,
      source: 'packet',
      parserVersion: 'test-fixture-v1',
      confirmed: true,
      token: 'never-listed',
    };
    const saved = await action('report', reading, reader);
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    const live = (await stream.next())?.data.packet;
    assert.equal(live.kind, 'report');
    assert.equal(live.ok, true);
    assert.equal(live.account, 'Monitored reader');
    assert.equal(live.user, reader.record.id);
    assert.equal(live.source, 'app');
    assert.equal(live.characterName, 'Watched');
    assert.equal(live.value, 390);
    assert.equal(live.sequence, 1);
    assert.equal(live.parserVersion, 'test-fixture-v1');
    assert.equal('token' in live, false);
    // Rejected requests are listed with their reason; heartbeats name their character.
    assert.equal((await action('report', reading, reader)).status, 400);
    const rejected = (await stream.next())?.data.packet;
    assert.equal(rejected.ok, false);
    assert.equal(rejected.error, 'Outdated reading.');
    assert.equal(
      (await action('heartbeat', { sessionId: session.sessionId, characterId: saved.data.character.id }, reader))
        .status,
      200,
    );
    assert.equal((await stream.next())?.data.packet.characterName, 'Watched');
    // Dashboard requests are packets too, with their safe fields only: never the pairing code.
    const code = (await action('desktop-code', {}, reader)).data.code;
    const web = (await stream.next())?.data.packet;
    assert.equal(web.kind, 'desktop-code');
    assert.equal(web.ok, true);
    assert.equal(web.account, 'Monitored reader');
    assert.equal(web.source, 'web');
    const data = (await monitor(operator)).data,
      row = data.apps.find(a => a.sessionId === session.sessionId);
    assert.equal(row.account, 'Monitored reader');
    assert.equal(row.readings, 1);
    assert.ok(row.lastContactAt >= row.connectedAt);
    assert.equal(row.appVersion, '0.6.0.12');
    assert.equal(row.device, '');
    assert.equal(data.latestVersion, '0.5.0.2');
    // Rows keep a fixed order by account and connection time, whatever sent the last heartbeat.
    const order = data.apps.map(a => a.account.toLowerCase() + '\u0000' + a.connectedAt);
    assert.deepEqual(order, [...order].sort());
    assert.equal(row.character.characterName, 'Watched');
    assert.equal(row.character.value, 390);
    assert.equal(row.character.valid, true);
    assert.deepEqual(
      data.packets.slice(-5).map(p => [p.kind, p.ok]),
      [
        ['session', true],
        ['report', true],
        ['report', false],
        ['heartbeat', true],
        ['desktop-code', true],
      ],
    );
    assert.equal(JSON.stringify(data).includes('never-listed'), false);
    assert.equal(JSON.stringify(data).includes(code), false);
  } finally {
    await stream.close();
  }
  // Server-wide settings: validated, partial changes keep the rest, and every client follows.
  const settings = (body, auth = operator) =>
    request('/api/odyle/admin/settings', body, auth, body === undefined ? 'GET' : 'POST');
  const initial = {
    odylePerCube: 40,
    dailyResetHour: 7,
    weeklyResetDay: 'wednesday',
    inactiveAccountDays: 0,
    catalog: [],
    announcement: '',
    announcementLevel: 'info',
    announcementFrom: '',
    announcementUntil: '',
    portraitsPaused: false,
    remindersPaused: false,
    pairingPaused: false,
    readerPaused: false,
    armoryPaused: false,
    armoryLanes: 3,
    scoutLanes: 1,
    adapters: { extra: [], disabled: [] },
    taskTemplates: [],
    clock: { tickHours: [1, 4, 7, 10, 13, 16, 19, 22], tick: 15, caps: [560, 840], bonusCap: 2000, paused: false },
    windowsBlocked: [],
    maintenance: { day: '', hour: 0, hours: 0 },
    classRoles: [
      ['Templar', 'tank'],
      ['Gladiator', 'damage'],
      ['Assassin', 'damage'],
      ['Ranger', 'damage'],
      ['Sorcerer', 'damage'],
      ['Spiritmaster', 'damage'],
      ['Brawler', 'damage'],
      ['Cleric', 'healer'],
      ['Chanter', 'support'],
    ].map(([name, role]) => ({ class: name, role })),
    fortune: {
      perCharacter: 1,
      multiplier: 2,
      weights: { past: 0.1, present: 0.2, challenge: 0.15, advice: 0.25, future: 0.3 },
      loot: { common: 50, uncommon: 30, rare: 15, epic: 4, legendary: 1 },
    },
    maps: [],
    historyDays: 30,
    locationDays: 30,
    pvpDays: 90,
    // The armory AI (1.2.0): off until an API key is saved, of which only the end is ever shown.
    aiModel: 'claude-opus-5-6',
    aiQuestions: 20,
    aiPaused: false,
    aiWeb: true,
    aiKeyHint: '',
  };
  assert.deepEqual((await settings()).data.settings, initial);
  assert.deepEqual(
    (await settings()).data.thglMaps.find(m => m.name.startsWith('Herb Cave')),
    { name: "Herb Cave / Valka's Nest (+3)", places: ['Herb Cave', "Valka's Nest"] },
    'TH.GL maps with the places they list',
  );
  assert.equal((await settings({ odylePerCube: 50 }, reader)).status, 403);
  assert.equal((await settings(undefined, reader)).status, 403);
  for (const bad of [
    { odylePerCube: 0 },
    { odylePerCube: 1001 },
    { odylePerCube: '50' },
    { dailyResetHour: 24 },
    { dailyResetHour: 1.5 },
    { weeklyResetDay: 'someday' },
    { inactiveAccountDays: 10 },
    { inactiveAccountDays: -1 },
    { historyDays: 0 },
    { historyDays: 3651 },
    { locationDays: 7.5 },
    { pvpDays: 0 },
    { pvpDays: '90' },
    { catalog: 'Fire Temple' },
    { catalog: [''] },
    { catalog: ['x'.repeat(61)] },
    { catalog: [{ cost: 20 }] },
    { catalog: [{ name: 'Krao Cave', cost: 1001 }] },
    { catalog: [{ name: 'Krao Cave', partySize: 6 }] },
    { catalog: [{ name: 'Krao Cave', category: 'c'.repeat(31) }] },
    { catalog: [{ name: 'Krao Cave', unconfirmed: 'yes' }] },
    { catalog: [{ name: 'Krao Cave', modes: [{ name: 'Normal', combatPower: 'much' }] }] },
    { catalog: [{ name: 'Krao Cave', modes: [{ combatPower: 1 }, { combatPower: 2 }] }] },
    // The names alone, as admin pages from before catalog entries sent them, are refused (1.0.0).
    { dungeons: ['Fire Temple'] },
    { classRoles: 'Templar' },
    { classRoles: [{ class: 'Templar', role: 'dps' }] },
    {
      classRoles: [
        { class: 'Cleric', role: 'healer' },
        { class: ' cleric ', role: 'tank' },
      ],
    },
    { fortune: { perCharacter: 11, multiplier: 2, weights: initial.fortune.weights, loot: initial.fortune.loot } },
    { fortune: { ...initial.fortune, multiplier: 3 } },
    { fortune: { ...initial.fortune, weights: { ...initial.fortune.weights, future: 0.4 } } },
    { fortune: { ...initial.fortune, loot: { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 } } },
    { fortune: { perCharacter: 1 } },
    { maps: 'Altgard' },
    { maps: [{ id: 0, name: 'x' }] },
    {
      maps: [
        { id: 1110, name: 'a' },
        { id: 1110, name: 'b' },
      ],
    },
  ])
    assert.equal((await settings(bad)).status, 400, JSON.stringify(bad));
  try {
    const changed = await settings({ odylePerCube: 50, dailyResetHour: 0, weeklyResetDay: 'monday' });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    assert.equal((await request('/api/odyle/rooms', undefined, reader, 'GET')).data.odylePerCube, 50);
    assert.deepEqual((await request('/api/odyle/tasks', undefined, reader, 'GET')).data.resets, {
      dailyResetHour: 0,
      weeklyResetDay: 'monday',
    });
    assert.deepEqual((await settings({ odylePerCube: 45 })).data.settings, {
      ...initial,
      odylePerCube: 45,
      dailyResetHour: 0,
      weeklyResetDay: 'monday',
    });
    // The dungeon catalog keeps the first entry and spelling of each name; a name alone costs Odyle per cube.
    assert.deepEqual(
      (
        await settings({
          catalog: [
            ' Fire   Temple ',
            { name: 'fire temple', cost: 60 },
            { name: 'Udas  Temple', cost: 80, partySize: 10, category: ' Sanctuary ', unconfirmed: true },
          ],
        })
      ).data.settings.catalog,
      [
        { name: 'Fire Temple', cost: 0, partySize: 0, category: '', unconfirmed: false },
        { name: 'Udas Temple', cost: 80, partySize: 10, category: 'Sanctuary', unconfirmed: true },
      ],
    );
    // The names alone (`dungeons`, from admin pages before catalog entries) are refused and change nothing.
    const older = await settings({ odylePerCube: 50, dungeons: ['Fire Temple', 'Udas Temple', 'Krao Cave'] });
    assert.deepEqual([older.status, older.data.message], [400, 'Send the dungeon catalog as catalog.']);
    const kept = (await settings()).data.settings;
    assert.deepEqual(
      [kept.odylePerCube, kept.dungeons, kept.catalog.map(d => [d.name, d.cost, d.partySize])],
      [
        45,
        undefined,
        [
          ['Fire Temple', 0, 0],
          ['Udas Temple', 80, 10],
        ],
      ],
    );
  } finally {
    assert.equal(
      (await settings({ odylePerCube: 40, dailyResetHour: 7, weeklyResetDay: 'wednesday', catalog: [] })).status,
      200,
    );
  }
  // The dashboard extension: a stable entry that imports the page under its content hash.
  assert.match(await (await fetch(url + '/_/extensions.js')).text(), /extensions\/odyle\/odyle\.js\?v=/);
  const { version } = (await request('/api/odyle/admin/ui', undefined, null, 'GET')).data;
  assert.match(version, /^[0-9a-f]{16}$/);
  const page = await fetch(url + '/_/extensions/odyle/odyle.js?v=' + version);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /export const monitorPage = /);
  // The pages' own files come under the same version.
  for (const name of ['packets', 'status', 'jobs', 'game', 'armory', 'knowledge', 'server'])
    assert.equal((await fetch(url + '/_/extensions/odyle/' + name + '.js?v=' + version)).status, 200, name);
});
test('superusers follow background jobs, run them by hand and pause parts of Odyle on the Odyle pages', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    member = await pairedApp((await request('/__test__/account', { name: 'Controlled member' })).data);
  const jobs = auth => request('/api/odyle/admin/jobs', undefined, auth, 'GET'),
    run = (name, auth = operator) => runJob(name, auth);
  const settings = body => request('/api/odyle/admin/settings', body, operator, body === undefined ? 'GET' : 'POST');
  assert.equal((await jobs(null)).status, 401);
  assert.equal((await jobs(member)).status, 403);
  assert.equal((await run('odyle-expiry', member)).status, 403);
  const listed = (await jobs(operator)).data;
  assert.deepEqual(
    listed.jobs.map(j => [j.name, j.manual, j.state]),
    [
      ['odyle-expiry', true, 'active'],
      ['odyle-portraits', true, 'active'],
      ['odyle-reminders', true, 'active'],
      ['odyle-retention', false, 'off'],
      ['odyle-old-characters', true, 'active'],
      ['odyle-stats', true, 'active'],
      ['odyle-health', true, 'active'],
      ['odyle-release', true, 'active'],
      ['odyle-cap-alerts', true, 'active'],
      ['odyle-player-alerts', true, 'active'],
      ['odyle-membership', true, 'active'],
      ['odyle-push', true, 'active'],
      ['odyle-party-ready', true, 'active'],
      ['odyle-armory', true, 'active'],
      ['odyle-armory-scout', true, 'active'],
      ['odyle-announcement', true, 'active'],
    ],
  );
  assert.ok(Date.parse(listed.startedAt) <= Date.now());
  // A run by hand is recorded with its result; the account clean-up only runs on its schedule.
  const ran = await run('odyle-expiry');
  assert.equal(ran.status, 200, JSON.stringify(ran.data));
  const expiry = ran.data.jobs.find(j => j.name === 'odyle-expiry');
  assert.equal(expiry.manual, true);
  assert.equal(expiry.byHand, true);
  assert.equal(expiry.failed, 0);
  assert.equal(typeof ran.data.result.done, 'number');
  assert.ok(expiry.runs >= 1);
  assert.ok(past(expiry.lastRunAt));
  assert.equal((await run('odyle-retention')).status, 400);
  assert.equal((await run('odyle-nothing')).status, 404);
  const base = (await settings()).data.settings,
    noticeRoom = (await action('create', { name: 'Notice room' }, member)).data.room.id;
  const snapshotNotice = async () =>
    (await request('/api/odyle/snapshot/' + noticeRoom, undefined, member, 'GET')).data.announcement;
  try {
    for (const bad of [
      { portraitsPaused: 'yes' },
      { pairingPaused: 1 },
      { readerPaused: 'on' },
      { announcement: 5 },
      { announcement: 'x'.repeat(301) },
      { announcementLevel: 'loud' },
      { adapters: ['test-fixture-v1'] },
      { adapters: { extra: ['bad name'], disabled: [] } },
      { adapters: { extra: [], disabled: ['test-fixture-v1'] } },
      { adapters: { extra: Array.from({ length: 21 }, (_, i) => 'extra-' + i), disabled: [] } },
    ])
      assert.equal((await settings(bad)).status, 400, JSON.stringify(bad));
    // Switches pause jobs and new pairings; the announcement is one line of text.
    const saved = await settings({
      portraitsPaused: true,
      armoryPaused: true,
      remindersPaused: true,
      pairingPaused: true,
      announcement: '  Maintenance\n at 10:00   UTC  ',
      announcementLevel: 'warning',
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.deepEqual(saved.data.settings, {
      ...base,
      portraitsPaused: true,
      armoryPaused: true,
      remindersPaused: true,
      pairingPaused: true,
      announcement: 'Maintenance at 10:00 UTC',
      announcementLevel: 'warning',
    });
    // The paused armory looks nothing up, signed in or not.
    const armory = await request(
      '/api/odyle/armory/eu/2304/QXJtb3JlcklkMDAwMDAwMDAwMDAwMDAwMDAwMDA=',
      undefined,
      null,
      'GET',
    );
    assert.deepEqual([armory.status, armory.data.state, armory.data.profile], [200, 'paused', null]);
    assert.equal(
      (await request('/api/odyle/armory/search?name=Armorer&server=Lumiel&region=GLOBAL_EU', undefined, null, 'GET'))
        .status,
      503,
    );
    for (const name of ['odyle-portraits', 'odyle-reminders', 'odyle-armory-scout']) {
      const paused = await run(name);
      assert.equal(paused.status, 200, JSON.stringify(paused.data));
      assert.equal(paused.data.result.skipped, 'paused');
      assert.equal(paused.data.jobs.find(j => j.name === name).state, 'paused');
    }
    const notice = { text: 'Maintenance at 10:00 UTC', level: 'warning' };
    assert.deepEqual((await request('/api/odyle/rooms', undefined, member, 'GET')).data.announcement, notice);
    assert.deepEqual((await request('/api/odyle/announcement', undefined, null, 'GET')).data.announcement, notice);
    // Room snapshots carry it too, so an open room needs no separate request.
    assert.deepEqual(await snapshotNotice(), notice);
    // Scheduled for later, nobody sees it yet; its start and end are times in the right order, kept to the minute.
    for (const bad of [
      { announcementFrom: 'soon' },
      { announcementUntil: 5 },
      { announcementFrom: '2026-11-05T12:00:00Z', announcementUntil: '2026-11-05T11:00:00Z' },
    ])
      assert.equal((await settings(bad)).status, 400, JSON.stringify(bad));
    const later = new Date(Date.now() + 3600000).toISOString();
    assert.equal(
      (await settings({ announcementFrom: later })).data.settings.announcementFrom,
      later.slice(0, 17) + '00.000Z',
    );
    assert.equal((await request('/api/odyle/announcement', undefined, null, 'GET')).data.announcement, null);
    assert.equal(await snapshotNotice(), null);
    assert.equal((await settings({ announcementFrom: '' })).status, 200);
    assert.deepEqual(await snapshotNotice(), notice);
    // The saves and the job run by hand are in the audit log with the superuser who made them; members cannot read it.
    assert.equal((await request('/api/odyle/admin/audit', undefined, member, 'GET')).status, 403);
    const audited = (await request('/api/odyle/admin/audit', undefined, operator, 'GET')).data.entries;
    assert.ok(
      audited.some(
        e =>
          e.kind === 'settings' &&
          e.summary.startsWith(
            'Announcement none → “Maintenance at 10:00 UTC” · Announcement style “info” → “warning” · Pause portrait refresh: on',
          ),
      ),
      JSON.stringify(audited.map(e => e.summary)),
    );
    assert.ok(audited.some(e => e.kind === 'job' && e.summary.startsWith('Ran odyle-expiry by hand')));
    assert.ok(audited.every(e => e.actorEmail === 'operator@test.invalid' && e.actor));
    const link = await action('desktop-code', {}, member);
    assert.equal(link.status, 400);
    assert.equal(link.data.message, 'Pairing new PCs is paused for now. Try again later.');
    const pairing = await action('pair', { code: 'ABCDEFGH23456789', name: 'Paused PC' });
    assert.equal(pairing.status, 400);
    assert.equal(pairing.data.message, 'Pairing new PCs is paused for now. Try again later.');
    const refused = (await request('/api/odyle/admin/monitor', undefined, operator, 'GET')).data.packets.find(
      p => p.kind === 'pair' && p.name === 'Paused PC',
    );
    assert.equal(refused.ok, false);
    assert.equal(refused.error, 'Pairing new PCs is paused for now. Try again later.');
    assert.equal(JSON.stringify(refused).includes('ABCDEFGH23456789'), false);
    // Paused packet readers: apps hear of it from rooms, sessions and heartbeats, readings are refused, and they resume once it is off.
    assert.equal((await settings({ readerPaused: true })).data.settings.readerPaused, true);
    const reader = (await openSession(member)).data;
    assert.equal(reader.readerPaused, true);
    assert.equal((await request('/api/odyle/rooms', undefined, member, 'GET')).data.readerPaused, true);
    const beat = await action('heartbeat', { sessionId: reader.sessionId }, member);
    assert.equal(beat.status, 200);
    assert.equal(beat.data.readerPaused, true);
    const held = {
      sessionId: reader.sessionId,
      sequence: 1,
      characterName: 'Held back',
      server: 'Lumiel',
      region: 'GLOBAL_EU',
      value: 25,
      source: 'packet',
      parserVersion: 'test-fixture-v1',
      confirmed: true,
    };
    const paused = await action('report', held, member);
    assert.equal(paused.status, 503);
    assert.equal(paused.data.message, 'Packet readers are paused by the server operators.');
    assert.equal((await settings({ readerPaused: false })).status, 200);
    assert.equal((await action('heartbeat', { sessionId: reader.sessionId }, member)).data.readerPaused, false);
    assert.equal((await action('report', held, member)).status, 200);
    // Packet adapters: a new decoder shows up rejected, can be accepted before a deploy and a built-in one stopped.
    const session = (await openSession(member)).data;
    const reading = (sequence, parserVersion) =>
      action(
        'report',
        {
          sessionId: session.sessionId,
          sequence,
          characterName: 'Adapted',
          server: 'Lumiel',
          region: 'GLOBAL_EU',
          value: 100 + sequence,
          source: 'packet',
          parserVersion,
          confirmed: true,
        },
        member,
      );
    assert.equal((await reading(1, 'next-decoder-v2')).status, 400);
    const seen = (await settings()).data;
    assert.deepEqual(seen.builtInAdapters, ['test-fixture-v1']);
    assert.deepEqual(seen.acceptedAdapters, ['test-fixture-v1']);
    assert.ok(seen.seenAdapters.some(a => a.name === 'next-decoder-v2' && a.rejected >= 1 && a.accepted === 0));
    assert.deepEqual(
      (
        await settings({
          adapters: {
            extra: [' next-decoder-v2 ', 'test-fixture-v1', 'next-decoder-v2'],
            disabled: ['test-fixture-v1', 'unknown-v9'],
          },
        })
      ).data.settings.adapters,
      { extra: ['next-decoder-v2'], disabled: ['test-fixture-v1'] },
    );
    assert.equal((await reading(2, 'next-decoder-v2')).status, 200);
    assert.equal((await reading(3, 'test-fixture-v1')).status, 400);
    assert.deepEqual((await settings()).data.acceptedAdapters, ['next-decoder-v2']);
  } finally {
    assert.equal(
      (
        await settings({
          portraitsPaused: false,
          armoryPaused: false,
          remindersPaused: false,
          pairingPaused: false,
          readerPaused: false,
          announcement: '',
          announcementLevel: 'info',
          adapters: { extra: [], disabled: [] },
        })
      ).status,
      200,
    );
  }
  assert.equal((await request('/api/odyle/rooms', undefined, member, 'GET')).data.readerPaused, false);
  assert.equal((await request('/api/odyle/announcement', undefined, null, 'GET')).data.announcement, null);
  assert.equal((await request('/api/odyle/rooms', undefined, member, 'GET')).data.announcement, null);
  assert.equal(await snapshotNotice(), null);
  assert.deepEqual(
    (await jobs(operator)).data.jobs.map(j => j.state),
    [
      'active',
      'active',
      'active',
      'off',
      'active',
      'active',
      'active',
      'active',
      'active',
      'active',
      'active',
      'active',
      'active',
      'active',
      'active',
      'active',
    ],
  );
  // A body id never replaces a packet's own number.
  const added = (await action('task', { title: 'Watched task', cadence: 'daily' }, member)).data.tasks.find(
    x => x.title === 'Watched task',
  );
  assert.equal((await action('task', { id: added.id, done: true }, member)).status, 200);
  const ticked = (await request('/api/odyle/admin/monitor', undefined, operator, 'GET')).data.packets
    .filter(p => p.kind === 'task')
    .pop();
  assert.equal(ticked.taskId, added.id);
  assert.equal(ticked.done, true);
  assert.equal(typeof ticked.id, 'number');
  // The Odyle extension registers the new pages.
  const { version } = (await request('/api/odyle/admin/ui', undefined, null, 'GET')).data;
  assert.match(
    await (await fetch(url + '/_/extensions/odyle/odyle.js?v=' + version)).text(),
    /export const jobsPage = [\s\S]*export const controlsPage = /,
  );
  assert.match(await (await fetch(url + '/_/extensions.js')).text(), /#\/odyle\/jobs[\s\S]*#\/odyle\/controls/);
});
test('superusers read the server status: stored data, connected app versions, the release lookup and the last hour of traffic', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    member = await pairedApp((await request('/__test__/account', { name: 'Counted member' })).data);
  const status = auth => request('/api/odyle/admin/status', undefined, auth, 'GET');
  assert.equal((await status()).status, 401);
  assert.equal((await status(member)).status, 403);
  const route = (data, kind) => data.traffic.routes.find(r => r.kind === kind) || { count: 0, rejected: 0 };
  const reason = (data, kind, message) =>
    data.traffic.errors.find(r => r.kind === kind && r.message === message) || { count: 0 };
  const before = (await status(operator)).data;
  const session = (await openSession(member, { appVersion: '0.6.0.13' })).data;
  const reading = {
    sessionId: session.sessionId,
    sequence: 1,
    characterName: 'Counted',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    value: 120,
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  assert.equal((await action('report', reading, member)).status, 200);
  assert.equal((await action('report', reading, member)).status, 400);
  assert.equal((await request('/api/odyle/rooms', undefined, member, 'GET')).status, 200);
  assert.equal((await request('/api/odyle/snapshot/missingroom0000', undefined, member, 'GET')).status, 403);
  const data = (await status(operator)).data;
  assert.ok(Date.parse(data.startedAt) <= Date.parse(data.serverNow));
  assert.ok(data.database.dataBytes > 0);
  assert.equal(typeof data.database.logsBytes, 'number');
  // Packets count with their source, reads as reads; rejections keep their reason.
  assert.equal(data.traffic.minutes.length, 60);
  assert.ok(Date.parse(data.traffic.minutes[59].at) <= Date.parse(data.serverNow));
  assert.deepEqual(Object.keys(data.traffic.minutes[59]).sort(), ['app', 'at', 'read', 'rejected', 'web']);
  assert.deepEqual(
    [
      route(data, 'report').source,
      route(data, 'session').source,
      route(data, 'GET rooms').source,
      route(data, 'GET snapshot').source,
    ],
    ['app', 'app', 'read', 'read'],
  );
  assert.equal(route(data, 'report').count, route(before, 'report').count + 2);
  assert.equal(route(data, 'report').rejected, route(before, 'report').rejected + 1);
  assert.equal(route(data, 'GET rooms').count, route(before, 'GET rooms').count + 1);
  assert.equal(route(data, 'GET snapshot').rejected, route(before, 'GET snapshot').rejected + 1);
  assert.equal(
    reason(data, 'report', 'Outdated reading.').count,
    reason(before, 'report', 'Outdated reading.').count + 1,
  );
  assert.equal(
    reason(data, 'GET snapshot', 'You are not a member of this room.').count,
    reason(before, 'GET snapshot', 'You are not a member of this room.').count + 1,
  );
  assert.ok(data.traffic.total.count >= before.traffic.total.count + 5);
  assert.ok(data.traffic.total.p95Ms >= data.traffic.total.medianMs);
  for (const key of ['averageMs', 'medianMs', 'p95Ms', 'maxMs'])
    assert.equal(typeof route(data, 'report')[key], 'number');
  // The superuser routes themselves are never counted.
  assert.equal(
    data.traffic.routes.some(r => r.kind.includes('admin') || r.kind === 'GET status'),
    false,
  );
  // What the database holds, and the connected apps by version.
  assert.ok(
    data.counts.accounts.total >= 2 &&
      data.counts.accounts.active24h >= 1 &&
      data.counts.accounts.active7d >= data.counts.accounts.active24h,
  );
  assert.ok(data.counts.characters.live >= 1 && data.counts.characters.total >= data.counts.characters.live);
  assert.ok(
    data.counts.readerSessions.connected >= 1 &&
      data.counts.readerSessions.open >= data.counts.readerSessions.connected,
  );
  for (const [name, keys] of Object.entries({
    rooms: ['total', 'discordReminders'],
    pairedPcs: ['total'],
    plannedRuns: ['total', 'upcoming'],
    historyPoints: ['total'],
    tasks: ['total'],
  }))
    for (const key of keys) assert.equal(typeof data.counts[name][key], 'number', name + '.' + key);
  assert.equal(data.versions.find(v => v.version === '0.6.0.13')?.apps, 1);
  // Activation and feature use: totals only, now and per stored day; the stored days are for superusers alone.
  const steps = [
    'accounts',
    'activeAccounts',
    'pairedAccounts',
    'readingAccounts',
    'sharingAccounts',
    'roomsReading',
    'readings',
    'roomsWithRuns',
    'wishlistEntries',
    'taskAccounts',
    'discordRooms',
  ];
  for (const key of steps) assert.equal(typeof data.activation.now[key], 'number', key);
  const reached = data.activation.now;
  assert.ok(
    reached.accounts >= reached.pairedAccounts &&
      reached.pairedAccounts >= reached.readingAccounts &&
      reached.readingAccounts >= 1,
  );
  assert.equal(reached.appVersions.find(v => v.version === '0.6.0.13')?.apps, 1);
  const stored = await runJob('odyle-stats', operator);
  assert.equal(stored.status, 200, JSON.stringify(stored.data));
  assert.equal(stored.data.result.done, 1);
  const recorded = (await status(operator)).data.activation;
  assert.equal(recorded.days[0].day, new Date().toISOString().slice(0, 10));
  for (const key of steps) assert.equal(recorded.days[0][key], recorded.now[key], key);
  assert.equal((await request('/api/collections/odyle_stats/records', undefined, member, 'GET')).status, 403);
  // Backups run nightly and stay on the data volume until S3 storage is set; a new one shows at once.
  assert.deepEqual(
    [data.backups.schedule, data.backups.keep, data.backups.offHost, data.backups.setup, data.backups.error],
    ['0 3 * * *', 7, false, '', ''],
  );
  const made = await fetch(url + '/api/backups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: operator.token },
    body: JSON.stringify({ name: 'drill.zip' }),
  });
  assert.equal(made.status, 204);
  const backups = (await status(operator)).data.backups;
  assert.equal(backups.latest.name, 'drill.zip');
  assert.ok(backups.latest.size > 0 && backups.count >= 1);
  assert.ok(Math.abs(Date.parse(backups.latest.at) - Date.now()) < 60000);
  // No proxy header is trusted, and the tests' loopback requests count as private ones.
  assert.deepEqual(data.proxy, { headers: [], leftmost: false, setup: '' });
  assert.ok(data.traffic.private >= 5 && data.traffic.private <= data.traffic.total.count);
  // The release lookup: GitHub's last answer and when it was asked.
  assert.equal(data.release.version, '0.5.0.2');
  assert.equal(data.release.publishedAt, '2026-10-13T22:34:09Z');
  assert.equal(data.release.error, '');
  assert.equal(data.release.repository, 'oldbear24/odyle-windows');
  assert.ok(Date.parse(data.release.fetchedAt) <= Date.parse(data.release.checkedAt));
  // Nothing an account keeps secret reaches the page.
  assert.equal(JSON.stringify(data).includes(member.token), false);
  assert.equal(JSON.stringify(data).includes('Counted member'), false);
  // The build and the Go runtime; Go's profiles for superusers only.
  assert.equal(typeof data.build.version, 'string');
  assert.match(data.build.go, /^go1\./);
  assert.match(data.build.pocketbase, /^v0\./);
  for (const key of ['goroutines', 'heapBytes', 'systemBytes', 'gcCycles', 'cpus', 'maxProcs', 'realtimeClients'])
    assert.equal(typeof data.runtime[key], 'number', key);
  assert.ok(data.runtime.goroutines > 0);
  const profile = (name, auth) =>
    fetch(url + '/api/odyle/admin/pprof/' + name, { headers: auth ? { Authorization: auth.token } : {} });
  const heap = await profile('heap', operator);
  assert.equal(heap.status, 200);
  assert.deepEqual([...new Uint8Array(await heap.arrayBuffer()).slice(0, 2)], [0x1f, 0x8b]);
  assert.equal((await profile('heap')).status, 401);
  assert.equal((await profile('heap', member)).status, 403);
  assert.equal((await profile('nothing', operator)).status, 404);
});
test('accounts see their history, delete characters, export their data, sign out everywhere and delete themselves', async () => {
  const [holder, heir, watcher, loner, stranger] = await Promise.all(
    ['Life holder', 'Life heir', 'Life watcher', 'Life loner', 'Life stranger'].map(
      async name => (await request('/__test__/account', { name })).data,
    ),
  );
  const made = (await action('create', { name: 'Inherited room' }, holder)).data,
    roomId = made.room.id;
  for (const [auth, role] of [
    [heir, 'reporter'],
    [watcher, 'viewer'],
  ])
    assert.equal((await request('/__test__/member', { room: roomId, user: auth.record.id, role })).status, 200);
  const lonely = (await action('create', { name: 'Lonely room' }, loner)).data.room.id;
  assert.equal(
    (await request('/__test__/member', { room: lonely, user: watcher.record.id, role: 'viewer' })).status,
    200,
  );
  // Every change of a value is kept in the character's history; unchanged values are not.
  const holderApp = await pairedApp(holder, 'Reading PC'),
    session = (await openSession(holderApp)).data;
  const reading = {
    sessionId: session.sessionId,
    characterName: 'Historian',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  const kept = (await action('report', { ...reading, sequence: 1, value: 100 }, holderApp)).data.character;
  for (const [sequence, value] of [
    [2, 100],
    [3, 140],
  ])
    assert.equal(
      (await action('report', { ...reading, sequence, value, characterId: kept.id }, holderApp)).status,
      200,
    );
  const spare = (
    await action('character', { characterName: 'Spare', server: 'Lumiel', region: 'GLOBAL_EU' }, holderApp)
  ).data.character;
  assert.equal((await action('sharing', { roomId, characterId: kept.id, enabled: true }, holder)).status, 200);
  const history = (id, auth) => request('/api/odyle/history/' + id, undefined, auth, 'GET');
  const own = await history(kept.id, holder);
  assert.equal(own.status, 200, JSON.stringify(own.data));
  assert.deepEqual(
    own.data.readings.map(r => r.value),
    [100, 140],
  );
  assert.equal(own.data.character.characterName, 'Historian');
  // Each change names the adapter that decoded it; a quiet character's changes are all listed one by one.
  assert.deepEqual(
    own.data.readings.map(r => r.adapter),
    ['test-fixture-v1', 'test-fixture-v1'],
  );
  assert.equal(own.data.hourlyBefore, null);
  // Rooms the character is shared in see it too, viewers included; nobody else does.
  assert.deepEqual(
    (await history(kept.id, watcher)).data.readings.map(r => r.value),
    [100, 140],
  );
  assert.equal((await history(kept.id, stranger)).status, 403);
  assert.equal((await history(spare.id, heir)).status, 403);
  assert.equal((await history('missingcharacter', holder)).status, 404);
  // The answer says the period and how long the history is kept; its changes come a page at a time.
  assert.deepEqual([own.data.days, own.data.keepDays, own.data.thinnedTo], [30, 30, 'hour']);
  const changes = await request(`/api/odyle/history/${kept.id}/changes?perPage=1&page=1`, undefined, watcher, 'GET');
  assert.deepEqual(
    [changes.status, changes.data.total, changes.data.pages, changes.data.changes.map(c => [c.value, c.change])],
    [200, 2, 2, [[140, 40]]],
  );
  assert.equal((await request(`/api/odyle/history/${kept.id}/changes`, undefined, stranger, 'GET')).status, 403);
  assert.equal((await request('/api/collections/character_readings/records', undefined, holder, 'GET')).status, 403);
  // The display name is changed on the dashboard and every room sees it.
  for (const bad of ['', ' ', 'x'.repeat(41), 7])
    assert.equal((await action('profile', { displayName: bad }, holder)).status, 400);
  const renamed = await action('profile', { displayName: '  Life   keeper ' }, holder);
  assert.equal(renamed.status, 200, JSON.stringify(renamed.data));
  assert.equal(
    (await snapshot2(roomId, heir)).members.find(m => m.user === holder.record.id).displayName,
    'Life keeper',
  );
  // The account page lists the Windows apps that read for it; the export holds everything.
  const page = (await request('/api/odyle/account', undefined, holder, 'GET')).data;
  assert.equal(page.account.displayName, 'Life keeper');
  assert.deepEqual(
    page.apps.map(a => [a.sessionId, a.character]),
    [[session.sessionId, 'Historian']],
  );
  assert.equal(page.limits.characters, 30);
  assert.equal(page.characters, 2);
  assert.equal((await request('/api/odyle/account', undefined, null, 'GET')).status, 401);
  const exported = (await request('/api/odyle/export', undefined, holder, 'GET')).data;
  assert.equal(exported.account.id, holder.record.id);
  assert.ok(exported.account.lastActiveAt);
  assert.deepEqual(
    exported.characters.map(c => [c.characterName, c.history.map(h => [h.value, h.adapter])]),
    [
      [
        'Historian',
        [
          [100, 'test-fixture-v1'],
          [140, 'test-fixture-v1'],
        ],
      ],
      ['Spare', []],
    ],
  );
  assert.deepEqual(
    exported.rooms.map(r => [r.name, r.role, r.sharedCharacters]),
    [['Inherited room', 'owner', [kept.id]]],
  );
  assert.deepEqual(
    exported.readerSessions.map(s => s.id),
    [session.sessionId],
  );
  assert.equal(JSON.stringify(exported).includes(holder.token), false);
  // Deleting a character takes it out of every room, with its history.
  assert.equal((await action('delete-character', { characterId: kept.id }, heir)).status, 403);
  assert.equal((await action('delete-character', { characterId: spare.id }, holder)).status, 200);
  assert.equal((await action('delete-character', { characterId: spare.id }, holder)).status, 404);
  assert.equal((await action('delete-character', { characterId: kept.id }, holder)).status, 200);
  assert.deepEqual(
    (await request('/api/odyle/rooms', undefined, holder, 'GET')).data.rooms.find(r => r.id === roomId)
      .sharedCharacters,
    [],
  );
  assert.deepEqual((await request('/api/odyle/export', undefined, holder, 'GET')).data.characters, []);
  assert.equal(
    (await action('report', { ...reading, sequence: 4, value: 150, characterId: kept.id }, holderApp)).status,
    404,
  );
  // Signing out everywhere ends every token and reader session but keeps this browser signed in.
  const paired = (
    await action('pair', { code: (await action('desktop-code', {}, holder)).data.code, name: '  Gaming   PC  ' })
  ).data;
  assert.deepEqual(
    (await request('/api/odyle/export', undefined, holder, 'GET')).data.pairedWindowsApps
      .map(a => [Object.keys(a).sort(), a.name])
      .sort((a, b) => a[1].localeCompare(b[1])),
    [
      [['lastSignInAt', 'name', 'pairedAt'], 'Gaming PC'],
      [['lastSignInAt', 'name', 'pairedAt'], 'Reading PC'],
    ],
  );
  const fresh = await action('sign-out-everywhere', {}, holder);
  assert.equal(fresh.status, 200, JSON.stringify(fresh.data));
  for (const old of [holder, paired, holderApp])
    assert.equal((await request('/api/odyle/rooms', undefined, old, 'GET')).status, 401);
  assert.equal((await action('desktop-sign-in', { deviceKey: paired.deviceKey })).status, 401);
  const current = { token: fresh.data.token, record: fresh.data.record };
  assert.equal((await request('/api/odyle/rooms', undefined, current, 'GET')).status, 200);
  assert.equal((await action('heartbeat', { sessionId: session.sessionId }, current)).status, 403);
  // Deleting the account passes its room to the longest-standing player and closes rooms nobody else can lead.
  assert.equal((await action('delete-account', {}, current)).status, 400);
  assert.equal((await action('delete-account', { confirm: true }, current)).status, 200);
  assert.equal((await request('/api/odyle/rooms', undefined, current, 'GET')).status, 401);
  const inherited = await snapshot2(roomId, heir);
  assert.equal(inherited.room.owner, heir.record.id);
  // Members come in id order, which is random.
  assert.deepEqual(Object.fromEntries(inherited.members.map(m => [m.user, m.role])), {
    [heir.record.id]: 'owner',
    [watcher.record.id]: 'viewer',
  });
  assert.equal((await action('delete-account', { confirm: true }, loner)).status, 200);
  assert.equal((await request('/api/odyle/snapshot/' + lonely, undefined, watcher, 'GET')).status, 403);
  // Superusers can delete room owners in the PocketBase dashboard too; the room passes on the same way.
  const operator = (await request('/__test__/superuser', {})).data;
  const deleted = await fetch(url + '/api/collections/users/records/' + heir.record.id, {
    method: 'DELETE',
    headers: { Authorization: operator.token },
  });
  assert.equal(deleted.status, 204, await deleted.text());
  assert.equal((await request('/api/odyle/snapshot/' + roomId, undefined, watcher, 'GET')).status, 403);
});
test('room owners rename rooms, change roles and hand rooms over; runs are planned together', async () => {
  const [lead, mate, guest, other] = await Promise.all(
    ['Manage lead', 'Manage mate', 'Manage guest', 'Manage other'].map(
      async name => (await request('/__test__/account', { name })).data,
    ),
  );
  const roomId = (await action('create', { name: 'Managed room' }, lead)).data.room.id,
    elsewhere = (await action('create', { name: 'Other room' }, other)).data.room.id;
  for (const [auth, role] of [
    [mate, 'reporter'],
    [guest, 'viewer'],
  ])
    assert.equal((await request('/__test__/member', { room: roomId, user: auth.record.id, role })).status, 200);
  const memberOf = async (auth, room = roomId) =>
    (await snapshot2(room, lead)).members.find(m => m.user === auth.record.id);
  await settle();
  const stream = await connect(url, mate.token, 'odyle.room.' + roomId);
  try {
    assert.equal((await action('rename', { roomId, name: ' Renamed room ' }, mate)).status, 403);
    for (const name of ['', 'x'.repeat(61)]) assert.equal((await action('rename', { roomId, name }, lead)).status, 400);
    const renamed = await action('rename', { roomId, name: ' Renamed room ' }, lead);
    assert.equal(renamed.status, 200, JSON.stringify(renamed.data));
    assert.equal(renamed.data.room.name, 'Renamed room');
    assert.equal((await stream.next())?.data.refresh, true);
  } finally {
    await stream.close();
  }
  // A player made viewer stops sharing; the owner cannot change themselves or members of other rooms.
  const mateApp = await pairedApp(mate);
  const own = (
    await action('character', { characterName: 'Mate main', server: 'Lumiel', region: 'GLOBAL_EU' }, mateApp)
  ).data.character;
  const shared = await action('sharing', { roomId, characterId: own.id, enabled: true }, mate);
  assert.equal(shared.status, 200);
  assert.deepEqual(shared.data.sharedCharacters, [own.id]);
  const mateId = (await memberOf(mate)).id;
  assert.equal((await action('role', { roomId, memberId: mateId, role: 'viewer' }, mate)).status, 403);
  for (const bad of [{ role: 'owner' }, { role: 'admin' }])
    assert.equal((await action('role', { roomId, memberId: mateId, ...bad }, lead)).status, 400);
  assert.equal(
    (await action('role', { roomId, memberId: (await memberOf(lead)).id, role: 'viewer' }, lead)).status,
    403,
  );
  assert.equal(
    (
      await action(
        'role',
        { roomId, memberId: (await snapshot2(elsewhere, other)).members[0].id, role: 'viewer' },
        lead,
      )
    ).status,
    403,
  );
  const demoted = await action('role', { roomId, memberId: mateId, role: 'viewer' }, lead);
  assert.equal(demoted.status, 200);
  // The answer is the membership as snapshots list it; dashboards apply it without fetching the room.
  assert.deepEqual(
    [demoted.data.membership.id, demoted.data.membership.role, demoted.data.membership.sharedCharacters],
    [mateId, 'viewer', []],
  );
  assert.deepEqual(await memberOf(mate).then(m => [m.role, m.sharedCharacters]), ['viewer', []]);
  assert.equal((await action('sharing', { roomId, characterId: own.id, enabled: true }, mate)).status, 403);
  assert.equal((await action('role', { roomId, memberId: mateId, role: 'reporter' }, lead)).status, 200);
  // Runs: players plan and join, viewers only read, the planner or owner cancels.
  const soon = new Date(Date.now() + 3600000).toISOString(),
    plan = (auth, body) => action('plan', { roomId, ...body }, auth);
  for (const startsAt of [
    'tomorrow',
    new Date(Date.now() - 2 * 3600000).toISOString(),
    new Date(Date.now() + 61 * 86400000).toISOString(),
  ])
    assert.equal((await plan(mate, { dungeon: 'Fire Temple', startsAt })).status, 400);
  assert.equal((await plan(mate, { dungeon: 'Fire Temple', startsAt: soon, note: 'x'.repeat(121) })).status, 400);
  assert.equal((await plan(guest, { dungeon: 'Fire Temple', startsAt: soon })).status, 403);
  assert.equal((await plan(other, { dungeon: 'Fire Temple', startsAt: soon })).status, 403);
  const planned = await plan(mate, { dungeon: ' Fire   Temple ', startsAt: soon, note: 'Bring potions' });
  assert.equal(planned.status, 200, JSON.stringify(planned.data));
  const run = planned.data.runs[0];
  assert.deepEqual(
    [run.dungeon, run.note, run.planner, run.attendees],
    ['Fire Temple', 'Bring potions', mate.record.id, [mate.record.id]],
  );
  assert.equal(Date.parse(run.startsAt.replace(' ', 'T')), Date.parse(soon));
  assert.equal((await plan(guest, { id: run.id, going: true })).status, 403);
  assert.equal((await plan(lead, { id: run.id })).status, 400);
  assert.deepEqual((await plan(lead, { id: run.id, going: true })).data.runs[0].attendees, [
    mate.record.id,
    lead.record.id,
  ]);
  assert.deepEqual(
    (await snapshot2(roomId, guest)).runs.map(r => [r.id, r.attendees]),
    [[run.id, [mate.record.id, lead.record.id]]],
  );
  assert.equal((await plan(other, { id: run.id, remove: true })).status, 403);
  const second = (
    await plan(lead, { dungeon: 'Udas Temple', startsAt: new Date(Date.now() + 7200000).toISOString() })
  ).data.runs.find(r => r.dungeon === 'Udas Temple');
  assert.equal((await plan(mate, { id: second.id, remove: true })).status, 403);
  assert.equal((await plan(lead, { id: run.id, remove: true })).status, 200);
  assert.deepEqual(
    (await snapshot2(roomId, lead)).runs.map(r => r.id),
    [second.id],
  );
  // The owner hands the room over, stays as a player and can then leave; leaving takes them off runs.
  assert.equal((await action('transfer', { roomId, memberId: mateId }, guest)).status, 403);
  assert.equal((await action('leave', { roomId }, lead)).status, 400);
  const handed = await action('transfer', { roomId, memberId: mateId }, lead);
  assert.equal(handed.status, 200, JSON.stringify(handed.data));
  assert.equal(handed.data.room.owner, mate.record.id);
  assert.deepEqual(
    (await request('/api/odyle/rooms', undefined, lead, 'GET')).data.rooms.find(r => r.id === roomId).role,
    'reporter',
  );
  assert.equal((await action('rename', { roomId, name: 'Mine again' }, lead)).status, 403);
  assert.equal((await action('leave', { roomId }, lead)).status, 200);
  const left = (await snapshot2(roomId, mate)).runs[0];
  assert.deepEqual([left.planner, left.attendees], ['', []]);
});
test('a dungeon catalog guides wishlists and runs, accounts have caps and inactive accounts can be cleaned up', async () => {
  const operator = (await request('/__test__/superuser', {})).data,
    settings = body => request('/api/odyle/admin/settings', body, operator);
  const [planner, collector, idle, busy] = await Promise.all(
    ['Catalog planner', 'Cap collector', 'Retention idle', 'Retention busy'].map(
      async name => (await request('/__test__/account', { name })).data,
    ),
  );
  const roomId = (await action('create', { name: 'Catalog room' }, planner)).data.room.id;
  assert.equal((await action('wishlist', { roomId, dungeon: 'Old Cave', wanted: true }, planner)).status, 200);
  try {
    assert.equal(
      (
        await settings({
          catalog: [
            'Fire Temple',
            { name: 'Udas Temple', cost: 80, partySize: 10, category: 'Sanctuary', unconfirmed: true },
          ],
        })
      ).status,
      200,
    );
    // Snapshots carry each dungeon with its cost (0: Odyle per cube) as `catalog`; the room still reports Odyle per cube.
    const room = await snapshot2(roomId, planner);
    assert.equal(room.dungeons, undefined);
    assert.deepEqual(room.catalog, [
      { name: 'Fire Temple', cost: 0, partySize: 0, category: '', unconfirmed: false },
      { name: 'Udas Temple', cost: 80, partySize: 10, category: 'Sanctuary', unconfirmed: true },
    ]);
    assert.equal(room.room.cost, 40);
    // New entries must come from the catalog and take its spelling; existing ones can still be joined and left.
    assert.equal((await action('wishlist', { roomId, dungeon: 'Unknown Cave', wanted: true }, planner)).status, 400);
    assert.deepEqual(
      (await action('wishlist', { roomId, dungeon: 'fire  temple', wanted: true }, planner)).data.wishlist.map(
        w => w.dungeon,
      ),
      ['Old Cave', 'Fire Temple'],
    );
    assert.equal(
      (
        await action(
          'plan',
          { roomId, dungeon: 'Unknown Cave', startsAt: new Date(Date.now() + 3600000).toISOString() },
          planner,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await action(
          'plan',
          { roomId, dungeon: 'udas temple', startsAt: new Date(Date.now() + 3600000).toISOString() },
          planner,
        )
      ).data.runs[0].dungeon,
      'Udas Temple',
    );
    assert.equal((await action('wishlist', { roomId, dungeon: 'Old Cave', wanted: false }, planner)).status, 200);
  } finally {
    assert.equal((await settings({ catalog: [] })).status, 200);
  }
  // Caps: 30 characters, 20 owned rooms and 50 memberships per account.
  const collectorApp = await pairedApp(collector);
  assert.equal((await request('/__test__/characters', { user: collector.record.id, count: 29 })).status, 200);
  assert.equal(
    (await action('character', { characterName: 'Thirtieth', server: 'Lumiel', region: 'GLOBAL_EU' }, collectorApp))
      .status,
    200,
  );
  assert.equal(
    (await action('character', { characterName: 'Thirtieth', server: 'Lumiel', region: 'GLOBAL_EU' }, collectorApp))
      .status,
    200,
  );
  assert.equal(
    (await action('character', { characterName: 'One too many', server: 'Lumiel', region: 'GLOBAL_EU' }, collectorApp))
      .status,
    400,
  );
  const session = (await openSession(collectorApp)).data;
  assert.equal(
    (
      await action(
        'report',
        {
          sessionId: session.sessionId,
          sequence: 1,
          characterName: 'Also too many',
          server: 'Lumiel',
          region: 'GLOBAL_EU',
          value: 1,
          source: 'packet',
          parserVersion: 'test-fixture-v1',
          confirmed: true,
        },
        collectorApp,
      )
    ).status,
    400,
  );
  assert.equal((await request('/__test__/rooms', { user: collector.record.id, count: 20 })).status, 200);
  assert.equal((await action('create', { name: 'Twenty-first' }, collector)).status, 400);
  assert.equal(
    (
      await request('/__test__/rooms', {
        user: collector.record.id,
        count: 30,
        role: 'reporter',
        other: planner.record.id,
      })
    ).status,
    200,
  );
  const invite = (await action('invite-create', { roomId }, planner)).data.invite.code;
  assert.equal((await action('join', { code: invite }, collector)).status, 400);
  // Inactive accounts are kept unless a superuser sets a period; then the nightly job deletes them.
  assert.equal((await request('/__test__/inactive', { user: idle.record.id, days: 40 })).status, 200);
  assert.equal((await request('/__test__/retention', {})).status, 200);
  assert.equal((await request('/api/odyle/tasks', undefined, idle, 'GET')).status, 200);
  assert.equal((await request('/__test__/inactive', { user: idle.record.id, days: 40 })).status, 200);
  // Before a period is saved, the Data retention page shows how many accounts the next run would delete.
  const preview = (days, auth = operator) => request('/api/odyle/admin/retention?days=' + days, undefined, auth, 'GET');
  const counted = await preview(30);
  assert.equal(counted.status, 200, JSON.stringify(counted.data));
  assert.ok(counted.data.inactive >= 1);
  assert.equal(counted.data.deleted, Math.min(counted.data.inactive, 200));
  assert.match(counted.data.runAt, /T03:17:00\.000Z$/);
  assert.equal((await preview(0)).data.inactive, 0);
  for (const bad of [10, 4000, 'soon']) assert.equal((await preview(bad)).status, 400, String(bad));
  assert.equal((await preview(30, idle)).status, 403);
  try {
    assert.equal((await settings({ inactiveAccountDays: 30 })).status, 200);
    assert.equal((await request('/__test__/retention', {})).status, 200);
    assert.equal((await request('/api/odyle/tasks', undefined, idle, 'GET')).status, 401);
    assert.equal((await request('/api/odyle/tasks', undefined, busy, 'GET')).status, 200);
  } finally {
    assert.equal((await settings({ inactiveAccountDays: 0 })).status, 200);
  }
});
test('accounts list their paired PCs and remove one without signing out elsewhere', async () => {
  const me = (await request('/__test__/account', { name: 'PC owner' })).data,
    other = (await request('/__test__/account', { name: 'PC stranger' })).data;
  const account = async (auth = me) => (await request('/api/odyle/account', undefined, auth, 'GET')).data;
  // Two PCs: one names itself when it pairs, the other at its next sign-in.
  const deskApp = await pairedApp(me, 'DESK-PC'),
    desk = deskApp.deviceKey,
    laptop = (await pairedApp(me)).deviceKey;
  assert.equal((await action('desktop-sign-in', { deviceKey: laptop, name: 'LAPTOP' })).status, 200);
  assert.equal((await action('desktop-sign-in', { deviceKey: laptop, name: 42 })).status, 200);
  // A Windows app sends its expired token with the sign-in that renews it: the sign-in answers as
  // before PocketBase 0.42.0, while a route that needs no account refuses the token it cannot read.
  const stale = { token: me.token.slice(0, -4) + 'xxxx' };
  const renewed = await action('desktop-sign-in', { deviceKey: laptop }, stale);
  assert.equal(renewed.status, 200, JSON.stringify(renewed.data));
  assert.ok(renewed.data.token);
  assert.equal((await action('invite-preview', { code: 'nope-nope' }, stale)).status !== 401, true);
  assert.equal((await request('/api/odyle/armory/servers', undefined, stale, 'GET')).status, 401);
  assert.equal((await request('/api/odyle/armory/servers', undefined, null, 'GET')).status, 200);
  let page = await account();
  assert.deepEqual(page.devices.map(d => d.name).sort(), ['DESK-PC', 'LAPTOP']);
  for (const d of page.devices) assert.deepEqual(Object.keys(d).sort(), ['id', 'lastSignInAt', 'name', 'pairedAt']);
  // A reader session opened with the key belongs to that PC; an unknown key is a pairing that ended.
  const session = (await action('session', { deviceKey: desk }, deskApp)).data;
  assert.ok(session.sessionId);
  assert.equal((await action('session', { deviceKey: 'x'.repeat(48) }, me)).status, 401);
  assert.equal((await action('session', { deviceKey: desk }, other)).status, 401);
  // Without a key (an app paired before device keys) the server tells the player to pair again (1.0.0).
  const keyless = await action('session', {}, me);
  assert.equal(keyless.status, 401);
  assert.match(keyless.data.message, /Pair it again: copy a new connection link from the dashboard\./);
  page = await account();
  const deskId = page.devices.find(d => d.name === 'DESK-PC').id;
  assert.equal(page.apps.find(a => a.sessionId === session.sessionId).device, deskId);
  // Rooms name the account's own readers by PC, so the dashboard does not ask to connect one.
  const readers = (await request('/api/odyle/rooms', undefined, me, 'GET')).data.readers;
  assert.equal(readers.length, 1);
  assert.equal(readers.find(r => r.sessionId === session.sessionId).name, 'DESK-PC');
  for (const r of readers) assert.deepEqual(Object.keys(r).sort(), ['lastContactAt', 'name', 'sessionId']);
  assert.deepEqual((await request('/api/odyle/rooms', undefined, other, 'GET')).data.readers, []);
  // A PC runs one app: its next session (a restart, an update) replaces the one it left open,
  // and the character that session read stays valid for the restarted app to take over.
  const fields = {
    characterName: 'Restarter',
    server: 'Lumiel',
    region: 'GLOBAL_EU',
    value: 500,
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  // Its readings come with its own token: a browser's is refused, and so is another PC's.
  assert.equal((await action('report', { ...fields, sessionId: session.sessionId, sequence: 1 }, me)).status, 401);
  const read = await action('report', { ...fields, sessionId: session.sessionId, sequence: 1 }, deskApp);
  assert.equal(read.status, 200, JSON.stringify(read.data));
  const restarted = (await action('session', { deviceKey: desk }, me)).data;
  assert.equal((await action('heartbeat', { sessionId: session.sessionId }, me)).status, 403);
  const kept = (await request('/api/collections/characters/records/' + read.data.character.id, undefined, me, 'GET'))
    .data;
  assert.equal(kept.valid, true);
  assert.equal(kept.value, 500);
  page = await account();
  assert.deepEqual(
    page.apps.filter(a => a.device === deskId).map(a => a.sessionId),
    [restarted.sessionId],
  );
  assert.equal(
    (
      await action(
        'report',
        { ...fields, characterId: read.data.character.id, sessionId: restarted.sessionId, sequence: 1 },
        deskApp,
      )
    ).status,
    200,
  );
  // Only the owner removes a PC; removing it ends its session and its key at once.
  assert.equal((await action('forget-device', { deviceId: deskId }, other)).status, 403);
  assert.equal((await action('forget-device', { deviceId: 'missingdevice00' }, me)).status, 404);
  assert.equal((await action('forget-device', { deviceId: deskId }, me)).status, 200);
  assert.equal((await action('heartbeat', { sessionId: restarted.sessionId }, me)).status, 403);
  assert.equal((await action('session', { deviceKey: desk }, me)).status, 401);
  assert.equal((await action('desktop-sign-in', { deviceKey: desk })).status, 401);
  // The other PC and this browser stay signed in.
  assert.equal((await action('desktop-sign-in', { deviceKey: laptop })).status, 200);
  page = await account();
  assert.deepEqual(
    page.devices.map(d => d.name),
    ['LAPTOP'],
  );
});
test('accounts rename their tasks and put them in order', async () => {
  const me = (await request('/__test__/account', { name: 'Task sorter' })).data,
    other = (await request('/__test__/account', { name: 'Task watcher' })).data;
  const change = (body, auth = me) => action('task', body, auth);
  for (const title of ['First', 'Second', 'Third'])
    assert.equal((await change({ title, cadence: 'daily' })).status, 200);
  const weekly = (await change({ title: 'Weekly', cadence: 'weekly' })).data.tasks.find(t => t.title === 'Weekly');
  const titles = data => data.tasks.filter(t => t.cadence === 'daily').map(t => t.title);
  let tasks = (await change({ title: 'Fourth', cadence: 'daily' })).data;
  const [first, , third] = tasks.tasks.filter(t => t.cadence === 'daily');
  assert.deepEqual(titles(tasks), ['First', 'Second', 'Third', 'Fourth']);
  tasks = (await change({ id: third.id, move: 'up' })).data;
  assert.deepEqual(titles(tasks), ['First', 'Third', 'Second', 'Fourth']);
  tasks = (await change({ id: first.id, move: 'up' })).data;
  assert.deepEqual(titles(tasks), ['First', 'Third', 'Second', 'Fourth']);
  tasks = (await change({ id: first.id, move: 'down' })).data;
  assert.deepEqual(titles(tasks), ['Third', 'First', 'Second', 'Fourth']);
  // Weekly tasks keep their own order; renaming collapses spaces like adding does.
  assert.deepEqual(
    (await change({ id: weekly.id, move: 'up' })).data.tasks.filter(t => t.cadence === 'weekly').map(t => t.title),
    ['Weekly'],
  );
  tasks = (await change({ id: third.id, title: '  Daily   boss ' })).data;
  assert.equal(tasks.tasks.find(t => t.id === third.id).title, 'Daily boss');
  for (const bad of [
    { id: third.id, title: '   ' },
    { id: third.id, title: 'x'.repeat(61) },
    { id: third.id, move: 'left' },
  ])
    assert.equal((await change(bad)).status, 400);
  assert.equal((await change({ id: third.id, title: 'Mine now' }, other)).status, 403);
  assert.equal((await change({ id: third.id, move: 'down' }, other)).status, 403);
});
test('planned runs can be changed, are posted to Discord and listed as upcoming', async () => {
  const lead = (await request('/__test__/account', { name: 'Run lead' })).data,
    mate = (await request('/__test__/account', { name: 'Run *mate*' })).data,
    watcher = (await request('/__test__/account', { name: 'Run watcher' })).data;
  const roomId = (await action('create', { name: 'Raid night' }, lead)).data.room.id;
  for (const [who, role] of [
    [mate, 'reporter'],
    [watcher, 'viewer'],
  ])
    assert.equal((await request('/__test__/member', { room: roomId, user: who.record.id, role })).status, 200);
  const plan = (body, auth = lead) => action('plan', { roomId, ...body }, auth),
    soon = minutes => new Date(Date.now() + minutes * 60000).toISOString();
  // A note of only spaces is no note.
  let planned = await plan({ dungeon: 'Fire Temple', startsAt: soon(10), note: '   ' });
  assert.equal(planned.status, 200, JSON.stringify(planned.data));
  let run = planned.data.runs[0];
  assert.equal(run.note, '');
  // Its planner or the room owner changes it; other players and viewers cannot.
  assert.equal((await plan({ id: run.id, note: 'Bring potions' }, mate)).status, 403);
  assert.equal((await plan({ id: run.id, note: 'Bring potions' }, watcher)).status, 403);
  for (const bad of [{ startsAt: 'soon' }, { startsAt: soon(-120) }, { note: 'x'.repeat(121) }, { dungeon: '' }])
    assert.equal((await plan({ id: run.id, ...bad })).status, 400, JSON.stringify(bad));
  const changed = await plan({ id: run.id, dungeon: 'Draupnir   Cave', startsAt: soon(12), note: 'Bring potions' });
  assert.equal(changed.status, 200, JSON.stringify(changed.data));
  run = changed.data.runs[0];
  assert.deepEqual([run.dungeon, run.note], ['Draupnir Cave', 'Bring potions']);
  assert.ok(Math.abs(Date.parse(run.startsAt.replace(' ', 'T')) - Date.parse(soon(12))) < 5000);
  // Upcoming lists the runs the account is going to, across its rooms.
  const upcoming = async auth => (await request('/api/odyle/upcoming', undefined, auth, 'GET')).data.runs;
  assert.deepEqual(
    (await upcoming(lead)).map(r => [r.id, r.room, r.dungeon]),
    [[run.id, 'Raid night', 'Draupnir Cave']],
  );
  assert.deepEqual(await upcoming(mate), []);
  assert.equal((await plan({ id: run.id, going: true }, mate)).status, 200);
  assert.equal((await upcoming(mate)).length, 1);
  // The planner lists them with their cost to the account alone (backend planner.go).
  const planner = auth => request('/api/odyle/planner', undefined, auth, 'GET');
  const plans = await planner(mate);
  assert.equal(plans.status, 200, JSON.stringify(plans.data));
  assert.deepEqual(
    plans.data.runs.map(r => [r.id, r.room, r.dungeon, r.cost > 0, r.picked, r.characters, r.waiting]),
    [[run.id, 'Raid night', 'Draupnir Cave', true, false, [], false]],
  );
  assert.deepEqual([plans.data.spends, plans.data.membershipUntil], [[], '']);
  assert.ok(plans.data.clock.tickHours.length && plans.data.odylePerCube > 0 && plans.data.serverNow);
  assert.equal(JSON.stringify(plans.data).includes(lead.record.id), false, 'nobody else is named');
  assert.deepEqual((await planner(watcher)).data.runs, []);
  assert.equal((await planner(undefined)).status, 401);
  // Only the owner connects Discord; the webhook is tested first and never sent back.
  const hook = discordUrl + '/api/webhooks/123456789012/' + 'a'.repeat(68),
    connect = (body, auth = lead) => action('discord-webhook', { roomId, ...body }, auth);
  assert.equal((await connect({ webhook: hook }, mate)).status, 403);
  for (const bad of [
    'https://example.com/api/webhooks/1/2',
    'http://discord.com/api/webhooks/123456789012/' + 'a'.repeat(68),
    'https://discord.com/api/other',
  ])
    assert.equal((await connect({ webhook: bad })).status, 400, bad);
  discordAnswer = 404;
  assert.equal((await connect({ webhook: hook })).status, 400);
  discordAnswer = 204;
  discordPosts = [];
  const connected = await connect({ webhook: hook, language: 'cs' });
  assert.equal(connected.status, 200, JSON.stringify(connected.data));
  assert.equal(discordPosts.length, 1);
  assert.match(discordPosts[0].body.content, /Raid night/);
  assert.deepEqual(discordPosts[0].body.allowed_mentions, { parse: [] });
  const shot = await snapshot2(roomId, mate);
  assert.equal(shot.room.discordReminders, true);
  assert.equal(JSON.stringify(shot).includes('webhooks'), false);
  assert.equal(JSON.stringify(await request('/api/odyle/rooms', undefined, lead, 'GET')).includes('webhooks'), false);
  // The cron posts a run once, 15 minutes ahead, with who is going; names cannot format the message.
  discordPosts = [];
  await request('/__test__/remind', {});
  await request('/__test__/remind', {});
  assert.equal(discordPosts.length, 1);
  const embed = discordPosts[0].body.embeds[0];
  assert.equal(embed.title, 'Draupnir Cave');
  assert.match(embed.description, /<t:\d+:R>/);
  assert.match(embed.description, /Bring potions/);
  assert.equal(embed.fields[0].name, 'Jdou (2)');
  assert.match(embed.fields[0].value, /Run \\\*mate\\\*/);
  // A new start time announces it again; a run further out waits.
  assert.equal((await plan({ id: run.id, startsAt: soon(14) })).status, 200);
  assert.equal((await plan({ dungeon: 'Fire Temple', startsAt: soon(90) })).status, 200);
  discordPosts = [];
  await request('/__test__/remind', {});
  assert.equal(discordPosts.length, 1);
  assert.equal(discordPosts[0].body.embeds[0].title, 'Draupnir Cave');
  // A webhook Discord no longer knows is dropped.
  assert.equal((await plan({ id: run.id, startsAt: soon(13) })).status, 200);
  discordAnswer = 404;
  await request('/__test__/remind', {});
  discordAnswer = 204;
  assert.equal((await snapshot2(roomId, lead)).room.discordReminders, false);
  // Runs a day past their start and history older than 30 days leave with the clean-up.
  await request('/__test__/age', { collection: 'room_runs', id: run.id, days: 2 });
  await request('/__test__/cleanup', { codes: [] });
  assert.deepEqual(
    (await snapshot2(roomId, lead)).runs.map(r => r.dungeon),
    ['Fire Temple'],
  );
  // Disconnecting works without a test post.
  assert.equal((await connect({ webhook: hook })).status, 200);
  discordPosts = [];
  assert.equal((await connect({ webhook: '' })).status, 200);
  assert.equal(discordPosts.length, 0);
  assert.equal((await snapshot2(roomId, lead)).room.discordReminders, false);
});
test('history older than 30 days leaves with the clean-up', async () => {
  const me = await pairedApp((await request('/__test__/account', { name: 'Old history' })).data),
    session = (await openSession(me)).data;
  const read = (sequence, value) =>
    action(
      'report',
      {
        sessionId: session.sessionId,
        sequence,
        characterName: 'Oldtimer',
        server: 'Lumiel',
        region: 'GLOBAL_EU',
        value,
        source: 'packet',
        parserVersion: 'test-fixture-v1',
        confirmed: true,
      },
      me,
    );
  const character = (await read(1, 10)).data.character;
  assert.equal((await read(2, 20)).status, 200);
  const [old] = (await request('/__test__/readings', { id: character.id })).data;
  await request('/__test__/age', { collection: 'character_readings', id: old, days: 31 });
  await request('/__test__/cleanup', { codes: [] });
  assert.deepEqual(
    (await request('/api/odyle/history/' + character.id, undefined, me, 'GET')).data.readings.map(r => r.value),
    [20],
  );
});
test('owners save a full dungeon catalog and closed rooms answer plainly', async () => {
  // 200 entries with the longest names and categories still fit the request and the stored field.
  const operator = (await request('/__test__/superuser', {})).data,
    names = Array.from({ length: 200 }, (_, i) => ({
      name: `Dungeon number ${String(i).padStart(3, '0')} of the long expedition list`.padEnd(60, '.').slice(0, 60),
      cost: 1000,
      partySize: 20,
      category: 'C'.repeat(30),
      unconfirmed: true,
    }));
  const saved = await fetch(url + '/api/odyle/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: operator.token },
    body: JSON.stringify({ catalog: names }),
  });
  assert.equal(saved.status, 200, await saved.clone().text());
  assert.deepEqual((await saved.json()).settings.catalog, names);
  const cleared = await fetch(url + '/api/odyle/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: operator.token },
    body: JSON.stringify({ catalog: [] }),
  });
  assert.equal(cleared.status, 200);
  const host = (await request('/__test__/account', { name: 'Closing host' })).data,
    roomId = (await action('create', { name: 'Short-lived' }, host)).data.room.id;
  assert.equal((await action('close', { roomId }, host)).status, 200);
  for (const [name, body] of [
    ['close', { roomId }],
    ['rename', { roomId, name: 'Again' }],
    ['invite-create', { roomId }],
  ]) {
    const again = await action(name, body, host);
    assert.equal(again.status, 404, name);
    assert.equal(again.data.message, 'This room no longer exists.');
  }
});
// The Windows app runs the same cases as the dashboard's rules (docs/api.md, Shared test cases):
// its copy of the files must be this one.
for (const file of ['readiness-vectors.json', 'run-vectors.json'])
  test(
    `the Windows app checks its rules against this ${file}`,
    { skip: !process.env.ODYLE_WINDOWS_CHECKS },
    async () => {
      const { readFile } = await import('node:fs/promises'),
        read = async path => JSON.parse(await readFile(path, 'utf8')),
        copy = `copy tests/${file} to odyle-windows/tests/Odyle.Core.Checks`;
      assert.deepEqual(
        await read(join(process.env.ODYLE_WINDOWS_CHECKS, file)).catch(error =>
          assert.fail(`${copy}: ${error.message}`),
        ),
        await read(resolve('tests', file)),
        copy,
      );
    },
  );
test(
  'Windows UI follows the game character, sends only changes and follows dashboard sharing',
  { skip: !process.env.ODYLE_WINDOWS_UI_CHECKS },
  async () => {
    const user = (await request('/__test__/account', { name: 'Windows UI fixture' })).data;
    const pair = (await action('desktop-code', {}, user)).data;
    const output = execFileSync(
      'dotnet',
      ['run', '--project', process.env.ODYLE_WINDOWS_UI_CHECKS, '-c', 'Release', '--', url, pair.code],
      { encoding: 'utf8', timeout: 60000 },
    );
    assert.match(
      output,
      /game-driven characters, change-only sending, in-game switch attribution, dashboard-managed room sharing, party list and persistence passed/,
    );
  },
);
test('Discord accounts, persistent characters, private rooms and desktop pairing', async t => {
  await t.test('Discord is the only enabled sign-in provider; public password registration is closed', async () => {
    const methods = await request('/api/collections/users/auth-methods', undefined, null, 'GET');
    assert.equal(methods.data.password.enabled, false);
    assert.deepEqual(
      methods.data.oauth2.providers.map(p => p.name),
      ['discord'],
    );
    assert.equal(JSON.stringify(methods.data).includes('test-only-secret'), false);
    const registration = {
      email: 'a@test.invalid',
      password: 'password1234',
      passwordConfirm: 'password1234',
      displayName: 'Bypass',
    };
    assert.equal((await request('/api/collections/users/records', registration)).status, 400);
    assert.equal(
      (
        await request('/api/collections/users/records?context=oauth2', {
          ...registration,
          context: 'oauth2',
          '@request.context': 'oauth2',
        })
      ).status,
      400,
    );
    const spoofed = await fetch(url + '/api/collections/users/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-Context': 'oauth2' },
      body: JSON.stringify(registration),
    });
    assert.equal(spoofed.status, 400);
    assert.equal((await action('create', { name: 'Anonymous room' })).status, 401);
    // The anonymous-room collections of the first release are gone, not merely locked.
    for (const name of ['rooms', 'members', 'invites'])
      assert.equal((await request('/api/collections/' + name + '/records', undefined, owner, 'GET')).status, 404);
  });
  const created = await action('create', { name: 'Persistent expedition', cost: 40 }, owner);
  assert.equal(created.status, 200, JSON.stringify(created.data));
  room = created.data.room;
  code = created.data.invites.find(i => i.role === 'reporter').code;
  viewerCode = created.data.invites.find(i => i.role === 'viewer').code;
  await t.test('Odyle per cube is one server setting, not chosen per room', async () => {
    assert.equal(room.cost, 40);
    assert.equal((await action('settings', { roomId: room.id, cost: 20 }, owner)).status, 404);
    assert.equal((await request('/api/collections/odyle_settings/records', undefined, owner, 'GET')).status, 403);
    assert.equal((await request('/__test__/odyle-per-cube', { value: 30 })).status, 200);
    try {
      assert.equal((await snapshot(owner)).data.room.cost, 30);
      const listed = (await request('/api/odyle/rooms', undefined, owner, 'GET')).data;
      assert.equal(listed.odylePerCube, 30);
      assert.equal(listed.rooms.find(r => r.id === room.id).cost, 30);
    } finally {
      await request('/__test__/odyle-per-cube', { value: 40 });
    }
    assert.equal((await snapshot(owner)).data.room.cost, 40);
  });
  await t.test('membership is attached to accounts and repeat join creates no duplicate', async () => {
    assert.equal((await action('join', { code }, player)).status, 200);
    assert.equal((await action('join', { code: viewerCode }, viewer)).status, 200);
    const again = await action('join', { code }, player);
    assert.equal(again.status, 200);
    assert.equal((await snapshot(owner)).data.members.length, 3);
    for (let i = 0; i < 3; i++) {
      const extra = (await request('/__test__/account', { name: 'Extra ' + i })).data;
      assert.equal((await action('join', { code }, extra)).status, 200);
    }
    assert.equal((await snapshot(owner)).data.members.length, 6);
    assert.equal((await snapshot(outsider)).status, 403);
  });
  playerApp = await pairedApp(player);
  publisher = (await openSession(playerApp)).data;
  const input = {
    sessionId: publisher.sessionId,
    sequence: 1,
    region: 'GLOBAL_EU',
    server: 'EU',
    characterName: 'Main',
    value: 0,
    source: 'packet',
    parserVersion: 'test-fixture-v1',
    confirmed: true,
  };
  await t.test('each account keeps several character values, including confirmed zero', async () => {
    const one = await action('report', input, playerApp);
    assert.equal(one.status, 200, JSON.stringify(one.data));
    first = one.data.character;
    const two = await action('report', { ...input, sequence: 2, characterName: 'Alt', value: 265 }, playerApp);
    assert.equal(two.status, 200);
    second = two.data.character;
    assert.notEqual(first.id, second.id);
    const mine = await request('/api/collections/characters/records', undefined, player, 'GET');
    assert.equal(mine.data.items.length, 2);
    assert.equal(mine.data.items.find(c => c.id === first.id).value, 0);
    assert.equal(
      (await request('/api/collections/characters/records/' + first.id, undefined, owner, 'GET')).status,
      404,
    );
    assert.equal(
      (await request('/api/collections/characters/records/' + first.id, { value: 999 }, player, 'PATCH')).status,
      403,
    );
  });
  await t.test('sharing is explicit per character and room; viewers cannot share or administer', async () => {
    const shared = async () => (await snapshot(owner)).data.members.find(m => m.user === player.record.id).characters;
    assert.equal((await shared()).length, 0);
    const own = (await snapshot(player)).data.members.find(m => m.user === player.record.id).characters;
    assert.deepEqual(
      own.map(c => c.shared),
      [false, false],
    );
    const one = await action('sharing', { roomId: room.id, characterId: first.id, enabled: true }, player);
    assert.equal(one.status, 200, JSON.stringify(one.data));
    assert.deepEqual(one.data.sharedCharacters, [first.id]);
    let chars = await shared();
    assert.deepEqual(
      chars.map(c => c.id),
      [first.id],
    );
    assert.equal(chars[0].value, 0);
    assert.equal(chars[0].shared, true);
    assert.deepEqual(
      (await request('/api/odyle/rooms', undefined, player, 'GET')).data.rooms.find(r => r.id === room.id)
        .sharedCharacters,
      [first.id],
    );
    assert.equal(
      (await action('sharing', { roomId: room.id, characterId: first.id, enabled: true }, owner)).status,
      403,
    );
    assert.equal(
      (await action('sharing', { roomId: room.id, characterId: first.id, enabled: 'yes' }, player)).status,
      400,
    );
    // A request names its characters: without characterId or characterIds it is refused (1.0.0),
    // and characterIds (Add all) shares several at once, all or none.
    assert.equal((await action('sharing', { roomId: room.id, enabled: true }, player)).status, 400);
    assert.equal((await action('sharing', { roomId: room.id, characterIds: [], enabled: true }, player)).status, 400);
    assert.equal(
      (await action('sharing', { roomId: room.id, characterIds: [second.id, legacyId], enabled: true }, player)).status,
      403,
    );
    assert.equal((await shared()).length, 1);
    const all = await action(
      'sharing',
      { roomId: room.id, characterIds: [first.id, second.id], enabled: true },
      player,
    );
    assert.equal(all.status, 200, JSON.stringify(all.data));
    assert.deepEqual(all.data.sharedCharacters, [first.id, second.id]);
    assert.equal((await shared()).length, 2);
    assert.equal(
      (await action('sharing', { roomId: room.id, characterId: second.id, enabled: false }, player)).status,
      200,
    );
    chars = await shared();
    assert.deepEqual(
      chars.map(c => c.id),
      [first.id],
    );
    assert.equal(JSON.stringify(chars).includes('readingSession'), false);
    assert.equal(
      (await action('sharing', { roomId: room.id, characterIds: [first.id], enabled: true }, viewer)).status,
      403,
    );
    // The action that replaced every link of a room at once is gone (1.0.0).
    assert.equal((await action('invites', { roomId: room.id }, owner)).status, 404);
    assert.equal((await action('report', { ...input, sequence: 3, characterId: first.id }, outsider)).status, 403);
    const outsiderApp = await pairedApp(outsider),
      outSession = (await openSession(outsiderApp)).data;
    assert.equal(
      (await action('report', { ...input, sessionId: outSession.sessionId, characterId: first.id }, outsiderApp))
        .status,
      403,
    );
  });
  await t.test('one-time desktop code pairs the same account and cannot be replayed', async () => {
    const pairing = await action('desktop-code', {}, player);
    assert.equal(pairing.status, 200);
    const paired = await action('pair', { code: pairing.data.code });
    assert.equal(paired.status, 200);
    assert.equal(paired.data.record.id, player.record.id);
    assert.equal((await action('pair', { code: pairing.data.code })).status, 400);
    const refreshed = await request('/api/collections/users/auth-refresh', {}, paired.data);
    assert.equal(refreshed.status, 200);
    assert.equal(refreshed.data.record.id, player.record.id);
  });
  await t.test('a paired app keeps its pairing: its device key signs in again until it unpairs', async () => {
    const paired = (await action('pair', { code: (await action('desktop-code', {}, player)).data.code })).data;
    assert.match(paired.deviceKey, /^[A-Za-z0-9]{48}$/);
    // Every answer that signs an app in names the server's release (the test build is "test").
    assert.equal(paired.serverVersion, 'test');
    // The key, not the one-day token, is what lasts: each sign-in issues a fresh account token.
    const signedIn = await action('desktop-sign-in', { deviceKey: paired.deviceKey });
    assert.equal(signedIn.status, 200, JSON.stringify(signedIn.data));
    assert.equal(signedIn.data.record.id, player.record.id);
    assert.equal(signedIn.data.serverVersion, 'test');
    const opened = await action('session', { deviceKey: paired.deviceKey }, signedIn.data);
    assert.deepEqual([opened.status, opened.data.serverVersion], [200, 'test']);
    const beat = await action('heartbeat', { sessionId: opened.data.sessionId }, signedIn.data);
    assert.deepEqual([beat.status, beat.data.serverVersion], [200, 'test']);
    assert.equal((await request('/api/odyle/rooms', undefined, signedIn.data, 'GET')).status, 200);
    // Device sign-in is capped at 30 a minute per client; the whole run stays below that.
    assert.equal((await action('desktop-sign-in', { deviceKey: 'x'.repeat(48) })).status, 401);
    assert.equal((await action('desktop-sign-in', { deviceKey: 7 })).status, 400);
    // Nobody mints a key with a token any more: the route that gave apps paired before device keys
    // theirs is gone (1.0.0); such an app pairs again.
    for (const auth of [paired, player, undefined])
      assert.equal((await action('desktop-device', {}, auth)).status, 404);
    // Disconnecting forgets only that app's key.
    assert.equal((await action('unpair', { deviceKey: paired.deviceKey })).status, 200);
    assert.equal((await action('unpair', { deviceKey: paired.deviceKey })).status, 200);
    assert.equal((await action('desktop-sign-in', { deviceKey: paired.deviceKey })).status, 401);
    assert.equal((await action('desktop-sign-in', { deviceKey: playerApp.deviceKey })).status, 200);
  });
  await t.test('an account keeps its ten most recently used Windows pairings', async () => {
    const holder = (await request('/__test__/account', { name: 'Many PCs' })).data,
      keys = [];
    // A pause between pairings gives each its own millisecond, so their order is certain.
    for (let i = 0; i < 10; i++) {
      keys.push((await pairedApp(holder)).deviceKey);
      await delay(3);
    }
    // The first PC signed in last, so the second and third are the least recently used when two more pair.
    assert.equal((await action('desktop-sign-in', { deviceKey: keys[0] })).status, 200);
    for (let i = 0; i < 2; i++) {
      await delay(3);
      keys.push((await pairedApp(holder)).deviceKey);
    }
    assert.deepEqual((await request('/__test__/devices', { keys })).data.kept, [
      true,
      false,
      false,
      ...Array(9).fill(true),
    ]);
    assert.equal((await request('/api/odyle/export', undefined, holder, 'GET')).data.pairedWindowsApps.length, 10);
  });
  await t.test(
    'compiled Windows client pairs and retains saved values',
    { skip: !process.env.ODYLE_WINDOWS_CHECKS },
    async () => {
      const pair = (await action('desktop-code', {}, player)).data;
      const output = execFileSync(
        'dotnet',
        ['run', '--project', process.env.ODYLE_WINDOWS_CHECKS, '-c', 'Release', '--', url, pair.code],
        { encoding: 'utf8', timeout: 60000 },
      );
      assert.match(output, /persistent character API check passed/);
      assert.match(output, /lasting pairing check passed/);
    },
  );
  await t.test('sequences are atomic, manual data, unverified adapters and impersonation are rejected', async () => {
    assert.equal((await action('report', input, playerApp)).status, 400);
    const duplicate = await Promise.all([
      action('report', { ...input, sequence: 3, characterId: first.id }, playerApp),
      action('report', { ...input, sequence: 3, characterId: first.id }, playerApp),
    ]);
    assert.deepEqual(duplicate.map(r => r.status).sort(), [200, 400]);
    for (const patch of [
      { source: 'manual' },
      { parserVersion: 'reference-odyle-v1-unverified' },
      { value: -1 },
      { value: 1.5 },
    ])
      assert.equal((await action('report', { ...input, sequence: 4, ...patch }, playerApp)).status, 400);
  });
  await t.test('heartbeat and confidence reset preserve each last saved value', async () => {
    await action('heartbeat', { sessionId: publisher.sessionId, characterId: first.id }, player);
    const saved = (await request('/api/collections/characters/records/' + first.id, undefined, player, 'GET')).data;
    await action('invalidate', { characterId: first.id, sessionId: publisher.sessionId }, player);
    const stale = (await request('/api/collections/characters/records/' + first.id, undefined, player, 'GET')).data;
    assert.equal(stale.value, saved.value);
    assert.equal(stale.confirmed, true);
    assert.equal(stale.valid, false);
    assert.equal(stale.lastReadingAt, saved.lastReadingAt);
    publisher = (await openSession(playerApp, { previousSessionId: publisher.sessionId })).data;
    assert.equal(
      (await request('/api/collections/characters/records/' + second.id, undefined, player, 'GET')).data.value,
      265,
    );
  });
  await t.test('live room subscription requires membership; revoked listeners lose access', async () => {
    await settle();
    const stream = await connect(url, viewer.token, 'odyle.room.' + room.id);
    try {
      await action('sharing', { roomId: room.id, characterId: second.id, enabled: true }, player);
      assert.equal((await stream.next())?.data.refresh, true);
      const memberId = (await snapshot(owner)).data.members.find(m => m.user === viewer.record.id).id;
      // A removed member hears once that it was removed, and nothing after that.
      await action('revoke', { roomId: room.id, memberId }, owner);
      assert.deepEqual((await stream.next())?.data, { refresh: true, removed: true });
      await action('sharing', { roomId: room.id, characterId: second.id, enabled: false }, player);
      assert.equal(await stream.next(400), null);
      assert.equal((await snapshot(viewer)).status, 403);
    } finally {
      await stream.close();
    }
    await assert.rejects(() => connect(url, outsider.token, 'odyle.room.' + room.id));
  });
  await t.test('rooms and multiple character values survive a server restart', async () => {
    await stop();
    await start();
    const roomList = await request('/api/odyle/rooms', undefined, player, 'GET');
    assert.equal(roomList.data.rooms[0].id, room.id);
    const mine = await request('/api/collections/characters/records', undefined, player, 'GET');
    assert.equal(mine.data.items.length, 2);
    assert.equal(mine.data.items.find(c => c.id === second.id).value, 265);
  });
  await t.test('leaving and deleting rooms retain characters on the Discord account', async () => {
    assert.equal((await action('leave', { roomId: room.id }, player)).status, 200);
    assert.equal((await snapshot(player)).status, 403);
    assert.equal((await request('/api/collections/characters/records', undefined, player, 'GET')).data.items.length, 2);
    assert.equal((await action('close', { roomId: room.id }, owner)).status, 200);
    assert.equal(
      (await request('/api/collections/characters/records/' + second.id, undefined, player, 'GET')).data.value,
      265,
    );
  });
});
test('the dashboard offers the newest Windows release through the backend, cached and without sign-in', async () => {
  // The backend asks GitHub as it starts; that one answer serves every visitor for ten minutes.
  await stop();
  const hits = releaseHits;
  await start();
  const latest = () => request('/api/odyle/windows-release', undefined, null, 'GET');
  const first = await latest();
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.repository, 'oldbear24/odyle-windows');
  assert.equal(first.data.releasesUrl, 'https://github.com/oldbear24/odyle-windows/releases/latest');
  assert.equal(first.data.latest.version, '0.5.0.2');
  assert.equal(first.data.latest.tag, 'v0.5.0.2');
  assert.equal(first.data.latest.url, 'https://github.com/oldbear24/odyle-windows/releases/tag/v0.5.0.2');
  assert.equal(first.data.latest.publishedAt, '2026-10-13T22:34:09Z');
  assert.deepEqual(first.data.latest.packages.small, {
    name: 'odyle-0.5.0.2-win-x64.zip',
    size: 217557,
    url: 'https://github.com/oldbear24/odyle-windows/releases/download/v0.5.0.2/odyle-0.5.0.2-win-x64.zip',
  });
  assert.equal(first.data.latest.packages.selfContained.size, 71595826);
  // The per-user installer and the ARM64 packages are listed next to the x64 ZIPs.
  assert.equal(first.data.latest.packages.installer.name, 'odyle-0.5.0.2-win-x64-setup.exe');
  assert.deepEqual(
    [first.data.latest.packages.arm64.small.size, first.data.latest.packages.arm64.selfContained.name],
    [210000, 'odyle-0.5.0.2-win-arm64-self-contained.zip'],
  );
  // Browsers get the packages only; checksums are verified by the Windows app itself.
  assert.equal(JSON.stringify(first.data).includes('.sha256'), false);
  const again = await latest();
  assert.deepEqual(again.data, first.data);
  assert.equal(releaseHits, hits + 1);
  // Without GitHub the stable latest-release page link is still offered.
  releaseDown = true;
  try {
    await stop();
    await start();
    const offline = await latest();
    assert.equal(offline.status, 200, JSON.stringify(offline.data));
    assert.equal(offline.data.latest, null);
    assert.equal(offline.data.releasesUrl, 'https://github.com/oldbear24/odyle-windows/releases/latest');
    // Superusers see why the lookup failed on the Server status page.
    const operator = (await request('/__test__/superuser', {})).data,
      lookup = (await request('/api/odyle/admin/status', undefined, operator, 'GET')).data.release;
    assert.deepEqual([lookup.version, lookup.fetchedAt, lookup.error], ['', '', 'GitHub answered 503.']);
    assert.ok(past(lookup.checkedAt));
  } finally {
    releaseDown = false;
  }
});
// The test build signs anybody in as a superuser (/__test__/superuser), so it names itself, says so
// when it starts and refuses to listen where other machines can reach it (#201).
test('the test build is version "test", prints a banner and listens on loopback addresses only', async () => {
  assert.equal((await request('/api/odyle/announcement', undefined, undefined, 'GET')).data.dashboard, 'test');
  const binary = resolve('.runtime', process.platform === 'win32' ? 'odyle-test.exe' : 'odyle-test');
  const scratch = await mkdtemp(join(tmpdir(), 'odyle-test-build-'));
  try {
    for (const address of ['0.0.0.0', '[::]', '']) {
      const refused = await new Promise(done => {
        const run = spawn(binary, ['serve', `--http=${address}:${port + 1}`, '--dir=' + join(scratch, 'refused')], {
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let log = '';
        run.stdout.on('data', v => (log += v));
        run.stderr.on('data', v => (log += v));
        const guard = setTimeout(() => run.kill(), 30000);
        run.on('exit', code => {
          clearTimeout(guard);
          done({ code, log });
        });
      });
      assert.equal(refused.code, 1, `${address || '(all addresses)'}: ${refused.log}`);
      assert.match(refused.log, /listens only on a loopback address/);
      assert.doesNotMatch(refused.log, /THE DISPOSABLE TEST BUILD/, 'no banner for a start that is refused');
    }
    // On a loopback address it starts, and says what it is.
    const run = spawn(binary, ['serve', `--http=127.0.0.1:${port + 1}`, '--dir=' + join(scratch, 'data')], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    run.stdout.on('data', v => (log += v));
    run.stderr.on('data', v => (log += v));
    try {
      let up = false;
      for (let i = 0; i < 100 && !up; i++) {
        up = await fetch(`http://127.0.0.1:${port + 1}/api/health`).then(
          r => r.ok,
          () => false,
        );
        if (!up) await delay(100);
      }
      assert.ok(up, log);
      for (let i = 0; i < 30 && !log.includes('THE DISPOSABLE TEST BUILD'); i++) await delay(100);
      assert.match(log, /THE DISPOSABLE TEST BUILD/);
    } finally {
      const closed = new Promise(done => run.once('exit', done));
      run.kill();
      await closed;
    }
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 });
  }
});
// Last: it spends this client's pairing budget for the minute.
test('pairing, device sign-in and invite previews are rate limited', async () => {
  const statuses = [];
  for (let i = 0; i < 12; i++) statuses.push((await action('pair', { code: 'ZZZZZZZZZZZZZZZZ' })).status);
  assert.ok(statuses.includes(429), statuses.join());
  const signIns = [];
  for (let i = 0; i < 32; i++) signIns.push((await action('desktop-sign-in', { deviceKey: 'y'.repeat(48) })).status);
  assert.ok(signIns.includes(429), signIns.join());
  // Invite previews answer whether a code works, so each address gets 30 a minute.
  const previews = [];
  for (let i = 0; i < 32; i++) previews.push((await action('invite-preview', { code: 'ZZZZZZZZZZZZ' })).status);
  assert.ok(previews.includes(429), previews.join());
});
