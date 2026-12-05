// Optimizer (spec 26, 27): what one more step of each stat adds for this character, boss, party and
// rotation, and the manastone slots of the gear filled for an objective, with the reasons.
import { t } from '../i18n.js';
import {
  esc,
  fmt,
  signedPct,
  statLabel,
  statValue,
  numberField,
  selectField,
  actionButton,
  panel,
  bars,
  status,
  stepName,
} from './viewkit.js';
import { stoneSlots } from './jobs.js';

const objectives = () => [
  ['balanced', t('Balanced: reach the targets, then the most damage')],
  ['boss', t('This boss: its targets first')],
  ['minimum', t('Only the targets, with the fewest stones')],
  ['sustained', t('Sustained damage (realistic buff uptime)')],
  ['theoretical', t('Highest damage (buffs always up)')],
];

function marginalPanel(vm) {
  const a = vm.ui.analysis;
  if (!a?.marginal)
    return panel(
      t('What one more step adds'),
      `<p class="calc-wait"><span class="armory-spinner" aria-hidden="true"></span>${t('Working it out…')}</p>`,
    );
  if (a.error) return panel(t('What one more step adds'), `<p class="calc-note">${esc(a.error)}</p>`);
  const rows = [...a.marginal]
    .sort((x, y) => y.percent - x.percent)
    .map(m => ({
      label: stepName(m),
      value: m.percent,
      text: m.capped ? t('capped') : signedPct(m.percent, 3),
      note: m.capped ? '' : `${m.gain >= 0 ? '+' : '−'}${fmt(Math.abs(m.gain), 1)}`,
    }));
  const what =
    a.score?.kind === 'dps'
      ? t('the rotation’s DPS')
      : t('the expected damage per cast of {skill}', { skill: vm.built.skill?.name || '' });
  return panel(
    t('What one more step adds'),
    bars(rows, { title: t('Gain in {what}', { what }), valueLabel: t('Gain') }),
    {
      note: t(
        'Each step tried alone on top of this loadout, against the boss, with the party and own buffs as set. A step worth nothing is capped or switched off in the formulas used.',
      ),
    },
  );
}

function buildPanel(vm) {
  const ui = vm.ui;
  const { slots, free, options } = stoneSlots(vm.answer.profile, ui.extraSlots);
  const controls = `<div class="calc-row"><label><span>${t('Objective')}</span>${selectField('ui.objective', ui.objective, objectives(), t('Objective'))}</label><label><span>${t('Accuracy at least')}</span>${numberField('ui.thresholds.accuracy', ui.thresholds.accuracy ?? '', { label: t('Accuracy at least'), min: 0, step: 10 })}</label><label><span>${t('Critical Hit at least')}</span>${numberField('ui.thresholds.critical', ui.thresholds.critical ?? '', { label: t('Critical Hit at least'), min: 0, step: 10 })}</label><label><span>${t('Slots of a new item')}</span>${numberField('ui.extraSlots', ui.extraSlots ?? '', { label: t('Slots of a new item'), min: 0, max: 20, step: 1 })}</label>${actionButton('opt-run', t('Optimize'), { kind: 'primary' })}</div>`;
  const choice = options.length
    ? `<p class="calc-note">${esc(t('{n} stone slots; each may take one of: {list}.', { n: slots.length, list: options.map(o => `${statLabel(o.stat)} ${statValue(o.stat, o.value, 1)}`).join(', ') }))}</p>`
    : `<p class="calc-note">${t('PLAYNC lists no manastones on this character’s gear, so there is nothing to rearrange.')}</p>`;
  const r = ui.optimizer;
  let body = '';
  if (r?.running)
    body = `<p class="calc-wait"><span class="armory-spinner" aria-hidden="true"></span>${t('Working it out…')}</p>`;
  else if (r?.error) body = `<p class="calc-note">${esc(r.error)}</p>`;
  else if (r?.empty) body = '';
  else if (r?.picks) {
    const counts = new Map();
    for (const p of r.picks) {
      const k = `${p.option.stat}|${p.option.value}`;
      counts.set(k, {
        ...(counts.get(k) || { option: p.option, n: 0, target: 0 }),
        n: (counts.get(k)?.n || 0) + 1,
        target: (counts.get(k)?.target || 0) + (p.reason === 'target' ? 1 : 0),
      });
    }
    const picks = [...counts.values()]
      .map(
        c =>
          `<li><strong>${fmt(c.n)}×</strong> ${esc(statLabel(c.option.stat))} ${esc(statValue(c.option.stat, c.option.value, 1))}${c.target ? ` <small>${esc(t('{n} of them for a target', { n: c.target }))}</small>` : ''}</li>`,
      )
      .join('');
    const before = r.before.score,
      after = r.after.score,
      worn = free.length;
    const targets = Object.entries(r.targets)
      .filter(([, v]) => v)
      .map(
        ([k, v]) =>
          `<li>${status(r.met[k] ? 'met' : 'short')} ${esc(statLabel(k))} ${fmt(r.after[k])} / ${fmt(v)}</li>`,
      )
      .join('');
    body = `<dl class="calc-mini"><div><dt>${t('Now (stones as worn)')}</dt><dd>${fmt(vm.ui.analysis?.score?.value ?? before)}</dd></div><div><dt>${t('Without the stones')}</dt><dd>${fmt(before)}</dd></div><div><dt>${t('With the picks')}</dt><dd>${fmt(after)}</dd></div></dl>${picks ? `<ul class="calc-picks">${picks}</ul>` : `<p class="calc-note">${t('No stone adds anything.')}</p>`}${targets ? `<ul class="calc-ready">${targets}</ul>` : ''}<p class="calc-note">${esc(t('The {n} stones worn now were taken out first, then each slot filled with the stone that adds the most, a missing target first.', { n: worn }))}</p>${r.picks.length ? actionButton('opt-apply', t('Put the picks in this loadout')) : ''}`;
  }
  return panel(t('Manastones'), controls + choice + body, {
    note: t(
      'Fills the stone slots of your gear with the stones you already wear, best first. One stone at a time, so a far better mix can exist; the numbers say why each was picked.',
    ),
  });
}

export function optimizerSection(vm) {
  return marginalPanel(vm) + buildPanel(vm);
}
