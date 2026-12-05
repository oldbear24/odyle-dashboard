// Data (spec 9, 30, 32 phase 9): the export and import of what the calculator keeps, the reader's own
// skills, buffs, consumables and bosses, the checks of computed values against what the game shows,
// and the reset.
import { t } from '../i18n.js';
import { statDefs, isPercent } from './stats.js';
import { classNames } from './data/classes.js';
import { checkKinds, checkName, checkValue } from './jobs.js';
import {
  esc,
  fmt,
  signedPct,
  statLabel,
  statDelta,
  selectField,
  actionButton,
  textButton,
  panel,
  badge,
  numberField,
} from './viewkit.js';

const draftText = (vm, key, label) =>
  `<input class="calc-text" type="text" maxlength="80" data-calc-field="draft.${key}" value="${esc(vm.ui.draft[key] || '')}" aria-label="${esc(label)}" placeholder="${esc(label)}">`;
const draftNumber = (vm, key, label, opts = {}) =>
  `<label><span>${esc(label)}</span><input class="calc-number" type="number" step="any" data-calc-field="draft.${key}" value="${esc(vm.ui.draft[key] ?? '')}" aria-label="${esc(label)}"${opts.min !== undefined ? ` min="${opts.min}"` : ''}></label>`;
const draftSelect = (vm, key, value, options, label) =>
  `<label><span>${esc(label)}</span>${selectField(`draft.${key}`, vm.ui.draft[key] ?? value, options, label)}</label>`;

function exportPanel(vm) {
  const n = Object.keys(vm.store.characters).length;
  return panel(
    t('Export and import'),
    `<div class="calc-row">${actionButton('export-char', t('Export this character'))}${actionButton('export-all', t('Export everything'))}${actionButton('import-pick', t('Import a file'))}<input type="file" accept="application/json,.json" data-calc-file hidden tabindex="-1" aria-label="${esc(t('Import a file'))}"></div><p class="calc-note">${esc(t('This browser keeps the calculator for {n} characters, your formula settings and your own entries.', { n }))}</p>`,
    {
      note: t(
        'A file keeps the loadouts, parties, bosses, rotations, checks, your own entries and the formula settings. Importing replaces characters and entries of the same name and keeps the rest.',
      ),
    },
  );
}

function customPanel(vm) {
  const c = vm.store.custom;
  const stats = statDefs.map(d => [d.key, statLabel(d.key)]);
  const statOf = kind => vm.ui.draft[kind + 'Stat'] || 'damageBoost';
  const unit = kind => (isPercent(statOf(kind)) ? ' (%)' : '');
  const classes = [['', t('Any class')], ...classNames.map(x => [x, x])];
  const targets = [
    ['party', t('The party')],
    ['self', t('Only the caster')],
    ['enemy', t('The enemy (a debuff)')],
  ];
  const remove = (kind, x) =>
    textButton('custom-remove', t('Remove'), `${kind}:${x.id}`, t('Remove {name}', { name: x.name || x.skill }));
  const effects = list =>
    esc(
      (list || [])
        .map(
          e => `${e.appliesTo === 'enemy' ? t('Enemy') + ': ' : ''}${statLabel(e.stat)} ${statDelta(e.stat, e.value)}`,
        )
        .join(', '),
    );
  const buffForm = `<div class="calc-fields">${draftText(vm, 'buffsName', t('Name'))}${draftSelect(vm, 'buffsClass', '', classes, t('Class'))}${draftSelect(vm, 'buffsTarget', 'party', targets, t('For'))}${draftSelect(vm, 'buffsStat', 'damageBoost', stats, t('Stat'))}${draftNumber(vm, 'buffsValue', t('Value') + unit('buffs'))}${draftNumber(vm, 'buffsDuration', t('Lasts (s)'), { min: 0 })}${draftNumber(vm, 'buffsCooldown', t('Every (s)'), { min: 0 })}<label><span>${t('Kind')}</span>${draftText(vm, 'buffsCategory', t('Kind'))}</label>${actionButton('custom-add', t('Add the buff'), { arg: 'buffs' })}</div>`;
  const consForm = `<div class="calc-fields">${draftText(vm, 'consumablesName', t('Name'))}${draftSelect(vm, 'consumablesStat', 'attack', stats, t('Stat'))}${draftNumber(vm, 'consumablesValue', t('Value') + unit('consumables'))}${actionButton('custom-add', t('Add the consumable'), { arg: 'consumables' })}</div>`;
  const skillForm = `<div class="calc-fields">${draftText(vm, 'skillsName', t('Name'))}${draftNumber(vm, 'skillsCoefficient', t('Attack coefficient (1 = 100 %)'), { min: 0 })}${draftNumber(vm, 'skillsHits', t('Hits'), { min: 1 })}${draftNumber(vm, 'skillsAnimation', t('Animation (s)'), { min: 0 })}${draftNumber(vm, 'skillsCooldown', t('Cooldown (s)'), { min: 0 })}${actionButton('custom-add', t('Add the skill'), { arg: 'skills' })}</div>`;
  const bossForm = `<div class="calc-fields">${draftText(vm, 'bossesName', t('Name'))}${actionButton('custom-add', t('Add the boss'), { arg: 'bosses' })}</div>`;
  const listOf = (kind, items, line) =>
    items.length
      ? `<ul class="calc-saved">${items.map(x => `<li>${line(x)} ${remove(kind, x)}</li>`).join('')}</ul>`
      : '';
  return panel(
    t('Your own entries'),
    `<h3>${t('Buffs')}</h3>${listOf('buffs', c.buffs, b => `<strong>${esc(b.skill)}</strong> <small>${esc(b.class || t('Any class'))}</small> ${effects(b.effects)} ${badge('USER')}`)}${buffForm}<h3>${t('Consumables')}</h3>${listOf('consumables', c.consumables, x => `<strong>${esc(x.name)}</strong> ${effects(x.effects)}`)}${consForm}<h3>${t('Skills')}</h3>${listOf('skills', c.skills, s => `<strong>${esc(s.name)}</strong> <small>${esc(s.class)} · ${fmt(s.coefficient * 100)} % × ${fmt(s.hits)}</small>`)}${skillForm}<h3>${t('Bosses')}</h3>${listOf('bosses', c.bosses, b => `<strong>${esc(b.name)}</strong>`)}${bossForm}`,
    {
      note: t(
        'What the database is missing: your entries join it in this browser, marked as yours. A boss you add starts with no values; enter them on the Bosses tab.',
      ),
    },
  );
}

function checksPanel(vm) {
  const ui = vm.ui,
    checks = vm.sheet.checks;
  const kinds = [...checkKinds.map(k => [k, checkName(k)]), ...statDefs.map(d => [d.key, statLabel(d.key)])];
  const computed = checkValue(vm, ui.check);
  const form = `<div class="calc-row"><label><span>${t('Value')}</span>${selectField('check.stat', ui.check.stat, kinds, t('Value'))}</label><span class="calc-computed">${esc(t('Calculator: {v}', { v: fmt(computed, isPercent(ui.check.stat) ? 4 : 0) }))}</span><label><span>${t('The game shows')}</span>${numberField('check.observed', ui.check.observed, { label: t('The game shows') })}</label><label><span>${t('Note')}</span><input class="calc-text" type="text" maxlength="300" data-calc-field="check.note" value="${esc(ui.check.note || '')}" aria-label="${esc(t('Note'))}"></label>${actionButton('check-add', t('Keep the check'))}</div>`;
  const rows = checks
    .map((c, i) => {
      const off = c.computed ? (c.observed - c.computed) / c.computed : 0;
      return `<tr><td>${esc(new Date(c.at).toLocaleDateString())}</td><th scope="row">${esc(c.label)}${c.note ? `<small>${esc(c.note)}</small>` : ''}</th><td>${fmt(c.observed, 4)}</td><td>${fmt(c.computed, 4)}</td><td>${esc(signedPct(off))}</td><td>${textButton('check-remove', '×', i, t('Remove the check'))}</td></tr>`;
    })
    .join('');
  const mean = checks.length
    ? checks.reduce((n, c) => n + Math.abs(c.computed ? (c.observed - c.computed) / c.computed : 0), 0) / checks.length
    : 0;
  return panel(
    t('Checks against the game'),
    `${form}${rows ? `<div class="calc-scroll"><table class="calc-table"><thead><tr><th scope="col">${t('When')}</th><th scope="col">${t('What')}</th><th scope="col">${t('Game')}</th><th scope="col">${t('Calculator')}</th><th scope="col">${t('Off by')}</th><th scope="col"><span class="sr-only">${t('Remove')}</span></th></tr></thead><tbody>${rows}</tbody></table></div><p class="calc-note">${esc(t('Off by {p} on average over {n} checks. Keep checks after changing a formula to see whether it fits better.', { p: signedPct(mean).replace('+', ''), n: checks.length }))}</p>` : ''}`,
    {
      note: t(
        'Compare what the calculator works out with what the game shows: the totals in the character window, or the damage numbers of a skill on a training dummy (no buffs, from behind). The checks keep the values of the time; they are how a formula gets from unknown to observed.',
      ),
    },
  );
}

function resetPanel() {
  return panel(
    t('Start again'),
    `<div class="calc-row">${actionButton('sheet-reset', t('Forget this character’s calculator'), { kind: 'danger' })}</div>`,
    {
      note: t(
        'Loadouts, party, boss, rotation and checks of this character go back to the game values. Your own entries and formula settings stay.',
      ),
    },
  );
}

export function dataSection(vm) {
  return exportPanel(vm) + customPanel(vm) + checksPanel(vm) + resetPanel();
}
