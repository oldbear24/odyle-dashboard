import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { skins, skinOf, applySkin, defaultSkin } from '../../src/skins.js';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
// A page with the attribute and the theme-color meta, as applySkin and public/skin.js see it.
function fakeDocument() {
  const meta = { content: '#101514', setAttribute: (_, v) => (meta.content = v) };
  return { documentElement: { dataset: {} }, querySelector: () => meta, meta };
}

test('a stored skin is kept only when it is one of the skins', () => {
  assert.equal(defaultSkin, 'ivory');
  for (const s of skins) assert.equal(skinOf(s.id), s.id);
  for (const value of [null, '', 'neon', 'IVORY', '__proto__']) assert.equal(skinOf(value), 'ivory');
});

test('a skin goes on the page as its attribute and browser bar colour; ivory takes the attribute off', () => {
  const doc = fakeDocument();
  assert.equal(applySkin(doc, 'starlight'), 'starlight');
  assert.equal(doc.documentElement.dataset.skin, 'starlight');
  assert.equal(doc.meta.content, '#0a0f26');
  assert.equal(applySkin(doc, 'gone-skin'), 'ivory');
  assert.equal('skin' in doc.documentElement.dataset, false);
  assert.equal(doc.meta.content, '#101514');
});

test('every skin but ivory has its colours in skins.css and is set early by public/skin.js', () => {
  const css = read('src/skins.css');
  const styled = [...css.matchAll(/:root\[data-skin='([a-z]+)'\]/g)].map(m => m[1]);
  const others = skins.filter(s => s.id !== defaultSkin).map(s => s.id);
  assert.deepEqual(styled.sort(), [...others].sort());
  // Each dark skin turns the panels' ink light and sets every piece of the shell.
  for (const id of others) {
    const block = css.match(new RegExp(`:root\\[data-skin='${id}'\\] \\{([^}]*)\\}`))[1];
    for (const name of ['--felt', '--surface', '--parchment', '--i-scheme: dark', '--i-ink', '--tab-bg', '--tab-ink'])
      assert.ok(block.includes(name), `${id} lacks ${name}`);
  }
  // The boot script, run as the browser runs it, sets each of them and nothing else.
  const boot = read('public/skin.js');
  const run = stored => {
    const doc = fakeDocument();
    vm.runInNewContext(boot, {
      window: { localStorage: { getItem: () => stored } },
      document: doc,
    });
    return doc.documentElement.dataset.skin;
  };
  for (const id of others) assert.equal(run(id), id);
  for (const value of ['ivory', null, 'neon', '"><script>']) assert.equal(run(value), undefined);
  // Blocked storage leaves the default.
  const doc = fakeDocument();
  vm.runInNewContext(boot, {
    window: {
      get localStorage() {
        throw new Error('blocked');
      },
    },
    document: doc,
  });
  assert.equal(doc.documentElement.dataset.skin, undefined);
});

test('the page loads the boot script, every tile names its skin and the browser key is in the privacy notice', () => {
  assert.match(read('index.html'), /<script src="\.\/skin\.js"><\/script><\/head>/);
  for (const s of skins) {
    assert.ok(s.name() && s.about());
    for (const key of ['felt', 'panel', 'tab', 'accent', 'ink']) assert.match(s.swatch[key], /^#[0-9a-f]{6}$/);
    assert.match(s.theme, /^#[0-9a-f]{6}$/);
  }
  assert.ok(read('docs/privacy.md').includes('`odyle.skin`'));
});
