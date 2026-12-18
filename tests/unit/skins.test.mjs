import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { skins, skinOf, applySkin, defaultSkin, seasonOn, offeredSkins, wornSkin } from '../../src/skins.js';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
// A page with the attribute and the theme-color meta, as applySkin and public/skin.js see it.
function fakeDocument() {
  const meta = { content: '#101514', setAttribute: (_, v) => (meta.content = v) };
  return { documentElement: { dataset: {} }, querySelector: () => meta, meta };
}
// Local dates, as the browser's clock gives them.
const on = (year, month, day, hour = 12) => new Date(year, month - 1, day, hour);
const lasting = skins.filter(s => !s.season).map(s => s.id);

test('a stored skin is kept only when it is one of the lasting skins', () => {
  assert.equal(defaultSkin, 'ivory');
  for (const id of lasting) assert.equal(skinOf(id), id);
  // The season's skin is worn by its season, never kept as the choice under it.
  for (const value of [null, '', 'neon', 'IVORY', '__proto__', 'christmas']) assert.equal(skinOf(value), 'ivory');
});

test('Christmas is on from 1 December to 6 January, a season named by the year it began', () => {
  for (const [date, id] of [
    [on(2026, 12, 1, 0), 'christmas-2026'],
    [on(2026, 12, 17), 'christmas-2026'],
    [on(2026, 12, 31, 23), 'christmas-2026'],
    [on(2027, 1, 1, 0), 'christmas-2026'],
    [on(2027, 1, 6, 23), 'christmas-2026'],
  ]) {
    const season = seasonOn(date);
    assert.equal(season?.id, id, date.toString());
    assert.equal(season.skin, 'christmas');
    assert.equal(season.until.getTime(), on(2027, 1, 6, 0).getTime());
  }
  for (const date of [on(2026, 11, 30, 23), on(2027, 1, 7, 0), on(2026, 7, 1), on(2026, 3, 15)])
    assert.equal(seasonOn(date), null, date.toString());
  // Offered only then, after the lasting ones.
  assert.deepEqual(
    offeredSkins(on(2026, 12, 17)).map(s => s.id),
    [...lasting, 'christmas'],
  );
  assert.deepEqual(
    offeredSkins(on(2026, 7, 1)).map(s => s.id),
    lasting,
  );
});

test("everyone wears the season's skin in its season unless they turned it off for that one", () => {
  const christmas = on(2026, 12, 24),
    january = on(2027, 1, 3),
    summer = on(2027, 7, 1);
  // Over any choice, and with nothing stored.
  for (const chosen of [null, 'ivory', 'midnight', 'starlight'])
    assert.equal(wornSkin(chosen, null, christmas), 'christmas');
  // Off for this season: the chosen one, also in its January.
  assert.equal(wornSkin('midnight', 'christmas-2026', christmas), 'midnight');
  assert.equal(wornSkin('midnight', 'christmas-2026', january), 'midnight');
  assert.equal(wornSkin(null, 'christmas-2026', christmas), 'ivory');
  // Last year's answer says nothing about this season; an empty one means on again.
  assert.equal(wornSkin('midnight', 'christmas-2025', christmas), 'christmas');
  assert.equal(wornSkin('midnight', '', christmas), 'christmas');
  // After the season the choice is back by itself.
  assert.equal(wornSkin('midnight', '', summer), 'midnight');
  assert.equal(wornSkin('christmas', '', summer), 'ivory');
});

test('a skin goes on the page as its attribute and browser bar colour; ivory takes the attribute off', () => {
  const doc = fakeDocument();
  assert.equal(applySkin(doc, 'starlight'), 'starlight');
  assert.equal(doc.documentElement.dataset.skin, 'starlight');
  assert.equal(doc.meta.content, '#0a0f26');
  assert.equal(applySkin(doc, 'christmas'), 'christmas');
  assert.equal(doc.documentElement.dataset.skin, 'christmas');
  assert.equal(doc.meta.content, '#2c0b12');
  assert.equal(applySkin(doc, 'gone-skin'), 'ivory');
  assert.equal('skin' in doc.documentElement.dataset, false);
  assert.equal(doc.meta.content, '#101514');
});

// The boot script, run as the browser runs it on a date, with what the browser stores.
function boot(date, stored = {}, blocked = false) {
  const doc = fakeDocument();
  class FixedDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [date.getTime()]));
    }
  }
  vm.runInNewContext(read('public/skin.js'), {
    window: {
      get localStorage() {
        if (blocked) throw new Error('blocked');
        return { getItem: key => stored[key] ?? null };
      },
    },
    document: doc,
    Date: FixedDate,
  });
  return doc.documentElement.dataset.skin;
}

test('every skin but ivory has its colours in skins.css and is set early by public/skin.js', () => {
  const css = read('src/skins.css');
  const styled = [...new Set([...css.matchAll(/:root\[data-skin='([a-z]+)'\]/g)].map(m => m[1]))];
  const others = skins.filter(s => s.id !== defaultSkin).map(s => s.id);
  assert.deepEqual(styled.sort(), [...others].sort());
  // Each dark skin turns the panels' ink light, each light page the felt's ink dark (and the bands'
  // night colours with it), and every skin sets every piece of the shell.
  const lightPages = ['porcelain', 'vellum', 'dawn'];
  for (const id of others) {
    const block = css.match(new RegExp(`:root\\[data-skin='${id}'\\] \\{([^}]*)\\}`))[1];
    const scheme = lightPages.includes(id)
      ? ['color-scheme: light', '--i-scheme: light', '--ink', '--velvet', '--party-band', '--force-ink', '--band-wash']
      : ['--i-scheme: dark'];
    for (const name of ['--felt', '--surface', '--parchment', '--i-ink', '--tab-bg', '--tab-ink', ...scheme])
      assert.ok(block.includes(name), `${id} lacks ${name}`);
  }
  // The reading table stays on its night velvet on the light pages.
  const night = css.match(/:root:is\(([^)]*)\)\s+:is\(\.fortune-felt/)?.[1] ?? '';
  for (const id of lightPages) assert.ok(night.includes(`[data-skin='${id}']`), id);
  // Out of season the boot script sets each lasting skin and nothing else.
  const summer = on(2026, 7, 1);
  for (const id of lasting.filter(id => id !== defaultSkin)) assert.equal(boot(summer, { 'odyle.skin': id }), id);
  for (const value of ['ivory', null, 'neon', '"><script>', 'christmas'])
    assert.equal(boot(summer, { 'odyle.skin': value }), undefined);
  // Blocked storage leaves the default.
  assert.equal(boot(summer, {}, true), undefined);
  // In the season it agrees with wornSkin: Christmas over any choice, unless off for this season.
  for (const date of [
    on(2026, 12, 1, 0),
    on(2026, 12, 24),
    on(2027, 1, 6, 23),
    on(2026, 11, 30, 23),
    on(2027, 1, 7, 0),
  ])
    for (const chosen of [null, 'ivory', 'midnight', 'emerald'])
      for (const off of [null, '', 'christmas-2025', 'christmas-2026']) {
        const want = wornSkin(chosen, off, date);
        assert.equal(
          boot(date, { 'odyle.skin': chosen, 'odyle.seasonSkinOff': off }),
          want === defaultSkin ? undefined : want,
          `${date} ${chosen} ${off}`,
        );
      }
  // Blocked storage in the season: its skin.
  assert.equal(boot(on(2026, 12, 24), {}, true), 'christmas');
});

test('the page loads the boot script, every tile names its skin and the browser keys are in the privacy notice', () => {
  assert.match(read('index.html'), /<script src="\.\/skin\.js"><\/script><\/head>/);
  for (const s of skins) {
    assert.ok(s.name() && s.about());
    for (const key of ['felt', 'panel', 'tab', 'accent', 'ink']) assert.match(s.swatch[key], /^#[0-9a-f]{6}$/);
    assert.match(s.theme, /^#[0-9a-f]{6}$/);
  }
  const privacy = read('docs/privacy.md');
  for (const key of ['odyle.skin', 'odyle.seasonSkinOff', 'odyle.seasonNote'])
    assert.ok(privacy.includes(`\`${key}\``), key);
});

test("the season's decorations are files of the site, which its content security policy allows", () => {
  const css = read('src/skins.css');
  assert.doesNotMatch(css, /url\(["']?data:/);
  for (const [, path] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(read('public' + path).startsWith('<svg'), path);
});
