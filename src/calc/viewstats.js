// Stats & gear (spec 4, 5, 20): the loadouts, every stat in its layers (game, the loadout, party,
// consumables, own buffs, final) with where each point comes from, the gear with item swaps, and two
// loadouts compared.
import { t } from '../i18n.js';
import { statDefs, statGroupOrder, layerNames, itemLines, isPercent } from './stats.js';
import { slotLabel } from '../armory.js';
import {
  esc,
  fmt,
  statLabel,
  groupLabel,
  statValue,
  statDelta,
  statField,
  numberField,
  textField,
  selectField,
  actionButton,
  textButton,
  panel,
  signedPct,
  badge,
  loadoutName,
} from './viewkit.js';
import { loadoutOf, modelSheet } from './sheet.js';
import { compareLoadouts } from './optimizer.js';
import { contributionName } from './viewdamage.js';

const sourceNames = () => ({
  gear: t('Gear'),
  exceed: t('Exceed'),
  soul: t('Soul binding'),
  stones: t('Stones'),
  sets: t('Sets'),
  boards: t('Daevanion'),
  titles: t('Titles'),
  stats: t('Primary and deity stats'),
  other: t('Other'),
  manual: t('Your change'),
  override: t('In-game value'),
});
const layerTitles = () => ({
  game: t('Game'),
  equipment: t('Loadout'),
  party: t('Party'),
  consumables: t('Consumables'),
  temporary: t('Own buffs'),
});

function loadoutPanel(vm) {
  const { sheet } = vm;
  const l = loadoutOf(sheet);
  const others = [['', t('Nothing')], ...sheet.loadouts.filter(x => x.id !== l.id).map(x => [x.id, loadoutName(x)])];
  const tools = `<span class="calc-tools">${actionButton('loadout-new', t('New'))}${actionButton('loadout-copy', t('Copy'))}${sheet.loadouts.length > 1 ? actionButton('loadout-delete', t('Delete'), { kind: 'danger' }) : ''}</span>`;
  const body = `<div class="calc-row"><label><span>${t('Name')}</span>${textField('loadout.name', loadoutName(l), t('Name'))}</label><label><span>${t('Compare with')}</span>${selectField('pick.compare', sheet.compare, others, t('Compare with'))}</label></div>${sheet.compare ? comparison(vm) : ''}`;
  return panel(t('Loadouts'), body, {
    tools,
    note: t(
      'A loadout is a set of changes to the game values: your own stat changes, items swapped in and values the game shows that the armory does not list. The game values stay as they are.',
    ),
  });
}

function comparison(vm) {
  const { sheet, catalog, store, answer } = vm;
  const a = modelSheet(sheet, answer.profile, store, catalog).model;
  const other = loadoutOf(sheet, sheet.compare);
  const b = modelSheet(sheet, answer.profile, store, catalog, sheet.compare).model;
  const r = compareLoadouts(a, catalog, a.loadout, b.loadout);
  const better = r.difference > 0 ? loadoutName(other) : r.difference < 0 ? loadoutName(loadoutOf(sheet)) : '';
  const verdict = better
    ? t('{name} does {p} more {what} against this boss.', {
        name: better,
        p: signedPct(Math.abs(r.percent)).replace('+', ''),
        what: r.a.kind === 'dps' ? t('DPS') : t('damage'),
      })
    : t('Both do the same damage here.');
  const rows = r.stats
    .slice(0, 30)
    .map(
      s =>
        `<tr><th scope="row">${esc(statLabel(s.stat))}</th><td>${esc(statValue(s.stat, s.a))}</td><td>${esc(statValue(s.stat, s.b))}</td><td>${esc(statDelta(s.stat, s.b - s.a))}</td></tr>`,
    )
    .join('');
  const contributions = Object.entries(r.contributions)
    .filter(([, v]) => Math.abs(v) > 0.5)
    .map(
      ([k, v]) =>
        `<li>${esc(contributionName(k))} <strong>${esc(fmt(v) === '0' ? '0' : (v > 0 ? '+' : '−') + fmt(Math.abs(v)))}</strong></li>`,
    )
    .join('');
  return `<div class="calc-compare"><p class="calc-verdict">${esc(verdict)}</p><dl class="calc-mini"><div><dt>${esc(loadoutName(loadoutOf(sheet)))}</dt><dd>${fmt(r.a.score)}</dd></div><div><dt>${esc(loadoutName(other))}</dt><dd>${fmt(r.b.score)}</dd></div><div><dt>${t('Difference')}</dt><dd>${esc(signedPct(r.percent))}</dd></div></dl>${contributions ? `<ul class="calc-chips">${contributions}</ul>` : ''}${rows ? `<table class="calc-table"><thead><tr><th scope="col">${t('Stat')}</th><th scope="col">${esc(loadoutName(loadoutOf(sheet)))}</th><th scope="col">${esc(loadoutName(other))}</th><th scope="col">${t('Change')}</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="calc-note">${t('The two loadouts have the same stats.')}</p>`}</div>`;
}

// The sources of a stat's final value, as a list under its name.
function sources(vm, key) {
  const names = sourceNames();
  const out = new Map();
  for (const e of vm.ev.entries) {
    if (e.stat !== key || !e.value) continue;
    let label;
    if (e.source === 'game') label = names[e.note] || e.note;
    else if (e.source === 'party' || e.source === 'temporary') {
      const [id, from] = String(e.note).split('|');
      const buff = vm.catalog.buffs[id];
      const member = vm.sheet.party.members.find(m => m.id === from);
      label = `${buff?.skill || id}${member ? ` (${member.class})` : ''}`;
    } else if (e.source === 'equipment')
      label = String(e.note).startsWith('swap:')
        ? t('Swapped item ({slot})', { slot: slotLabel(String(e.note).slice(5)) })
        : names[e.note] || (String(e.note).startsWith('optimizer:') ? t('Optimizer pick') : e.note || t('Loadout'));
    else label = vm.catalog.consumables.find(c => c.id === e.note)?.name || e.note;
    out.set(label, (out.get(label) || 0) + e.value);
  }
  return [...out].map(([label, v]) => `<li>${esc(label)} <span>${esc(statDelta(key, v))}</span></li>`).join('');
}

function statTable(vm) {
  const { ev } = vm;
  const l = loadoutOf(vm.sheet);
  const manual = new Map(l.changes.filter(c => c.note === 'manual').map(c => [c.stat, c.value]));
  const titles = layerTitles();
  const groups = statGroupOrder
    .map(group => {
      const defs = statDefs.filter(d => d.group === group);
      const rows = defs
        .filter(d => group !== 'defence' || ev.values[d.key] || manual.has(d.key) || l.overrides[d.key] !== undefined)
        .map(d => {
          const by = ev.by[d.key] || {};
          const list = sources(vm, d.key);
          const cell = layer =>
            by[layer] ? esc(layer === 'game' ? statValue(d.key, by[layer]) : statDelta(d.key, by[layer])) : '';
          return `<tr${ev.values[d.key] ? '' : ' class="is-empty"'}><th scope="row">${list ? `<details><summary>${esc(statLabel(d.key))}</summary><ul class="calc-sources">${list}</ul></details>` : esc(statLabel(d.key))}</th><td>${cell('game')}</td><td>${statField('change.' + d.key, d.key, manual.get(d.key) ?? '', t('Your change to {stat}', { stat: statLabel(d.key) }))}</td><td>${cell('party')}</td><td>${cell('consumables')}</td><td>${cell('temporary')}</td><td class="calc-final">${esc(statValue(d.key, ev.values[d.key] || 0))}</td><td>${numberField('override.' + d.key, l.overrides[d.key] ?? '', { percent: isPercent(d.key), label: t('In-game value of {stat}', { stat: statLabel(d.key) }), placeholder: '' })}</td><td>${manual.has(d.key) || l.overrides[d.key] !== undefined ? textButton('change-clear', '×', d.key, t('Undo your changes to {stat}', { stat: statLabel(d.key) })) : ''}</td></tr>`;
        })
        .join('');
      return rows
        ? `<tbody><tr class="calc-group"><th colspan="9" scope="rowgroup">${esc(groupLabel(group))}</th></tr>${rows}</tbody>`
        : '';
    })
    .join('');
  const head = `<thead><tr><th scope="col">${t('Stat')}</th><th scope="col">${esc(titles.game)}</th><th scope="col">${t('Your change')}</th><th scope="col">${esc(titles.party)}</th><th scope="col">${esc(titles.consumables)}</th><th scope="col">${esc(titles.temporary)}</th><th scope="col">${t('Final')}</th><th scope="col">${t('In-game value')}</th><th scope="col"><span class="sr-only">${t('Undo')}</span></th></tr></thead>`;
  return panel(
    t('Stats'),
    `<div class="calc-scroll"><table class="calc-table calc-stats">${head}${groups}</table></div>`,
    {
      note: t(
        'Game: what the armory adds up from gear, stones, sets, Daevanion, titles and primary and deity stats. Your change adds to it. In-game value: the total your character window shows, which replaces the game value when the armory misses a source. Open a stat to see where each point comes from.',
      ),
    },
  );
}

function gearPanel(vm) {
  const l = loadoutOf(vm.sheet);
  const gear = (vm.answer.profile.gear || []).filter(g => g.detail);
  const rows = gear
    .map(g => {
      const swap = l.items.find(x => x.slot === g.slot);
      const lines = itemLines(g)
        .slice(0, 6)
        .map(x => `${statLabel(x.stat)} ${statValue(x.stat, x.value, 1)}`)
        .join(' · ');
      return `<li class="calc-gear${swap ? ' is-swapped' : ''}"><div><small>${esc(slotLabel(g.slot))}</small><strong>${esc(g.name)}</strong><span>${esc(lines)}</span></div>${swap ? textButton('swap-remove', t('Wear it again'), g.slot) : textButton('swap-start', t('Swap'), g.slot, t('Put another item in {slot}', { slot: slotLabel(g.slot) }))}${swap ? swapEditor(swap) : ''}</li>`;
    })
    .join('');
  return panel(t('Gear'), `<ul class="calc-gear-list">${rows}</ul>`, {
    note: t('Swap an item to try another in its place: its lines replace the worn item’s in this loadout only.'),
  });
}
function swapEditor(swap) {
  const options = statDefs.map(d => [d.key, statLabel(d.key)]);
  const lines = swap.lines
    .map(
      (x, i) =>
        `<li>${selectField(`swap.${swap.slot}.${i}.stat`, x.stat, options, t('Stat'))}${numberField(`swap.${swap.slot}.${i}.value`, x.value, { label: t('Value'), percent: isPercent(x.stat) })}${isPercent(x.stat) ? '<small>%</small>' : ''}${textButton('swap-line-remove', '×', `${swap.slot}:${i}`, t('Remove the line'))}</li>`,
    )
    .join('');
  return `<div class="calc-swap"><label><span>${t('Item')}</span>${textField(`swap.${swap.slot}.name`, swap.name, t('Item'))}</label><ul>${lines}</ul>${textButton('swap-line-add', t('Add a line'), swap.slot)} ${badge('USER')}</div>`;
}

function unmapped(vm) {
  const list = vm.built.game.unmapped;
  if (!list.length) return '';
  return `<details class="calc-unmapped"><summary>${t('Lines the calculator does not use ({n})', { n: list.length })}</summary><p class="calc-note">${t('Primary and deity stats count through what they give (Might gives Attack increase). The others change no damage in the formulas used.')}</p><ul class="calc-chips">${list.map(u => `<li>${esc(u.name)}${u.percent ? ' %' : ''} <small>${esc(fmt(u.value, 1))}${u.percent ? ' %' : ''}</small></li>`).join('')}</ul></details>`;
}

export function statsSection(vm) {
  return loadoutPanel(vm) + statTable(vm) + gearPanel(vm) + unmapped(vm) + layerNote();
}
const layerNote = () =>
  `<p class="calc-note">${esc(layerNames.map(n => layerTitles()[n]).join(' → '))} → ${t('Final')}</p>`;
