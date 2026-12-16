// The damage calculator's page (/calculator): the player's characters (their own, or loaded from
// the armory), the bar that sets what every section works with (loadout, boss, skill, situation),
// the headline numbers, the sections' tabs and the section open. Pure functions of the view model
// app/calc.js builds; HTML strings.
import { t, locale } from '../i18n.js';
import { icon } from '../icons.js';
import { link } from '../routes.js';
import { serverOptions, regionNames } from '../armory.js';
import { classNames } from './data/classes.js';
import { dataPatch } from './data/skills.js';
import { windowSection } from './viewwindow.js';
import {
  esc,
  fmt,
  pctText,
  selectField,
  checkField,
  badge,
  status,
  statLabel,
  signedPct,
  panel,
  loadoutName,
  stepName,
  numberField,
  actionButton,
} from './viewkit.js';
import { difficultyOf } from './catalog.js';
import { statsSection } from './viewstats.js';
import { damageSection } from './viewdamage.js';
import { bossSection } from './viewboss.js';
import { partySection } from './viewparty.js';
import { rotationSection } from './viewrotation.js';
import { optimizerSection } from './viewoptimizer.js';
import { formulasSection } from './viewformulas.js';
import { dataSection } from './viewdata.js';
import { rotationOf } from './model.js';

const sectionNames = () => ({
  overview: t('Overview'),
  window: t('Character window'),
  stats: t('Stats & gear'),
  damage: t('Damage'),
  boss: t('Bosses'),
  party: t('Party'),
  rotation: t('Rotation'),
  optimizer: t('Optimizer'),
  formulas: t('Formulas'),
  data: t('Data'),
});

function contextBar(vm) {
  const { sheet, catalog, built } = vm;
  const loadouts = sheet.loadouts.map(l => [l.id, loadoutName(l)]);
  const bosses = [['', t('No boss (no enemy stats)')], ...catalog.bosses.map(b => [b.id, b.name])];
  const boss = built.boss;
  const difficulties = boss ? boss.difficulties.map(d => [d.id, d.name || d.id]) : [];
  const skills = built.skills.map(s => [s.id, `${s.name}${s.confidence === 'UNKNOWN' && !s.edited ? ' *' : ''}`]);
  const position = [
    ['back', t('From behind')],
    ['front', t('From the front')],
    ['side', t('From the side')],
  ];
  return `<div class="calc-context ivory" role="group" aria-label="${esc(t('What the calculator works with'))}">
<label><span>${t('Loadout')}</span>${selectField('pick.loadout', sheet.active, loadouts, t('Loadout'))}</label>
<label><span>${t('Boss')}</span>${selectField('pick.boss', sheet.boss?.id || '', bosses, t('Boss'))}</label>
${boss && difficulties.length > 1 ? `<label><span>${t('Difficulty')}</span>${selectField('pick.difficulty', sheet.boss.difficulty, difficulties, t('Difficulty'))}</label>` : ''}
<label><span>${t('Skill')}</span>${skills.length ? selectField('pick.skill', built.skill?.id || '', skills, t('Skill')) : `<em>${t('No active skill')}</em>`}</label>
<label><span>${t('Position')}</span>${selectField('sit.position', sheet.situation.position, position, t('Position'))}</label>
<div class="calc-context-checks">${checkField('sit.pvp', sheet.situation.pvp, t('PvP'))}${checkField('sit.boss', sheet.situation.boss, t('Boss target'))}${checkField('sit.species', sheet.situation.species, t('Species bonus applies'))}</div>
</div>`;
}

function headline(vm) {
  const { ev, built, sheet, catalog } = vm;
  const fight = rotationOf(built.model, catalog);
  const d = ev.damage;
  const boss = built.boss,
    difficulty = boss ? difficultyOf(boss, sheet.boss?.difficulty) : null;
  const tiles = [
    [t('Expected damage per cast'), fmt(d.perCast), built.skill ? built.skill.name : ''],
    fight
      ? [t('DPS in the rotation'), fmt(fight.dps), t('{s} s fight', { s: fmt(fight.seconds) })]
      : [t('DPS in the rotation'), '–', t('Add skills on the Rotation tab')],
    [
      t('Critical chance'),
      pctText(ev.ctx.chances.critical),
      t('Multiplier ×{m}', { m: fmt(ev.ctx.critMultiplier, 2) }),
    ],
    [
      t('Parried'),
      pctText(ev.ctx.chances.block),
      boss ? `${boss.name}${difficulty?.name ? ' · ' + difficulty.name : ''}` : t('No boss chosen'),
    ],
  ];
  return `<dl class="calc-headline">${tiles.map(([label, value, small]) => `<div class="ivory"><dt>${esc(label)}</dt><dd><strong>${esc(value)}</strong>${small ? `<small>${esc(small)}</small>` : ''}</dd></div>`).join('')}</dl>`;
}

function nav(current) {
  const names = sectionNames();
  return `<nav class="calc-tabs" aria-label="${esc(t('Calculator sections'))}">${Object.entries(names)
    .map(
      ([key, label]) =>
        `<button type="button" data-calc-section="${key}"${key === current ? ' aria-current="page"' : ''}>${esc(label)}</button>`,
    )
    .join('')}</nav>`;
}

// The overview (spec 3): the build, the damage, the boss's targets, the party's buffs, what is
// missing and the best upgrades, each linking to its section.
function overviewSection(vm) {
  const { ev, built, sheet, ui, catalog } = vm;
  const analysis = ui.analysis;
  const loading = `<p class="calc-wait"><span class="armory-spinner" aria-hidden="true"></span>${t('Working it out…')}</p>`;
  const ready = analysis?.readiness
    ? analysis.readiness
        .map(
          r =>
            `<li>${status(r.state)}<span>${esc(statLabel(r.id))}</span><strong>${fmt(r.current)}</strong><small>${r.target ? t('target {n}', { n: fmt(r.target) }) : t('no known target')}${r.missing ? ' · ' + t('{n} missing', { n: fmt(r.missing) }) : ''}</small></li>`,
        )
        .join('')
    : '';
  const best = analysis?.marginal
    ? [...analysis.marginal]
        .filter(m => m.gain > 0)
        .sort((a, b) => b.percent - a.percent)
        .slice(0, 5)
        .map(m => `<li><span>${esc(stepName(m))}</span><strong>${signedPct(m.percent)}</strong></li>`)
        .join('')
    : '';
  const active = ev.buffs.active.map(a => catalog.buffs[a.buff.id] || a.buff);
  const buffs = active.length
    ? `<ul class="calc-chips">${active.map(b => `<li>${esc(b.skill || b.id)}${b.class ? ` <small>${esc(b.class)}</small>` : ''}</li>`).join('')}</ul>`
    : `<p class="calc-note">${t('No party buffs on. Add members on the Party tab.')}</p>`;
  const loadout = vm.built.loadout;
  const changed =
    (loadout?.changes?.length || 0) + Object.keys(loadout?.overrides || {}).length + (loadout?.items?.length || 0);
  const build = `<p>${esc(loadoutName(loadout))} · ${changed ? t('{n} changes to the character window', { n: changed }) : t('the character window as typed')}</p><p class="calc-note">${t('Every value here starts from the character window. What you change stays in this browser and never changes the character.')}</p>`;
  const unknownSkill = built.skill && built.skill.confidence === 'UNKNOWN' && !built.skill.edited;
  return `<div class="calc-grid">
${panel(t('Build'), build)}
${panel(t('Boss readiness'), analysis ? (analysis.error ? `<p class="calc-note">${esc(analysis.error)}</p>` : `<ul class="calc-ready">${ready}</ul>`) : loading, { tools: sectionLink('boss', t('Bosses')) })}
${panel(t('Best upgrades now'), analysis ? (best ? `<ol class="calc-best">${best}</ol>` : `<p class="calc-note">${t('Nothing tried adds damage.')}</p>`) : loading, { tools: sectionLink('optimizer', t('Optimizer')), note: t('What each step adds to {what}, worked out for this loadout, boss, party and rotation.', { what: analysis?.score?.kind === 'dps' ? t('the rotation’s DPS') : t('the skill’s damage') }) })}
${panel(t('Party buffs'), buffs + (ev.buffs.dropped.length ? `<p class="calc-note">${t('{n} buffs do not stack and are left out.', { n: ev.buffs.dropped.length })}</p>` : ''), { tools: sectionLink('party', t('Party')) })}
</div>${unknownSkill ? `<p class="calc-warning" role="note">${badge('UNKNOWN')} ${esc(t('{skill} has no known values: it counts as one hit of 100 % attack. Set its real values on the Damage tab.', { skill: built.skill.name }))}</p>` : ''}${sheet.boss && !built.boss ? `<p class="calc-warning">${t('The boss chosen is no longer in the database.')}</p>` : ''}`;
}
const sectionLink = (key, label) =>
  `<button type="button" class="text-button calc-link" data-calc-section="${key}">${esc(label)} →</button>`;

const renderers = {
  overview: overviewSection,
  window: windowSection,
  stats: statsSection,
  damage: damageSection,
  boss: bossSection,
  party: partySection,
  rotation: rotationSection,
  optimizer: optimizerSection,
  formulas: formulasSection,
  data: dataSection,
};

// A warning on the overview while the character window holds nothing typed.
function windowWarning(vm) {
  const w = vm.sheet.window;
  if (w.typed.length) return '';
  const text = Object.keys(w.values).length
    ? t('Every value is still PLAYNC’s. Type the values of the game’s character window for damage you can trust.')
    : t('The character window is empty. Type its values from the game first.');
  return `<p class="calc-warning" role="note">${esc(text)} ${sectionLink('window', t('Character window'))}</p>`;
}

// The characters the player keeps here, as the list's options: name, class and level, and the
// server of one from the armory.
const sheetOption = s =>
  [s.name || t('Unnamed character'), s.class, s.level ? t('Level {level}', { level: s.level }) : '', s.server]
    .filter(Boolean)
    .join(' · ');

// The bar above the calculator: which character, its name (and for the player's own, its class and
// level), the ways to add one and to delete it.
function sheetBar(vm) {
  const { sheets, sheet, key, source, page } = vm;
  const own = !source;
  const options = sheets.map(s => [s.key, sheetOption(s)]);
  const classes = classNames.map(c => [c, c]);
  const remove = page.confirmDelete
    ? `${actionButton('sheet-delete', t('Delete for good'), { kind: 'danger' })}${actionButton('sheet-keep', t('Keep it'))}`
    : actionButton('sheet-delete-ask', t('Delete'), { kind: 'danger' });
  const armory = source
    ? `<a class="button secondary" href="${esc(link(`/armory/${source.region}/${source.serverId}/${source.characterId}`))}">${icon('search')} ${t('Armory profile')}</a>`
    : '';
  return `<div class="calc-sheets ivory" role="group" aria-label="${esc(t('Your characters in the calculator'))}">
<label><span>${t('Character')}</span>${selectField('pick.sheet', key, options, t('Character'))}</label>
<label><span>${t('Name')}</span><input class="calc-text" type="text" maxlength="40" data-calc-field="sheet.name" value="${esc(sheet.name)}" aria-label="${esc(t('Name'))}"></label>
${own ? `<label><span>${t('Class')}</span>${selectField('sheet.class', sheet.class, classes, t('Class'))}</label><label><span>${t('Level')}</span>${numberField('sheet.level', sheet.level, { label: t('Level'), min: 1, max: 99, step: 1 })}</label>` : ''}
<div class="calc-sheet-actions">${actionButton('add-own', t('New character'), { icon: icon('plus') + ' ' })}${actionButton('add-armory', t('From the armory'), { icon: icon('search') + ' ' })}${armory}${remove}</div>
</div>${sheetStatus(page.status)}`;
}

// Where the armory's profile of the character on the page stands, while it loads or once it failed.
function sheetStatus(state) {
  if (!state) return '';
  const text =
    state === 'waiting'
      ? t('Waiting for PLAYNC: the armory asks for one character at a time.')
      : state === 'failed'
        ? t('The armory could not load this character: its gear and skills are missing, the character window works.')
        : t('Loading the character from the armory…');
  return `<p class="calc-wait" role="status">${state === 'failed' ? '' : '<span class="armory-spinner" aria-hidden="true"></span>'}${esc(text)}</p>`;
}

// A new character of the player's own: a name, a class and a level.
function ownForm(page) {
  const d = page.draft;
  return `<form id="calc-new" class="calc-add ivory"><h2>${t('A character of your own')}</h2><p class="calc-note">${t('Give it a name, a class and a level, then type the values of its character window from the game.')}</p><div class="calc-row"><label><span>${t('Name')}</span><input class="calc-text" name="name" type="text" maxlength="40" required value="${esc(d.name || '')}"></label><label><span>${t('Class')}</span><select name="class">${classNames.map(c => `<option${c === d.cls ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label><span>${t('Level')}</span><input class="calc-number" name="level" type="number" min="1" max="99" step="1" value="${esc(d.level || 45)}"></label><button class="button primary" type="submit">${t('Create')}</button></div></form>`;
}

// A character from the armory: a search by name in a region (and on a server), its results each
// a link that loads the character, and the armory's bookmarks of this browser.
function armoryForm(page) {
  const regions = page.regions || [];
  const names = regionNames();
  const region =
    regions.find(r => r.region === page.draft.region) || regions.find(r => r.region === 'GLOBAL_EU') || regions[0];
  const results =
    page.results === null
      ? ''
      : page.results.length
        ? `<ul class="calc-found">${page.results.map(hit => `<li><a href="${esc(link(calcPathOf(hit)))}"><strong>${esc(hit.name)}</strong><span>${esc([hit.level ? t('Level {level}', { level: hit.level }) : '', hit.class, hit.server].filter(Boolean).join(' · '))}</span>${icon('arrow')}</a></li>`).join('')}</ul>`
        : `<p class="calc-note">${t('PLAYNC lists no character with that name here.')}</p>`;
  const marked = (page.bookmarks || []).length
    ? `<h3>${t('Bookmarked in the armory')}</h3><ul class="calc-found">${page.bookmarks.map(b => `<li><a href="${esc(link(calcPathOf(b)))}"><strong>${esc(b.name)}</strong><span>${esc([b.class, b.server].filter(Boolean).join(' · '))}</span>${icon('arrow')}</a></li>`).join('')}</ul>`
    : '';
  const form = regions.length
    ? `<form id="calc-find" class="calc-row" role="search"><label><span>${t('Character')}</span><input class="calc-text" name="name" type="search" required minlength="2" maxlength="40" autocomplete="off" value="${esc(page.draft.q || '')}"></label><label><span>${t('Region')}</span><select name="region" data-calc-region>${regions.map(r => `<option value="${esc(r.region)}"${r === region ? ' selected' : ''}>${esc(names[r.region] || r.region)}</option>`).join('')}</select></label><label><span>${t('Server')}</span><select name="server">${serverOptions(region, page.draft.server || '')}</select></label><button class="button primary" type="submit"${page.searching ? ' disabled' : ''}>${page.searching ? t('Searching…') : t('Search')}</button></form>`
    : `<p class="calc-wait"><span class="armory-spinner" aria-hidden="true"></span>${t('Loading the servers…')}</p>`;
  return `<section class="calc-add ivory"><h2>${t('A character from the armory')}</h2><p class="calc-note">${t('PLAYNC’s values are only where it starts: check them against the game’s character window and type the game’s own.')}</p>${form}${results}${marked}</section>`;
}
// Where a character of the armory opens in the calculator.
export const calcPathOf = hit => `/calculator/${hit.region}/${hit.serverId}/${hit.characterId}`;

// The page's heading.
const heading = () =>
  `<div class="heading"><div><h1>${t('Damage calculator')}</h1><p>${t('Expected damage, DPS, boss readiness, party buffs and the stats worth most for your character, from the values of its character window. Everything stays in this browser.')}</p></div></div>`;

// The page while a character loads from the armory, or could not.
export function calcLoading(state) {
  const text =
    state === 'waiting'
      ? t('Waiting for PLAYNC: the armory asks for one character at a time.')
      : state === 'failed'
        ? t('The armory could not load this character.')
        : t('Loading the character from the armory…');
  return `${heading()}<p class="calc-wait" role="status">${state === 'failed' ? '' : '<span class="armory-spinner" aria-hidden="true"></span>'}${esc(text)}</p>${state === 'failed' ? `<p><a class="button secondary" href="${esc(link('/calculator'))}">${t('Back to the calculator')}</a></p>` : ''}`;
}

// The page without a character yet: the two ways to add one.
export function calcStart(vm) {
  return `${heading()}<div class="calc-start">${ownForm(vm.page)}${armoryForm(vm.page)}</div><p class="calc-note">${t('The calculator keeps your characters, their windows, loadouts and parties in this browser only. Export them on the Data tab to move them.')}</p>`;
}

// The patch the data follow, as the page names it.
const patchDate = () =>
  new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(dataPatch.date),
  );

// The whole calculator.
export function calcPage(vm) {
  const body = (renderers[vm.section] || overviewSection)(vm);
  const adding = vm.page.adding === 'own' ? ownForm(vm.page) : vm.page.adding === 'armory' ? armoryForm(vm.page) : '';
  return `${heading()}${sheetBar(vm)}${adding}<div class="calc"><div class="calc-intro"><span class="calc-legend" aria-label="${esc(t('How sure each value is'))}">${badge('VERIFIED')}${badge('OBSERVED')}${badge('UNKNOWN')}${badge('USER')}</span><p class="calc-note">${t('What you change stays in this browser only. Formulas the game does not publish are marked, and you can change them on the Formulas tab.')}</p><p class="calc-note">${t('Class skills, buffs and entry gates follow Season {n} (patch of {date}).', { n: dataPatch.season, date: esc(patchDate()) })}</p></div>${contextBar(vm)}${headline(vm)}${nav(vm.section)}<div class="calc-section" id="calc-section">${vm.section === 'overview' ? windowWarning(vm) : ''}${body}</div></div>`;
}
