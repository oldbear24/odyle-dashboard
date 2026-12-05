// The damage calculator on an armory profile's Damage tab (src/calc): a sandbox in this browser.
// The armory draws the tab's frame (armory.js damageTab); this module loads the calculator's part,
// keeps the reader's store (calc/store.js, localStorage), draws the calculator into the frame and
// answers its fields (data-calc-field: a path, see setField) and buttons (data-calc-do).
// Results that take long (the stats' values, the build and party optimizers, the simulation) run
// after the page is drawn and are kept for the sheet they were made for.
import { t } from '../i18n.js';
import { storage } from './state.js';
import { toast, download } from './ui.js';
import { onData, onChange } from './actions.js';
import { calcPart } from './parts.js';

const sectionKey = 'odyle.calc.section';
export const calcSections = [
  'overview',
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
  shown = null; // { answer, key }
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

// Draws the calculator into the Damage tab of the profile on screen (answer: the armory's answer).
export async function calcMount(answer) {
  const calc = await calcPart();
  const el = root();
  if (!el || !answer?.profile) return;
  if (!store) store = calc.loadStore(storage);
  const key = calc.keyOf(answer);
  if (!store.characters[key]) store.characters[key] = calc.newSheet(answer.profile);
  shown = { answer, key };
  render();
}
export const calcShown = () => Boolean(shown && root());

function save() {
  const calc = calcPart.loaded();
  if (calc && !calc.saveStore(storage, store)) toast(t('This browser does not let Odyle keep the calculator.'));
}

// Everything a page needs (calc/view.js calcPage reads it).
function viewModel() {
  const calc = calcPart.loaded();
  const sheet = store.characters[shown.key];
  const catalog = calc.catalogOf(store, shown.answer.profile);
  const built = calc.modelSheet(sheet, shown.answer.profile, store, catalog);
  const ev = calc.evaluate(built.model, catalog);
  return { answer: shown.answer, key: shown.key, section, store, sheet, catalog, built, ev, ui: uiOf(shown.key) };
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
  if (!calc || !el || !shown) return;
  const active = document.activeElement,
    focus = active && el.contains(active) ? focusKey(active) : null,
    caret = focus && typeof active.selectionStart === 'number' ? active.selectionStart : null;
  const vm = viewModel();
  el.innerHTML = calc.calcPage(vm);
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
    const catalog = calc.catalogOf(store, shown.answer.profile);
    const model = calc.modelSheet(store.characters[key], shown.answer.profile, store, catalog).model;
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
//   change.<stat>          the active loadout's own change of a stat
//   override.<stat>        the active loadout's in-game value of a stat
//   loadout.name           the active loadout's name
//   pick.<what>            loadout, compare, boss, difficulty, skill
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
  if (!calc || !shown) return;
  const sheet = store.characters[shown.key],
    ui = uiOf(shown.key);
  if (el.validity?.badInput) return;
  const path = el.dataset.calcField.split('.');
  const value = readValue(el);
  const loadout = calc.loadoutOf(sheet);
  const [head, a, b, c] = path;
  switch (head) {
    case 'sit':
      sheet.situation[a] = value;
      break;
    case 'change': {
      loadout.changes = loadout.changes.filter(x => !(x.stat === a && x.note === 'manual'));
      if (value) loadout.changes.push({ stat: a, value, note: 'manual' });
      break;
    }
    case 'override':
      if (value === '' || value === null) delete loadout.overrides[a];
      else loadout.overrides[a] = value;
      break;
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
      const edits = (sheet.skillEdits[a] ||= {});
      if (value === '' || value === null) delete edits[b];
      else edits[b] = value;
      break;
    }
    case 'member': {
      const m = sheet.party.members.find(x => x.id === a);
      if (m && b === 'class') {
        m.class = value;
        m.buffs = calc.partyBuffsOf(calc.catalogOf(store, shown.answer.profile), value).map(x => x.id);
      }
      break;
    }
    case 'buff': {
      const m = sheet.party.members.find(x => x.id === a);
      if (m) m.buffs = value ? [...new Set([...m.buffs, b])] : m.buffs.filter(x => x !== b);
      break;
    }
    case 'party':
      if (a === 'rules') sheet.party.rules[b] = value;
      else if (a === 'uptimeMode') sheet.party.uptimeMode = value;
      break;
    case 'own':
      sheet.own = value ? [...new Set([...sheet.own, a])] : sheet.own.filter(x => x !== a);
      break;
    case 'cons':
      sheet.consumables = value ? [...new Set([...sheet.consumables, a])] : sheet.consumables.filter(x => x !== a);
      break;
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
function pick(sheet, what, value) {
  const calc = calcPart.loaded();
  if (what === 'loadout') sheet.active = value;
  else if (what === 'compare') sheet.compare = value;
  else if (what === 'skill') sheet.skill = value;
  else if (what === 'boss') {
    const boss = value ? calc.bossOf(calc.catalogOf(store, shown.answer.profile), value) : null;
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
    else (sheet.skillEdits[s.id] ||= {})[b] = value;
  }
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
    delete l.overrides[arg];
  },
  'swap-start': (sheet, slot) => {
    const calc = calcPart.loaded(),
      l = calc.loadoutOf(sheet);
    if (l.items.some(x => x.slot === slot)) return;
    const worn = (shown.answer.profile.gear || []).find(g => g.slot === slot);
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
      buffs: calc.partyBuffsOf(calc.catalogOf(store, shown.answer.profile), cls).map(b => b.id),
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
      buffs: calc.partyBuffsOf(calc.catalogOf(store, shown.answer.profile), cls).map(b => b.id),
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
      buffs: calc.partyBuffsOf(calc.catalogOf(store, shown.answer.profile), cls).map(b => b.id),
    }));
  },
  'rot-add': (sheet, id) => {
    if (sheet.rotation.skills.length >= 40) return;
    const calc = calcPart.loaded();
    const skills = calc.modelSheet(
      sheet,
      shown.answer.profile,
      store,
      calc.catalogOf(store, shown.answer.profile),
    ).skills;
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
      .modelSheet(sheet, shown.answer.profile, store, calc.catalogOf(store, shown.answer.profile))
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
      `odyle-calculator-${shown.answer.profile.name || 'character'}.json`,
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
  'sheet-reset': () => {
    store.characters[shown.key] = calcPart.loaded().newSheet(shown.answer.profile);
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
        class: shown.answer.profile.class || '',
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
    if (!run || !shown) return;
    const sheet = store.characters[shown.key];
    const before = JSON.stringify(sheet) + JSON.stringify(store.config) + JSON.stringify(store.custom);
    await run(sheet, el.dataset.calcArg || '');
    if (JSON.stringify(sheet) + JSON.stringify(store.config) + JSON.stringify(store.custom) !== before) save();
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
      if (shown && !store.characters[shown.key])
        store.characters[shown.key] = calcPart.loaded().newSheet(shown.answer.profile);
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
    render();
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
