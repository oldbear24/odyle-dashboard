// The damage calculator's page, /calculator (src/calc): a sandbox in this browser, public, signed in
// or not. It keeps the player's characters (calc/store.js, localStorage): their own, made with a
// name, class and level, and characters loaded from the armory, at /calculator/<region>/<server>/<id>,
// whose PLAYNC profile gives the character window's first values, the gear and the skills. Each
// character's base is its character window, the values the player types from the game.
// This module loads the calculator's part, draws the page and answers its fields (data-calc-field:
// a path, see setField), buttons (data-calc-do) and forms. Results that take long (the stats'
// values, the build and party optimizers, the simulation) run after the page is drawn and are kept
// for the character they were made for.
import { t } from '../i18n.js';
import { retitle, pageTitle } from '../routes.js';
import { state, storage } from './state.js';
import { pb } from './server.js';
import { toast, download } from './ui.js';
import { onData, onChange, onSubmit } from './actions.js';
import { calcPart } from './parts.js';
import { shell } from './shell.js';
import { spread } from './heading.js';
import { go } from './router.js';
import { failure } from './session.js';

const sectionKey = 'odyle.calc.section',
  sheetKey = 'odyle.calc.sheet',
  bookmarksKey = 'odyle.armory.bookmarks';
export const calcSections = [
  'overview',
  'window',
  'stats',
  'damage',
  'boss',
  'party',
  'rotation',
  'optimizer',
  'formulas',
  'data',
];
let section = calcSections.includes(storage.getItem(sectionKey)) ? storage.getItem(sectionKey) : 'overview';
let store = null,
  shown = null, // { key }: the character on the page
  loading = ''; // '', 'loading', 'waiting' or 'failed': the armory character the path names
// The armory's profiles fetched on this visit, by sheet key: their gear and skills.
const profiles = new Map();
// The page's own state: the form open in the bar, drafts, the armory's servers and a search.
const page = {
  adding: '',
  draft: {},
  regions: null,
  results: null,
  searching: false,
  confirmDelete: false,
  bookmarks: [],
  status: '',
};
let pollTimer = 0;
// What is not kept between visits: per character, the results of long runs and form drafts.
const transient = new Map();
const uiOf = key => {
  if (!transient.has(key))
    transient.set(key, {
      weaponMode: 'avg',
      quantile: 0.5,
      samples: 10000,
      seed: 'odyle',
      simulation: null,
      objective: 'balanced',
      thresholds: {},
      optimizer: null,
      partySize: 5,
      maxSame: 2,
      partyClasses: [],
      ranking: null,
      analysis: null,
      rotationRandom: false,
      editing: '',
      draft: {},
      check: { kind: 'stat', stat: 'attack', observed: '' },
    });
  return transient.get(key);
};

const root = () => document.querySelector('[data-calc-root]');
const keep = (key, value) => {
  try {
    if (value) storage.setItem(key, value);
    else storage.removeItem(key);
  } catch {
    /* storage full or blocked */
  }
};
// The profile the character on the page works with: the armory's, else one made of its sheet
// (a character of the player's own, or one whose profile has not come yet: every skill of its class).
function profileNow() {
  const calc = calcPart.loaded(),
    sheet = store.characters[shown.key];
  const profile = profiles.get(shown.key) || null;
  return calc.profileOf(sheet, profile, !profile);
}

// The page: /calculator shows the character last open here (or the ways to add one);
// /calculator/<region>/<server>/<id> loads that character from the armory into the calculator.
export async function calcPage(path, ticket) {
  clearTimeout(pollTimer);
  const calc = await calcPart();
  if (ticket !== state.navigation) return;
  if (!store) store = calc.loadStore(storage);
  page.adding = '';
  page.confirmDelete = false;
  page.status = '';
  const parts = path.split('/').slice(2);
  if (parts.length === 3) {
    const key = parts.join('/');
    if (!calc.isSheetKey(key)) return go('/calculator', true);
    loading = store.characters[key] ? '' : 'loading';
    if (store.characters[key]) choose(key);
    else shown = null;
    calcRender();
    return loadProfile(key, path, ticket);
  }
  loading = '';
  const remembered = storage.getItem(sheetKey);
  const key = store.characters[remembered] ? remembered : Object.keys(store.characters)[0] || '';
  // A character of the armory has its own path.
  if (key && calc.sourceOf(key)) return go(calc.calcPathOf(calc.sourceOf(key)), true);
  if (key) choose(key);
  else shown = null;
  calcRender();
  if (!key) loadServers(ticket);
}
function choose(key) {
  shown = { key };
  keep(sheetKey, key);
}

// An armory character's profile: asked for again while PLAYNC is still being read. Its window
// takes PLAYNC's values where the player typed none.
async function loadProfile(key, path, ticket) {
  const calc = calcPart.loaded(),
    source = calc.sourceOf(key);
  let answer;
  try {
    answer = await pb.send(`/api/odyle/armory/${source.region}/${source.serverId}/${source.characterId}`);
  } catch (error) {
    if (ticket !== state.navigation) return;
    loading = store.characters[key] ? '' : 'failed';
    page.status = 'failed';
    draw();
    if (error?.status === 404) return toast(t(error.message));
    throw error;
  }
  if (ticket !== state.navigation) return;
  state.online = true;
  const waiting = ['queued', 'fetching', 'busy'].includes(answer.state);
  const usable = answer.profile && (!answer.partial || !waiting);
  if (usable) {
    profiles.set(key, answer.profile);
    const sheet = store.characters[key];
    if (sheet) {
      Object.assign(sheet, {
        name: sheet.name || answer.profile.name,
        class: answer.profile.class || sheet.class,
        level: answer.profile.level || sheet.level,
        server: answer.profile.server || answer.server || sheet.server,
        window: calc.windowUpdate(sheet.window, calc.windowFromProfile(answer.profile)),
      });
    } else {
      if (Object.keys(store.characters).length >= 100) {
        loading = 'failed';
        draw();
        return toast(t('The calculator keeps up to {n} characters. Delete one first.', { n: 100 }));
      }
      store.characters[key] = calc.newSheet({ ...answer.profile, server: answer.profile.server || answer.server });
      section = 'window';
    }
    choose(key);
    loading = '';
    page.status = '';
    save();
    retitle(pageTitle(path, ''));
    return draw();
  }
  if (!answer.profile && !waiting) {
    loading = store.characters[key] ? '' : 'failed';
    page.status = 'failed';
    return draw();
  }
  loading = store.characters[key] ? '' : 'waiting';
  page.status = 'waiting';
  draw();
  pollTimer = setTimeout(
    () => {
      if (ticket === state.navigation) loadProfile(key, path, ticket).catch(failure);
    },
    Math.max(2, answer.retryAfter || 5) * 1000,
  );
}
// Draws what changed: the calculator alone when it is on the page (the field typed in keeps focus).
const draw = () => (root() ? render() : calcRender());
export const stopCalc = () => clearTimeout(pollTimer);

// The armory's regions and servers, for the form that searches it.
function loadServers(ticket) {
  page.bookmarks = calcPart.loaded()?.readBookmarks(storage.getItem(bookmarksKey)) || [];
  if (page.regions) return;
  pb.send('/api/odyle/armory/servers')
    .then(answer => {
      page.regions = answer.regions || [];
      if (ticket === state.navigation) calcRender();
    })
    .catch(failure);
}

function save() {
  const calc = calcPart.loaded();
  if (calc && !calc.saveStore(storage, store)) toast(t('This browser does not let Odyle keep the calculator.'));
}

// Everything a page needs (calc/view.js calcPage reads it).
function viewModel() {
  const calc = calcPart.loaded();
  const sheet = store.characters[shown.key];
  const profile = profileNow();
  const catalog = calc.catalogOf(store, profile);
  const built = calc.modelSheet(sheet, profile, store, catalog);
  const ev = calc.evaluate(built.model, catalog);
  const sheets = Object.entries(store.characters).map(([key, s]) => ({
    key,
    name: s.name,
    class: s.class,
    level: s.level,
    server: s.server,
  }));
  return {
    key: shown.key,
    source: calc.sourceOf(shown.key),
    profile,
    sheets,
    page,
    section,
    store,
    sheet,
    catalog,
    built,
    ev,
    ui: uiOf(shown.key),
  };
}

// The whole page, in the frame; the calculator alone is drawn again on a change (render).
export function calcRender() {
  const calc = calcPart.loaded();
  if (!calc) return;
  const body = loading
    ? calc.calcLoading(loading)
    : shown && store.characters[shown.key]
      ? calc.calcPage(viewModel())
      : calc.calcStart({ page });
  shell(`<main class="dashboard calc-page" data-calc-root>${body}</main>`, 'calculator');
  if (shown && !loading) schedule(viewModel());
}

// Draws the calculator again once the event that changed it is over, so a field the reader moved to
// (Tab after typing) is the one that keeps focus.
let pending = 0;
function renderSoon() {
  if (!pending)
    pending = setTimeout(() => {
      pending = 0;
      render();
    }, 0);
}
// Draws the calculator again; the field that had focus keeps it (and its caret).
export function render() {
  clearTimeout(pending);
  pending = 0;
  const calc = calcPart.loaded(),
    el = root();
  if (!calc || !el) return;
  if (loading || !shown || !store.characters[shown.key]) return calcRender();
  const active = document.activeElement,
    focus = active && el.contains(active) ? focusKey(active) : null,
    caret = focus && typeof active.selectionStart === 'number' ? active.selectionStart : null;
  const vm = viewModel();
  el.innerHTML = spread(calc.calcPage(vm), 'calculator');
  if (focus) {
    const again = el.querySelector(focus);
    if (again) {
      again.focus();
      try {
        if (caret !== null) again.setSelectionRange(caret, caret);
        else if (again.type === 'number') {
          // A number field has no selection: as text for a moment, so the caret goes to the end.
          const end = again.value.length;
          again.type = 'text';
          again.setSelectionRange(end, end);
          again.type = 'number';
        }
      } catch {
        /* a field without a caret */
      }
    }
  }
  schedule(vm);
}
const focusKey = el =>
  el.dataset.calcField
    ? `[data-calc-field="${CSS.escape(el.dataset.calcField)}"]`
    : el.dataset.calcDo
      ? `[data-calc-do="${CSS.escape(el.dataset.calcDo)}"]${el.dataset.calcArg ? `[data-calc-arg="${CSS.escape(el.dataset.calcArg)}"]` : ''}`
      : el.dataset.calcSection
        ? `[data-calc-section="${CSS.escape(el.dataset.calcSection)}"]`
        : null;

// The analysis (marginal values, readiness, recommendations) for the overview and the optimizer:
// worked out after the page is drawn, once per sheet.
let analysisTimer = 0;
function schedule(vm) {
  if (!['overview', 'optimizer', 'boss'].includes(section)) return;
  const calc = calcPart.loaded(),
    ui = vm.ui;
  const signature = JSON.stringify([vm.built.model, store.config, store.custom]);
  if (ui.analysis?.signature === signature) return;
  clearTimeout(analysisTimer);
  const key = shown.key;
  analysisTimer = setTimeout(() => {
    if (!shown || shown.key !== key) return;
    const catalog = calc.catalogOf(store, profileNow());
    const model = calc.modelSheet(store.characters[key], profileNow(), store, catalog).model;
    try {
      ui.analysis = {
        signature,
        marginal: calc.marginalValues(model, catalog),
        readiness: calc.readiness(model, catalog),
        score: calc.score(model, catalog),
      };
    } catch (error) {
      ui.analysis = { signature, error: String(error?.message || error) };
    }
    render();
  }, 60);
}

// A field's new value into the sheet, the store or the page's drafts. Paths:
//   sit.<key>              the situation (pvp, boss, species as checkboxes; position)
//   win.<stat>             a value of the character window, typed from the game
//   sheet.name|class|level the character's name (and for one of the player's own, class and level)
//   change.<stat>          the active loadout's own change of a stat
//   loadout.name           the active loadout's name
//   pick.<what>            sheet (the character on the page), loadout, compare, boss, difficulty, skill
//   boss.<stat>            the reader's value of the boss's stat
//   skill.<id>.<field>     a change to a skill's value
//   member.<id>.class      a party member's class
//   buff.<member>.<id>     a party member's buff on or off
//   party.uptimeMode, party.rules.<rule>
//   own.<id>, cons.<id>    the character's own buff, a consumable on or off
//   rot.<i>.<field>, rot.seconds, rot.resource.<field>
//   swap.<slot>.name, swap.<slot>.<i>.stat|value   an item a loadout swaps in
//   cfg.variant.<formula>, cfg.param.<formula>.<name>, cfg.stack.<modifier>
//   ui.<key>, ui.thresholds.<stat>, draft.<field>, check.<field>
function setField(el) {
  const calc = calcPart.loaded();
  if (!calc || !shown || !store.characters[shown.key]) return;
  const sheet = store.characters[shown.key],
    ui = uiOf(shown.key);
  if (el.validity?.badInput) return;
  if (el.dataset.calcField === 'pick.sheet') return pickSheet(el.value);
  const path = el.dataset.calcField.split('.');
  const value = readValue(el);
  const loadout = calc.loadoutOf(sheet);
  const [head, a, b, c] = path;
  // Ids of skills hold dots (gladiator.keen-strike), and any may: the id is all between its path's ends.
  const idFrom = (from, to) => path.slice(from, to).join('.');
  switch (head) {
    case 'sit':
      sheet.situation[a] = value;
      break;
    case 'win':
      setWindow(sheet, a, value);
      break;
    case 'sheet':
      if (a === 'name') sheet.name = String(value || '').slice(0, 40);
      else if (a === 'class' && !calc.sourceOf(shown.key) && calc.classNames.includes(value)) sheet.class = value;
      else if (a === 'level' && !calc.sourceOf(shown.key) && value !== '')
        sheet.level = Math.max(1, Math.min(99, Math.round(Number(value)) || 1));
      break;
    case 'change': {
      loadout.changes = loadout.changes.filter(x => !(x.stat === a && x.note === 'manual'));
      if (value) loadout.changes.push({ stat: a, value, note: 'manual' });
      break;
    }
    case 'loadout':
      loadout.name = String(value || '').slice(0, 80) || loadout.name;
      break;
    case 'pick':
      pick(sheet, a, value);
      break;
    case 'boss':
      if (!sheet.boss) break;
      if (value === '' || value === null) delete sheet.boss.overrides[a];
      else sheet.boss.overrides[a] = value;
      break;
    case 'skill': {
      setSkill(sheet, idFrom(1, -1), path.at(-1), value);
      break;
    }
    case 'member': {
      const m = sheet.party.members.find(x => x.id === a);
      if (m && b === 'class') {
        m.class = value;
        m.buffs = calc.partyBuffsOf(calc.catalogOf(store, profileNow()), value).map(x => x.id);
      }
      break;
    }
    case 'buff': {
      const m = sheet.party.members.find(x => x.id === a);
      const id = idFrom(2);
      if (m) m.buffs = value ? [...new Set([...m.buffs, id])] : m.buffs.filter(x => x !== id);
      break;
    }
    case 'party':
      if (a === 'rules') sheet.party.rules[b] = value;
      else if (a === 'uptimeMode') sheet.party.uptimeMode = value;
      break;
    case 'own':
    case 'cons': {
      const list = head === 'own' ? 'own' : 'consumables',
        id = idFrom(1);
      sheet[list] = value ? [...new Set([...sheet[list], id])] : sheet[list].filter(x => x !== id);
      break;
    }
    case 'rot':
      setRotation(sheet, a, b, c, value);
      break;
    case 'swap':
      setSwap(loadout, a, b, c, value);
      break;
    case 'cfg':
      setConfig(a, b, c, value);
      break;
    case 'ui':
      if (a === 'thresholds') ui.thresholds[b] = value;
      else if (a === 'partyClass') {
        const all = calc.classNames,
          now = ui.partyClasses.length ? ui.partyClasses : all;
        ui.partyClasses = value ? [...new Set([...now, b])] : now.filter(x => x !== b);
        if (ui.partyClasses.length === all.length) ui.partyClasses = [];
      } else ui[a] = value;
      return renderSoon();
    case 'draft':
      ui.draft[a] = value;
      return;
    case 'check':
      ui.check[a] = value;
      return renderSoon();
    default:
      return;
  }
  save();
  renderSoon();
}
function readValue(el) {
  if (el.dataset.calcBool !== undefined) return el.checked;
  if (el.type === 'number') {
    if (el.value === '') return '';
    const n = Number(el.value);
    if (!Number.isFinite(n)) return '';
    return el.dataset.calcPercent !== undefined ? Math.round((n / 100) * 1e9) / 1e9 : n;
  }
  return el.value;
}
// A value of the character window: typed, it replaces PLAYNC's; emptied, PLAYNC's comes back (for
// a character of the armory whose profile is here).
function setWindow(sheet, stat, value) {
  const calc = calcPart.loaded();
  if (!calc.isWindowKey(stat)) return;
  const w = sheet.window;
  w.typed = w.typed.filter(k => k !== stat);
  if (value === '' || value === null) {
    const profile = profiles.get(shown.key);
    const plaync = profile ? calc.windowFromProfile(profile)[stat] : undefined;
    if (plaync === undefined) delete w.values[stat];
    else w.values[stat] = plaync;
    return;
  }
  w.values[stat] = value;
  w.typed.push(stat);
}
// Another character on the page: one of the armory at its own path.
function pickSheet(key) {
  const calc = calcPart.loaded();
  if (!store.characters[key]) return;
  page.adding = '';
  page.confirmDelete = false;
  page.status = '';
  const source = calc.sourceOf(key);
  if (source) return go(calc.calcPathOf(source));
  choose(key);
  if (state.shown !== '/calculator') return go('/calculator');
  calcRender();
}
function pick(sheet, what, value) {
  const calc = calcPart.loaded();
  if (what === 'loadout') sheet.active = value;
  else if (what === 'compare') sheet.compare = value;
  else if (what === 'skill') sheet.skill = value;
  else if (what === 'boss') {
    const boss = value ? calc.bossOf(calc.catalogOf(store, profileNow()), value) : null;
    sheet.boss = boss ? { id: boss.id, difficulty: boss.difficulties.at(-1)?.id || '', overrides: {} } : null;
  } else if (what === 'difficulty' && sheet.boss) sheet.boss.difficulty = value;
}
function setRotation(sheet, a, b, c, value) {
  if (a === 'seconds') sheet.rotation.seconds = Math.max(5, Math.min(3600, Number(value) || 60));
  else if (a === 'resource') {
    sheet.rotation.resource ||= { max: 0, start: 0, regen: 0 };
    sheet.rotation.resource[b] = Number(value) || 0;
    if (!sheet.rotation.resource.max && !sheet.rotation.resource.regen) sheet.rotation.resource = null;
  } else {
    const s = sheet.rotation.skills[Number(a)];
    if (!s) return;
    if (b === 'enabled') s.enabled = value;
    else if (b === 'buff') s.buff = value;
    else if (s.source === 'own') s[b] = value;
    else setSkill(sheet, s.id, b, value);
  }
}
// The reader's own value of a skill, kept within what the store reads back; emptied, the database's.
function setSkill(sheet, id, field, value) {
  const edits = (sheet.skillEdits[id] ||= {});
  if (value === '' || value === null) delete edits[field];
  else edits[field] = calcPart.loaded().cleanSkill({ id, [field]: value })?.[field];
  if (!Object.keys(edits).length) delete sheet.skillEdits[id];
}
function setSwap(loadout, slot, b, c, value) {
  const swap = loadout.items.find(x => x.slot === slot);
  if (!swap) return;
  if (b === 'name') swap.name = String(value || '').slice(0, 80);
  else if (swap.lines[Number(b)]) swap.lines[Number(b)][c] = c === 'value' ? Number(value) || 0 : value;
}
function setConfig(a, b, c, value) {
  store.config ||= { variants: {}, params: {}, stacking: {} };
  if (a === 'variant') store.config.variants[b] = value;
  else if (a === 'param') {
    store.config.params[b] ||= {};
    if (value === '' || value === null) delete store.config.params[b][c];
    else store.config.params[b][c] = value;
  } else if (a === 'stack') store.config.stacking[b] = value;
}

const newId = prefix => `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

// The buttons (data-calc-do, data-calc-arg).
const actions = {
  'loadout-new': sheet => {
    if (sheet.loadouts.length >= 20) return toast(t('You can keep up to {n} loadouts.', { n: 20 }));
    const id = newId('l');
    sheet.loadouts.push({
      id,
      name: t('Loadout {n}', { n: sheet.loadouts.length + 1 }),
      changes: [],
      overrides: {},
      items: [],
    });
    sheet.active = id;
  },
  'loadout-copy': sheet => {
    if (sheet.loadouts.length >= 20) return toast(t('You can keep up to {n} loadouts.', { n: 20 }));
    const from = calcPart.loaded().loadoutOf(sheet);
    const id = newId('l');
    sheet.loadouts.push({ ...structuredClone(from), id, name: t('{name} (copy)', { name: from.name }) });
    sheet.active = id;
  },
  'loadout-delete': sheet => {
    if (sheet.loadouts.length <= 1) return toast(t('A character keeps at least one loadout.'));
    sheet.loadouts = sheet.loadouts.filter(l => l.id !== sheet.active);
    if (sheet.compare && !sheet.loadouts.some(l => l.id === sheet.compare)) sheet.compare = '';
    sheet.active = sheet.loadouts[0].id;
  },
  'change-clear': (sheet, arg) => {
    const l = calcPart.loaded().loadoutOf(sheet);
    l.changes = l.changes.filter(x => x.stat !== arg);
  },
  'window-update': () => {
    const source = calcPart.loaded().sourceOf(shown.key);
    if (!source) return;
    page.status = 'loading';
    loadProfile(shown.key, state.shown, state.navigation).catch(failure);
  },
  'window-clear': sheet => {
    const calc = calcPart.loaded(),
      profile = profiles.get(shown.key);
    if (!calc.sourceOf(shown.key)) sheet.window = { values: {}, typed: [] };
    else if (profile) sheet.window = calc.windowUpdate({ values: {}, typed: [] }, calc.windowFromProfile(profile));
    else return toast(t('Wait until the character has loaded from the armory.'));
  },
  'add-own': () => {
    page.adding = page.adding === 'own' ? '' : 'own';
    page.confirmDelete = false;
  },
  'add-armory': () => {
    page.adding = page.adding === 'armory' ? '' : 'armory';
    page.confirmDelete = false;
    if (page.adding) loadServers(state.navigation);
  },
  'sheet-delete-ask': () => {
    page.confirmDelete = true;
  },
  'sheet-keep': () => {
    page.confirmDelete = false;
  },
  'sheet-delete': () => {
    delete store.characters[shown.key];
    transient.delete(shown.key);
    profiles.delete(shown.key);
    page.confirmDelete = false;
    keep(sheetKey, '');
    shown = null;
    save();
    return go('/calculator', true);
  },
  'swap-start': (sheet, slot) => {
    const calc = calcPart.loaded(),
      l = calc.loadoutOf(sheet);
    if (l.items.some(x => x.slot === slot)) return;
    const worn = (profileNow().gear || []).find(g => g.slot === slot);
    l.items.push({ slot, name: worn?.name || '', lines: calc.itemLines(worn) });
  },
  'swap-remove': (sheet, slot) => {
    const l = calcPart.loaded().loadoutOf(sheet);
    l.items = l.items.filter(x => x.slot !== slot);
  },
  'swap-line-add': (sheet, slot) => {
    const swap = calcPart
      .loaded()
      .loadoutOf(sheet)
      .items.find(x => x.slot === slot);
    if (swap && swap.lines.length < 30) swap.lines.push({ stat: 'attack', value: 0 });
  },
  'swap-line-remove': (sheet, arg) => {
    const [slot, i] = arg.split(':');
    const swap = calcPart
      .loaded()
      .loadoutOf(sheet)
      .items.find(x => x.slot === slot);
    if (swap) swap.lines.splice(Number(i), 1);
  },
  'boss-pick': (sheet, id) => pick(sheet, 'boss', sheet.boss?.id === id ? '' : id),
  'boss-clear': (sheet, stat) => {
    if (sheet.boss) delete sheet.boss.overrides[stat];
  },
  'skill-reset': (sheet, id) => {
    delete sheet.skillEdits[id];
  },
  'member-add': sheet => {
    if (sheet.party.members.length >= 9)
      return toast(t('A party in the calculator has up to 10 members, you included.'));
    const calc = calcPart.loaded(),
      cls = 'Chanter';
    sheet.party.members.push({
      id: newId('m'),
      class: cls,
      buffs: calc.partyBuffsOf(calc.catalogOf(store, profileNow()), cls).map(b => b.id),
    });
  },
  'member-remove': (sheet, id) => {
    sheet.party.members = sheet.party.members.filter(m => m.id !== id);
  },
  'party-save': sheet => {
    const name =
      String(uiOf(shown.key).draft.partyName || '').trim() || t('Party {n}', { n: sheet.party.saved.length + 1 });
    sheet.party.saved = [
      ...sheet.party.saved.filter(p => p.name !== name),
      { name, classes: sheet.party.members.map(m => m.class) },
    ].slice(-20);
  },
  'party-load': (sheet, i) => {
    const calc = calcPart.loaded(),
      saved = sheet.party.saved[Number(i)];
    if (!saved) return;
    sheet.party.members = saved.classes.map(cls => ({
      id: newId('m'),
      class: cls,
      buffs: calc.partyBuffsOf(calc.catalogOf(store, profileNow()), cls).map(b => b.id),
    }));
  },
  'party-forget': (sheet, i) => {
    sheet.party.saved.splice(Number(i), 1);
  },
  'party-rank': () => runLater('ranking'),
  'party-apply': (sheet, i) => {
    const calc = calcPart.loaded(),
      found = uiOf(shown.key).ranking?.compositions?.[Number(i)];
    if (!found) return;
    sheet.party.members = found.classes.map(cls => ({
      id: newId('m'),
      class: cls,
      buffs: calc.partyBuffsOf(calc.catalogOf(store, profileNow()), cls).map(b => b.id),
    }));
  },
  'rot-add': (sheet, id) => {
    if (sheet.rotation.skills.length >= 40) return;
    const calc = calcPart.loaded();
    const skills = calc.modelSheet(sheet, profileNow(), store, calc.catalogOf(store, profileNow())).skills;
    const s = skills.find(x => x.id === (id || uiOf(shown.key).draft.rotationSkill)) || skills[0];
    if (!s) return toast(t('This character lists no active skills to add.'));
    sheet.rotation.skills.push({
      id: s.id,
      name: s.name,
      enabled: true,
      priority: sheet.rotation.skills.length,
      buff: '',
      source: 'character',
    });
  },
  'rot-own': sheet => {
    if (sheet.rotation.skills.length >= 40) return;
    sheet.rotation.skills.push({
      ...calcPart.loaded().unknownSkill(),
      id: newId('s'),
      name: t('Own skill'),
      enabled: true,
      priority: sheet.rotation.skills.length,
      buff: '',
      source: 'own',
    });
  },
  'rot-equipped': sheet => {
    const calc = calcPart.loaded();
    const skills = calc
      .modelSheet(sheet, profileNow(), store, calc.catalogOf(store, profileNow()))
      .skills.filter(s => s.equipped);
    sheet.rotation.skills = skills
      .slice(0, 12)
      .map((s, i) => ({ id: s.id, name: s.name, enabled: true, priority: i, buff: '', source: 'character' }));
  },
  'rot-remove': (sheet, i) => {
    sheet.rotation.skills.splice(Number(i), 1);
    sheet.rotation.skills.forEach((s, n) => (s.priority = n));
  },
  'rot-up': (sheet, i) => move(sheet.rotation.skills, Number(i), -1),
  'rot-down': (sheet, i) => move(sheet.rotation.skills, Number(i), 1),
  'rot-length': (sheet, s) => {
    sheet.rotation.seconds = Number(s) || 60;
  },
  'sim-run': () => runSimulation(),
  'opt-run': () => runLater('optimizer'),
  'opt-apply': sheet => {
    const result = uiOf(shown.key).optimizer;
    if (!result?.picks?.length) return;
    const l = calcPart.loaded().loadoutOf(sheet);
    for (const p of result.picks)
      l.changes.push({ stat: p.option.stat, value: p.option.value, note: `optimizer:${p.slot}` });
    if (result.free)
      for (const f of result.free) l.changes.push({ stat: f.stat, value: -f.value, note: `optimizer:${f.slot}` });
    uiOf(shown.key).optimizer = null;
    toast(t('The picks are in the loadout {name}.', { name: l.name }));
  },
  'cfg-reset': () => {
    store.config = null;
  },
  'cfg-reset-one': (sheet, id) => {
    if (!store.config) return;
    delete store.config.variants[id];
    delete store.config.params[id];
  },
  'export-all': () => download(calcPart.loaded().exportStore(store), 'odyle-calculator.json', 'application/json'),
  'export-char': () =>
    download(
      calcPart.loaded().exportStore(store, shown.key),
      `odyle-calculator-${store.characters[shown.key]?.name || 'character'}.json`,
      'application/json',
    ),
  'import-pick': () => root()?.querySelector('[data-calc-file]')?.click(),
  'custom-add': (sheet, kind) => addCustom(kind),
  'custom-remove': (sheet, arg) => {
    const [kind, id] = arg.split(':');
    if (store.custom[kind]) store.custom[kind] = store.custom[kind].filter(x => x.id !== id);
  },
  'check-add': sheet => {
    const ui = uiOf(shown.key),
      vm = viewModel();
    const observed = Number(ui.check.observed);
    if (!Number.isFinite(observed) || ui.check.observed === '') return toast(t('Enter the value the game shows.'));
    const computed = calcPart.loaded().checkValue(vm, ui.check);
    sheet.checks.push({
      at: new Date().toISOString(),
      label: calcPart.loaded().checkLabel(vm, ui.check),
      kind: ui.check.kind,
      observed,
      computed,
      note: String(ui.check.note || '').slice(0, 300),
    });
    ui.check.observed = '';
  },
  'check-remove': (sheet, i) => {
    sheet.checks.splice(Number(i), 1);
  },
  'sheet-reset': sheet => {
    const calc = calcPart.loaded(),
      profile = profiles.get(shown.key);
    const fresh = profile
      ? calc.newSheet({ ...profile, server: profile.server || sheet.server })
      : { ...calc.ownSheet({ name: sheet.name, cls: sheet.class, level: sheet.level }), server: sheet.server };
    store.characters[shown.key] = { ...fresh, window: sheet.window };
    transient.delete(shown.key);
  },
};
function move(list, i, by) {
  const j = i + by;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((s, n) => (s.priority = n));
}
function addCustom(kind) {
  const ui = uiOf(shown.key),
    d = ui.draft,
    calc = calcPart.loaded();
  const name = String(d[kind + 'Name'] || '').trim();
  if (!name) return toast(t('Give it a name first.'));
  const id = newId(kind.slice(0, 1));
  const effect = {
    stat: d[kind + 'Stat'] || (kind === 'consumables' ? 'attack' : 'damageBoost'),
    value: Number(d[kind + 'Value']) || 0,
  };
  if (calc.isPercent(effect.stat)) effect.value /= 100;
  const list = store.custom[kind];
  if (list.length >= 200) return toast(t('You can keep up to {n} of these.', { n: 200 }));
  if (kind === 'buffs')
    list.push(
      calc.cleanBuff({
        id,
        skill: name,
        class: d.buffsClass || '',
        target: d.buffsTarget || 'party',
        effects: [{ ...effect, appliesTo: d.buffsTarget === 'enemy' ? 'enemy' : 'player' }],
        durationSeconds: Number(d.buffsDuration) || 0,
        cooldownSeconds: Number(d.buffsCooldown) || 0,
        stackCategory: d.buffsCategory || '',
      }),
    );
  else if (kind === 'consumables') list.push(calc.cleanConsumable({ id, name, effects: [effect] }));
  else if (kind === 'skills')
    list.push(
      calc.cleanSkill({
        id,
        name,
        class: profileNow().class || '',
        coefficient: Number(d.skillsCoefficient) || 1,
        hits: Number(d.skillsHits) || 1,
        animationSeconds: Number(d.skillsAnimation) || 1,
        cooldownSeconds: Number(d.skillsCooldown) || 0,
      }),
    );
  else if (kind === 'bosses') list.push(calc.cleanBoss({ id, name, stats: {} }));
  for (const k of Object.keys(d)) if (k.startsWith(kind)) delete d[k];
}

// Long runs: the party ranking and the build optimizer, drawn once done.
function runLater(what) {
  const calc = calcPart.loaded(),
    key = shown.key,
    ui = uiOf(key);
  ui[what] = { running: true };
  render();
  setTimeout(() => {
    if (!shown || shown.key !== key) return;
    const vm = viewModel();
    try {
      ui[what] = what === 'ranking' ? calc.partyRanking(vm) : calc.buildOptimizer(vm);
    } catch (error) {
      ui[what] = { error: String(error?.message || error) };
    }
    render();
  }, 30);
}

// The simulation (spec 24) in slices of 20,000 casts, so the page keeps answering; its progress shows.
function runSimulation() {
  const calc = calcPart.loaded(),
    key = shown.key,
    ui = uiOf(key);
  const vm = viewModel();
  const n = [1000, 10000, 100000, 1000000].includes(Number(ui.samples)) ? Number(ui.samples) : 10000;
  const ctx = vm.ev.ctx;
  const random = calc.rng(ui.seed || 'odyle'),
    samples = new Float64Array(n),
    counts = calc.emptyCounts();
  let done = 0;
  ui.simulation = { running: true, done: 0, n };
  render();
  const step = () => {
    if (!shown || shown.key !== key || ui.simulation?.n !== n) return;
    const to = Math.min(n, done + 20000);
    calc.simulateStep(ctx, random, samples, done, to, counts);
    done = to;
    if (done < n) {
      ui.simulation = { running: true, done, n };
      const bar = root()?.querySelector('[data-calc-progress]');
      if (bar) bar.value = done / n;
      return setTimeout(step, 0);
    }
    ui.simulation = { ...calc.summarize(samples, counts), seed: ui.seed, expected: calc.expected(ctx).perCast };
    render();
  };
  setTimeout(step, 0);
}

onData({
  calcSection: el => {
    section = calcSections.includes(el.dataset.calcSection) ? el.dataset.calcSection : 'overview';
    try {
      storage.setItem(sectionKey, section);
    } catch {
      /* storage full or blocked */
    }
    render();
    root()?.querySelector(`[data-calc-section="${section}"]`)?.focus();
  },
  calcDo: async el => {
    const run = actions[el.dataset.calcDo];
    if (!run || !shown || !store.characters[shown.key]) return;
    // What the store holds before and after (an action may put a new sheet in the old one's place).
    const kept = () =>
      JSON.stringify(shown && store.characters[shown.key]) +
      JSON.stringify(store.config) +
      JSON.stringify(store.custom);
    const before = kept();
    await run(store.characters[shown.key], el.dataset.calcArg || '');
    if (kept() !== before) save();
    renderSoon();
  },
});
onChange({
  calcField: el => setField(el),
  calcFile: async el => {
    const file = el.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) return toast(t('That file is too large for a calculator export.'));
    try {
      store = calcPart.loaded().importStore(store, await file.text());
      if (shown && !store.characters[shown.key]) shown = null;
      save();
      toast(t('Imported.'));
    } catch (error) {
      toast(
        t(
          error?.message === 'This file is no calculator export of Odyle.'
            ? error.message
            : 'That file could not be read.',
        ),
      );
    }
    el.value = '';
    calcRender();
  },
  // The armory search's region: its servers in the list beside it.
  calcRegion: el => {
    const form = el.closest('form');
    page.draft = { ...page.draft, region: el.value, server: '', q: form?.elements.name?.value || '' };
    calcRender();
    root()?.querySelector('[data-calc-region]')?.focus();
  },
});
// The forms that add a character: one of the player's own, and the armory's search.
onSubmit({
  'calc-new': (form, data) => {
    const calc = calcPart.loaded();
    if (!calc || !store) return;
    if (Object.keys(store.characters).length >= 100)
      return toast(t('The calculator keeps up to {n} characters. Delete one first.', { n: 100 }));
    const name = String(data.name || '').trim();
    if (!name) return toast(t('Give it a name first.'));
    const cls = calc.classNames.includes(data.class) ? data.class : calc.classNames[0];
    const key = calc.ownKey();
    store.characters[key] = calc.ownSheet({ name, cls, level: Number(data.level) || 1 });
    page.adding = '';
    page.draft = {};
    section = 'window';
    keep(sectionKey, section);
    save();
    choose(key);
    if (state.shown !== '/calculator') return go('/calculator');
    calcRender();
    root()?.querySelector('[data-calc-field^="win."]')?.focus();
  },
  'calc-find': async (form, data) => {
    const q = String(data.name || '').trim();
    if (q.length < 2) return;
    page.draft = { ...page.draft, q, region: data.region, server: data.server || '' };
    page.searching = true;
    calcRender();
    const ticket = state.navigation;
    try {
      const answer = await pb.send('/api/odyle/armory/search', {
        query: data.server ? { q, server: data.server, region: data.region } : { q, region: data.region },
      });
      if (ticket !== state.navigation) return;
      state.online = true;
      page.results = answer.results || [];
    } finally {
      page.searching = false;
      if (ticket === state.navigation) calcRender();
    }
    root()?.querySelector('.calc-found a')?.focus();
  },
});
// Typing in a number field updates the results as it goes (the change event comes on leaving it).
let typing = 0;
document.addEventListener('input', event => {
  const el = event.target;
  if (!el?.dataset?.calcField || el.type === 'checkbox' || el.tagName === 'SELECT' || el.validity?.badInput) return;
  if (el.dataset.calcField.startsWith('draft.')) return setField(el);
  clearTimeout(typing);
  typing = setTimeout(() => {
    if (el.isConnected) setField(el);
  }, 350);
});
