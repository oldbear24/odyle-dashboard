// The damage calculator's page (the armory profile's Damage tab): the bar that sets what every
// section works with (loadout, boss, skill, situation), the headline numbers, the sections' tabs and
// the section open. Pure functions of the view model app/calc.js builds; HTML strings.
import { t } from '../i18n.js';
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
  const build = `<p>${esc(loadoutName(loadout))} · ${changed ? t('{n} changes to the game values', { n: changed }) : t('the game values')}</p><p class="calc-note">${t('Every value here starts from what PLAYNC lists for this character. What you change stays in this browser and never changes the character.')}</p>`;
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
  stats: statsSection,
  damage: damageSection,
  boss: bossSection,
  party: partySection,
  rotation: rotationSection,
  optimizer: optimizerSection,
  formulas: formulasSection,
  data: dataSection,
};

// The whole calculator.
export function calcPage(vm) {
  const body = (renderers[vm.section] || overviewSection)(vm);
  return `<div class="calc-intro"><div class="section-heading"><h2>${t('Damage calculator')}</h2><span class="calc-legend" aria-label="${esc(t('How sure each value is'))}">${badge('VERIFIED')}${badge('OBSERVED')}${badge('UNKNOWN')}${badge('USER')}</span></div><p class="calc-note">${t('A sandbox for this character: it starts from the game values the armory keeps. What you change stays in this browser only. Formulas the game does not publish are marked, and you can change them on the Formulas tab.')}</p></div>${contextBar(vm)}${headline(vm)}${nav(vm.section)}<div class="calc-section" id="calc-section">${body}</div>`;
}
