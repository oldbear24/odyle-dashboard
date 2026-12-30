// Damage (spec 6, 8–14, 22–24): the chosen skill's values, one hit stage by stage for a weapon
// roll, the expected damage with what each special hit adds, the chances behind it and the seeded
// simulation beside it.
import { t } from '../i18n.js';
import { breakdown, weaponMean, contributionOrder } from './engine.js';
import { formulaOf } from './formulas.js';
import { referenceOf } from './references.js';
import { skillSources } from './data/buffs.js';
import {
  esc,
  fmt,
  pctText,
  signedPct,
  numberField,
  selectField,
  checkField,
  actionButton,
  textButton,
  panel,
  badge,
  bars,
  histogram,
  sourceList,
} from './viewkit.js';

export const contributionName = key =>
  ({
    accuracy: t('Parries and misses'),
    critical: t('Critical hits'),
    perfect: t('Perfect hits'),
    double: t('Double hits'),
    multihit: t('Multi-hits'),
  })[key] || key;
const stageName = id =>
  ({
    weapon: t('Weapon roll'),
    attack: t('Attack'),
    skill: t('Skill damage'),
    perfect: t('Perfect'),
    defense: t('Defence and penetration'),
    modifiers: t('Damage modifiers'),
    critical: t('Critical hit'),
    double: t('Double'),
    multihit: t('Multi-hit'),
    block: t('Parried'),
    pvp: t('PvP damage'),
  })[id] || id;

function skillPanel(vm) {
  const s = vm.built.skill;
  if (!s)
    return panel(
      t('Skill'),
      `<p class="calc-note">${t('No skill to work with: the database knows none of this character’s skills. Add your own skill on the Data tab.')}</p>`,
    );
  const f = field => `skill.${s.id}.${field}`;
  const rows = [
    ...(s.custom
      ? []
      : [
          [
            t('Skill level'),
            numberField(f('level'), s.level, { label: t('Skill level'), min: 1, max: 99, step: 1 }),
            '',
          ],
        ]),
    [
      t('Attack coefficient'),
      numberField(f('coefficient'), s.coefficient, { percent: true, label: t('Attack coefficient'), step: 1 }),
      t('% of attack per hit'),
    ],
    [t('Flat damage per hit'), numberField(f('flat'), s.flat, { label: t('Flat damage per hit') }), ''],
    [
      t('Share dealt in PvP'),
      numberField(f('pvpScale'), s.pvpScale ?? 1, { percent: true, label: t('Share dealt in PvP'), min: 0, step: 1 }),
      t('% of both values above'),
    ],
    [
      t('Hits'),
      numberField(f('hits'), s.hits, { label: t('Hits'), min: 1, max: 50, step: 1 }),
      t('natural hits, not multi-hits'),
    ],
    [t('Cast time'), numberField(f('castSeconds'), s.castSeconds, { label: t('Cast time'), step: 0.05 }), 's'],
    [
      t('Animation'),
      numberField(f('animationSeconds'), s.animationSeconds, { label: t('Animation'), step: 0.05 }),
      's',
    ],
    [t('Cooldown'), numberField(f('cooldownSeconds'), s.cooldownSeconds, { label: t('Cooldown'), step: 0.5 }), 's'],
  ];
  const can = `<div class="calc-context-checks">${checkField(f('canCrit'), s.canCrit, t('Can crit'))}${checkField(f('canPerfect'), s.canPerfect, t('Can be perfect'))}${checkField(f('canDouble'), s.canDouble, t('Can double'))}${checkField(f('canMultiHit'), s.canMultiHit, t('Can multi-hit'))}${checkField(f('speedCast'), s.speedCast, t('Combat Speed shortens the cast'))}${checkField(f('speedAnimation'), s.speedAnimation, t('Combat Speed shortens the animation'))}</div>`;
  const known = s.edited ? badge('USER') : badge(s.confidence || 'UNKNOWN');
  const unknown = s.confidence === 'UNKNOWN' && !s.edited;
  const note = unknown
    ? t(
        'The calculator knows no values of this skill: the defaults are one hit at 100 % attack. Enter the values from the skill’s tooltip.',
      )
    : s.custom
      ? ''
      : t(
          'Coefficient and flat damage at level {n} from the skill database. How many hits, the cast and animation times and which special hits it can make are published nowhere: one hit and a 1-second animation are assumed until you enter them.',
          { n: s.level || 1 },
        );
  const about = `${s.note ? `<p class="calc-note">${esc(s.note)}</p>` : ''}${sourceList((s.sources || []).map(i => skillSources[i]))}`;
  return panel(
    t('Skill: {name}', { name: s.name }),
    `<div class="calc-fields">${rows.map(([label, input, unit]) => `<label><span>${esc(label)}</span>${input}<small>${esc(unit)}</small></label>`).join('')}</div>${can}${about}`,
    {
      tools: `<span class="calc-tools">${known}${s.edited ? textButton('skill-reset', t('Database values'), s.id) : ''}</span>`,
      note,
    },
  );
}

function stagesPanel(vm) {
  const ctx = vm.ev.ctx,
    ui = vm.ui;
  const mode = ['min', 'max', 'avg', 'random'].includes(ui.weaponMode) ? ui.weaponMode : 'avg';
  const outcome = {
    critical: Boolean(ui.showCritical),
    perfect: Boolean(ui.showPerfect),
    double: Boolean(ui.showDouble),
    extra: Number(ui.showExtra) || 0,
    blocked: Boolean(ui.showBlocked),
  };
  const b = breakdown(ctx, mode === 'random' ? Number(ui.quantile) || 0 : mode, outcome);
  const rows = b.stages
    .map(s => {
      const ref = referenceOf(s.formula, s.variant);
      return `<tr><th scope="row">${esc(stageName(s.id))}</th><td><button type="button" class="text-button calc-link" data-calc-section="formulas" title="${esc(ref.expression || '')}">${esc(ref.name || s.formula)}</button></td><td>${badge(ref.confidence)}</td><td class="calc-final">${fmt(s.value, s.id === 'weapon' ? 0 : 1)}</td></tr>`;
    })
    .join('');
  const modes = [
    ['min', t('Minimum roll')],
    ['avg', t('Average roll')],
    ['max', t('Maximum roll')],
    ['random', t('A roll of my choice')],
  ];
  const controls = `<div class="calc-row"><label><span>${t('Weapon roll')}</span>${selectField('ui.weaponMode', mode, modes, t('Weapon roll'))}</label>${mode === 'random' ? `<label><span>${t('Where in the range (0–1)')}</span>${numberField('ui.quantile', ui.quantile, { label: t('Where in the range (0–1)'), min: 0, max: 0.999, step: 0.05 })}</label>` : ''}<div class="calc-context-checks">${checkField('ui.showCritical', outcome.critical, t('Critical'))}${checkField('ui.showPerfect', outcome.perfect, t('Perfect'))}${checkField('ui.showDouble', outcome.double, t('Double'))}${checkField('ui.showBlocked', outcome.blocked, t('Parried'))}</div><label><span>${t('Extra hits')}</span>${selectField(
    'ui.showExtra',
    outcome.extra,
    [0, 1, 2, 3, 4].map(n => [n, String(n)]),
    t('Extra hits'),
  )}</label></div>`;
  const weapon = `<p class="calc-note">${t('Weapon {min} – {max}, mean roll {mean}.', { min: fmt(ctx.weapon.min), max: fmt(ctx.weapon.max), mean: fmt(weaponMean(ctx), 1) })}</p>`;
  return panel(
    t('One hit, stage by stage'),
    `${controls}${weapon}<table class="calc-table"><thead><tr><th scope="col">${t('Stage')}</th><th scope="col">${t('Formula')}</th><th scope="col">${t('How sure')}</th><th scope="col">${t('After it')}</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row" colspan="3">${t('Damage of this hit')}</th><td class="calc-final">${fmt(b.damage)}</td></tr></tfoot></table>`,
    {
      note: t(
        'The order of the stages is the calculator’s model, not the game’s confirmed order. Defence can come after the modifiers on the Formulas tab.',
      ),
    },
  );
}

function expectedPanel(vm) {
  const d = vm.ev.damage,
    c = vm.ev.ctx.chances;
  const rows = [
    { label: t('Base (no special hit)'), value: d.baseCast, text: fmt(d.baseCast) },
    ...contributionOrder.map(k => ({
      label: contributionName(k),
      value: d.contributionsCast[k],
      text: `${d.contributionsCast[k] >= 0 ? '+' : '−'}${fmt(Math.abs(d.contributionsCast[k]))}`,
      note: d.baseCast ? signedPct(d.contributionsCast[k] / d.baseCast, 1) : '',
    })),
  ];
  const chances = [
    [t('Hit lands'), pctText(c.hit)],
    [t('Parried'), pctText(c.block)],
    [t('Critical'), pctText(c.critical)],
    [t('Perfect'), pctText(c.perfect)],
    [t('Double'), pctText(c.double)],
    [t('Multi-hit'), pctText(c.multi)],
  ];
  const multi = d.multiProbs
    .map((p, k) => `<li>${t('{n} extra', { n: k })} <strong>${pctText(p)}</strong></li>`)
    .join('');
  const multipliers = [
    [t('Damage modifiers'), `×${fmt(d.multiplier, 3)}`],
    [t('Critical hit'), `×${fmt(d.critMultiplier, 3)}`],
    [t('Double'), `×${fmt(d.doubleMultiplier, 2)}`],
    ...(vm.ev.ctx.situation.pvp ? [[t('PvP damage'), `×${fmt(d.pvpMultiplier, 2)}`]] : []),
    [t('Accuracy in total'), fmt(vm.ev.ctx.accuracy.value)],
    [t('Critical Hit in total'), fmt(vm.ev.ctx.critical.value)],
  ];
  return panel(
    t('Expected damage'),
    `<dl class="calc-mini"><div><dt>${t('Per hit')}</dt><dd>${fmt(d.perHit)}</dd></div><div><dt>${t('Per cast')}</dt><dd>${fmt(d.perCast)}</dd></div><div><dt>${t('Hits')}</dt><dd>${fmt(d.hits)}</dd></div></dl>${bars(rows, { title: t('What makes up the expected damage per cast'), valueLabel: t('Damage') })}<div class="calc-two"><div><h3>${t('Chances per hit')}</h3><dl class="calc-pairs">${chances.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><h3>${t('Extra hits of a multi-hit')}</h3><ul class="calc-chips">${multi}</ul></div><div><h3>${t('Multipliers and totals')}</h3><dl class="calc-pairs">${multipliers.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div></div>`,
    {
      note: t(
        'Each special hit adds what it adds on top of those before it in this list, so the parts add up to the total. Parries lower it.',
      ),
    },
  );
}

function simulationPanel(vm) {
  const ui = vm.ui,
    sim = ui.simulation;
  const sizes = [1000, 10000, 100000, 1000000].map(n => [n, fmt(n)]);
  const controls = `<div class="calc-row"><label><span>${t('Casts')}</span>${selectField('ui.samples', ui.samples, sizes, t('Casts'))}</label><label><span>${t('Seed')}</span><input class="calc-text" type="text" maxlength="40" data-calc-field="ui.seed" value="${esc(ui.seed)}" aria-label="${esc(t('Seed'))}"></label>${actionButton('sim-run', t('Simulate'), { kind: 'primary' })}</div>`;
  let body = '';
  if (sim?.running)
    body = `<p class="calc-wait"><progress data-calc-progress value="${sim.done / sim.n}" max="1"></progress> ${t('Simulating…')}</p>`;
  else if (sim?.n) {
    const diff = sim.expected ? (sim.mean - sim.expected) / sim.expected : 0;
    const stats = [
      [t('Mean'), fmt(sim.mean)],
      [t('Expected (analytic)'), fmt(sim.expected)],
      [t('Difference'), signedPct(diff)],
      [t('Lowest'), fmt(sim.min)],
      [t('Median'), fmt(sim.median)],
      [t('95th percentile'), fmt(sim.p95)],
      [t('Highest'), fmt(sim.max)],
    ];
    const freq = [
      [t('Parried'), sim.frequency.blocked],
      [t('Critical'), sim.frequency.critical],
      [t('Perfect'), sim.frequency.perfect],
      [t('Double'), sim.frequency.double],
      [t('Multi-hit'), sim.frequency.multi],
    ];
    body = `<dl class="calc-mini">${stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${histogram(sim.histogram, { title: t('Damage of {n} casts (seed {seed})', { n: fmt(sim.n), seed: sim.seed }) })}<h3>${t('How often, per hit')}</h3><dl class="calc-pairs">${freq.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${pctText(v)}</dd></div>`).join('')}</dl>`;
  }
  return panel(t('Simulation'), controls + body, {
    note: t(
      'Casts of the skill with random rolls, by the same stages as the expected damage. The same seed gives the same run.',
    ),
  });
}

export function damageSection(vm) {
  return skillPanel(vm) + stagesPanel(vm) + expectedPanel(vm) + simulationPanel(vm);
}

// Kept for formulas that name an engine stage.
export const formulaName = id => formulaOf(id)?.id || id;
