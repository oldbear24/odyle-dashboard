// What the calculator's longer runs take from a page's view model (app/calc.js viewModel): the party
// ranking, the build optimizer with the character's manastones as its slots, and the checks of
// computed values against what the game shows (spec 9: validation).
import { t } from '../i18n.js';
import { rankParties, optimizeBuild } from './optimizer.js';
import { statKeyOf } from './stats.js';
import { stoneValue, parseValue } from '../armorystats.js';
import { classNames, classes } from './data/classes.js';
import { partyBuffsOf } from './catalog.js';
import { breakdown, weaponMean } from './engine.js';
import { statLabel } from './viewkit.js';

// The ranking of party compositions for the page's settings (spec 21).
export function partyRanking(vm) {
  const ui = vm.ui;
  const chosen = ui.partyClasses?.length ? ui.partyClasses : classNames;
  const result = rankParties(vm.built.model, vm.catalog, {
    classes: chosen,
    size: Math.max(2, Math.min(10, Number(ui.partySize) || 5)),
    maxSame: Math.max(1, Math.min(4, Number(ui.maxSame) || 2)),
    fixed: [],
    buffsOf: cls => partyBuffsOf(vm.catalog, cls).map(b => b.id),
  });
  // Survivability apart from damage: whether each composition has a tank and a healer.
  for (const c of result.compositions) {
    const of = name => classes.find(x => x.name === name) || {};
    c.tank = c.classes.some(n => of(n).tank) || of(vm.answer.profile.class).tank === true;
    c.healer = c.classes.some(n => of(n).healer) || of(vm.answer.profile.class).healer === true;
  }
  return result;
}

// A stone line as a calculator stat: { stat, value } (percents as decimals), or null.
export function stoneStat(stone) {
  const v = parseValue(stoneValue(stone?.name, stone?.value));
  const stat = v ? statKeyOf(stone.name, v.percent) : null;
  return stat ? { stat, value: v.percent ? v.value / 100 : v.value } : null;
}

// The character's manastones as the optimizer's slots: every stone slot of the gear may take any of
// the stones the character wears (their values as the game shows them), the worn ones freed first.
// extra: more slots of the same choice (a new item's).
export function stoneSlots(profile, extra = 0) {
  const options = new Map(),
    free = [];
  let count = 0;
  for (const g of profile?.gear || []) {
    const d = g.detail;
    if (!d) continue;
    count += Number(d.stoneSlots) || 0;
    for (const s of d.stones || []) {
      const line = stoneStat(s);
      if (!line) continue;
      free.push({ ...line, slot: g.slot });
      const key = `${line.stat}|${line.value}`;
      if (!options.has(key)) options.set(key, { ...line, label: `${s.name} ${s.value}` });
    }
  }
  const choice = [...options.values()];
  const slots = [];
  for (let i = 0; i < count + Math.max(0, Number(extra) || 0); i++)
    slots.push({ id: `stone${i + 1}`, options: choice });
  return { slots, free, options: choice };
}

// The build optimizer on the page's settings (spec 27): the worn stones taken out, then the slots
// filled for the objective.
export function buildOptimizer(vm) {
  const { slots, free, options } = stoneSlots(vm.answer.profile, vm.ui.extraSlots);
  if (!slots.length || !options.length) return { picks: [], empty: true };
  const model = {
    ...vm.built.model,
    loadout: {
      ...vm.built.model.loadout,
      changes: [
        ...vm.built.model.loadout.changes,
        ...free.map(f => ({ stat: f.stat, value: -f.value, note: 'freed' })),
      ],
    },
  };
  const thresholds = {
    accuracy: Number(vm.ui.thresholds?.accuracy) || 0,
    critical: Number(vm.ui.thresholds?.critical) || 0,
  };
  const result = optimizeBuild(model, vm.catalog, slots, vm.ui.objective || 'balanced', thresholds);
  return { ...result, free, slots: slots.length };
}

// The values a check can compare (spec 32 phase 9): totals the character window shows and the
// chosen skill's hit.
export const checkKinds = [
  'attackMin',
  'attackMax',
  'accuracyTotal',
  'criticalTotal',
  'hitMin',
  'hitAvg',
  'hitMax',
  'hitCritical',
];
export function checkValue(vm, check) {
  const ctx = vm.ev.ctx;
  switch (check.stat) {
    case 'attackMin':
      return breakdown(ctx, 'min').stages.find(s => s.id === 'attack').value;
    case 'attackMax':
      return breakdown(ctx, 'max').stages.find(s => s.id === 'attack').value;
    case 'accuracyTotal':
      return ctx.accuracy.value;
    case 'criticalTotal':
      return ctx.critical.value;
    case 'hitMin':
      return breakdown(ctx, 'min').damage;
    case 'hitMax':
      return breakdown(ctx, 'max').damage;
    case 'hitAvg':
      return breakdown(ctx, weaponMean(ctx) === ctx.weapon.min ? 'min' : 'avg').damage;
    case 'hitCritical':
      return breakdown(ctx, 'avg', { critical: true }).damage;
    default:
      return Number(vm.ev.values[check.stat]) || 0;
  }
}
export function checkName(stat) {
  return (
    {
      attackMin: t('Attack at the weapon minimum'),
      attackMax: t('Attack at the weapon maximum'),
      accuracyTotal: t('Accuracy in total'),
      criticalTotal: t('Critical Hit in total'),
      hitMin: t('Lowest normal hit'),
      hitAvg: t('Average normal hit'),
      hitMax: t('Highest normal hit'),
      hitCritical: t('Average critical hit'),
    }[stat] || statLabel(stat)
  );
}
export function checkLabel(vm, check) {
  const name = checkName(check.stat);
  return check.stat.startsWith('hit') && vm.built.skill ? `${name} · ${vm.built.skill.name}` : name;
}
