// The character window section (window.js): the values the game's own character window shows,
// typed in by the player, the base every other section works from. A character loaded from the
// armory starts with PLAYNC's values, each marked until the player types the game's own.
import { t } from '../i18n.js';
import { windowFields, totals } from './window.js';
import { isPercent } from './stats.js';
import { esc, fmt, pctText, statLabel, groupLabel, numberField, panel, actionButton } from './viewkit.js';

// A field's name as the window shows it: the totals say so.
const fieldLabel = key =>
  key === 'attack'
    ? t('Attack (the window’s total)')
    : key === 'critical'
      ? t('Critical Hit (total)')
      : key === 'accuracy'
        ? t('Accuracy (total)')
        : statLabel(key);
const groupTitle = group => (group === 'more' ? t('More: PvP, species, positions') : groupLabel(group));

function field(vm, key) {
  const w = vm.sheet.window,
    value = w.values[key],
    typed = w.typed.includes(key);
  const from =
    value === undefined
      ? ''
      : typed
        ? `<small class="calc-from is-yours">${t('yours')}</small>`
        : `<small class="calc-from" title="${esc(t('From PLAYNC: check it against the game.'))}">PLAYNC</small>`;
  return `<label class="calc-window-field${typed ? ' is-typed' : ''}"><span>${esc(fieldLabel(key))}</span><span class="calc-window-input">${numberField('win.' + key, value ?? '', { percent: isPercent(key), label: fieldLabel(key), placeholder: '', wide: totals.has(key) })}${isPercent(key) ? '<small>%</small>' : ''}${from}</span></label>`;
}

// How the window's Attack divides (the weapon's average roll and Attack increase taken out).
function attackSplit(vm) {
  const split = vm.built.game.split;
  if (!split) return '';
  const parts = t(
    'Attack {total}: the weapon’s average roll {weapon}, other Attack {flat}, Attack increase {increase}.',
    {
      total: fmt(split.total),
      weapon: fmt(split.weapon, 1),
      flat: fmt(split.flat, 1),
      increase: pctText(split.increase),
    },
  );
  return `<p class="calc-note">${esc(parts)}</p>${split.low ? `<p class="calc-warning" role="note">${esc(t('The Attack entered is below the weapon’s average roll with Attack increase. Check the weapon’s range and the Attack.'))}</p>` : ''}`;
}

export function windowSection(vm) {
  const { sheet, source } = vm;
  const w = sheet.window;
  const groups = windowFields
    .map(g => {
      const body = `<div class="calc-window-grid">${g.keys.map(k => field(vm, k)).join('')}</div>`;
      return g.group === 'more'
        ? `<details class="calc-window-more"${g.keys.some(k => w.values[k] !== undefined) ? ' open' : ''}><summary>${esc(groupTitle(g.group))}</summary>${body}</details>`
        : `<fieldset class="calc-window-group"><legend>${esc(groupTitle(g.group))}</legend>${body}${g.group === 'attack' ? attackSplit(vm) : ''}</fieldset>`;
    })
    .join('');
  const plaync = Object.keys(w.values).filter(k => !w.typed.includes(k)).length;
  const tools = `<span class="calc-tools">${source ? actionButton('window-update', t('Update from PLAYNC')) : ''}${w.typed.length ? actionButton('window-clear', source ? t('Back to PLAYNC values') : t('Clear the window'), { kind: 'danger' }) : ''}</span>`;
  const note = source
    ? t(
        'Open the character window in the game and type its values here. Values marked PLAYNC come from the official character page and may differ from the game; a value you type replaces them and stays when the character is loaded again.',
      )
    : t(
        'Open the character window in the game and type its values here. Percent values without the % sign. Leave out buffs: turn them off in the game first, the calculator adds them on the Party tab.',
      );
  const summary = plaync
    ? `<p class="calc-note">${esc(t('{n} values still from PLAYNC, {m} typed from the game.', { n: plaync, m: w.typed.length }))}</p>`
    : '';
  return panel(t('Character window'), `${summary}${groups}`, { tools, note });
}
