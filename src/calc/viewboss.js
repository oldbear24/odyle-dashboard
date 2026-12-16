// Bosses (spec 15, 16): the database with each value's confidence and sources, the reader's own
// values for a boss, and the readiness report against the boss's stat targets.
import { t } from '../i18n.js';
import { difficultyOf } from './catalog.js';
import { bossSources } from './data/bosses.js';
import { partyBuffsOf } from './catalog.js';
import { classNames } from './data/classes.js';
import {
  esc,
  fmt,
  pctText,
  signedPct,
  statLabel,
  statValue,
  numberField,
  textButton,
  panel,
  badge,
  status,
  stepName,
} from './viewkit.js';
import { isPercent } from './stats.js';

// The stats a boss profile lists, in this order (spec 15).
export const bossStats = [
  'accuracyTarget',
  'criticalTarget',
  'defense',
  'evasion',
  'block',
  'criticalResist',
  'criticalDamageTolerance',
  'perfectResist',
  'doubleResist',
  'multiHitResist',
  'damageTolerance',
  'pveDamageTolerance',
  'endurance',
  'hp',
  'enrageSeconds',
];
const typeName = type =>
  ({
    raid: t('Raid'),
    dungeon: t('Dungeon'),
    field: t('Field boss'),
    abyss: t('Abyss'),
    custom: t('Yours'),
    other: t('Other'),
  })[type] ||
  type ||
  '';

const sourceLinks = ids =>
  (ids || [])
    .map(i => bossSources[i])
    .filter(Boolean)
    .map(
      s =>
        `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a> <small>${esc([s.region, s.date].filter(Boolean).join(' · '))}</small></li>`,
    )
    .join('');

function listPanel(vm) {
  const { catalog, sheet } = vm;
  const filter = String(vm.ui.bossFilter || '').toLowerCase();
  const rows = catalog.bosses
    .filter(b => !filter || `${b.name} ${b.location}`.toLowerCase().includes(filter))
    .map(b => {
      const levels = b.difficulties
        .map(d => `${d.name || d.id}${d.combatPower ? ` (${fmt(d.combatPower)})` : ''}`)
        .join(' · ');
      const chosen = sheet.boss?.id === b.id;
      return `<li class="calc-boss${chosen ? ' is-chosen' : ''}"><button type="button" class="calc-boss-pick" data-calc-do="boss-pick" data-calc-arg="${esc(b.id)}" aria-pressed="${chosen}"><strong>${esc(b.name)}</strong><span>${esc(b.location || '')}</span><small>${esc([typeName(b.type), b.partySize ? t('{n} players', { n: b.partySize }) : '', levels].filter(Boolean).join(' · '))}</small></button></li>`;
    })
    .join('');
  const search = `<input class="calc-text" type="search" data-calc-field="ui.bossFilter" value="${esc(vm.ui.bossFilter || '')}" placeholder="${esc(t('Find a boss'))}" aria-label="${esc(t('Find a boss'))}">`;
  return panel(
    t('Boss database'),
    `${search}<ul class="calc-boss-list">${rows || `<li class="calc-note">${t('No boss matches.')}</li>`}</ul>`,
    {
      note: t(
        'NCSOFT publishes no boss stats. The values here are players’ findings with their sources; a value nobody published is unknown, and you can enter your own.',
      ),
    },
  );
}

function profilePanel(vm) {
  const { sheet, built } = vm;
  const boss = built.boss;
  if (!boss)
    return panel(t('Boss'), `<p class="calc-note">${t('Pick a boss to see its values and what you are missing.')}</p>`);
  const d = difficultyOf(boss, sheet.boss?.difficulty);
  const overrides = sheet.boss?.overrides || {};
  const rows = bossStats
    .map(k => {
      const s = d?.stats?.[k];
      const mine = overrides[k];
      const known = s && s.value !== null && s.value !== undefined;
      const value = known ? statValue(k, s.value, 2) : '';
      const sources =
        known && s.sources?.length
          ? `<details><summary>${t('Sources')}</summary><ul class="calc-sources">${sourceLinks(s.sources)}</ul>${s.note ? `<p class="calc-note">${esc(s.note)}</p>` : ''}</details>`
          : '';
      return `<tr${known || mine !== undefined ? '' : ' class="is-empty"'}><th scope="row">${esc(statLabel(k))}</th><td>${known ? esc(k === 'enrageSeconds' ? `${fmt(s.value / 60, 1)} min` : value) : '–'}</td><td>${badge(known ? s.confidence : 'UNKNOWN')}</td><td>${numberField('boss.' + k, mine ?? '', { percent: isPercent(k), label: t('Your value of {stat}', { stat: statLabel(k) }) })}${mine !== undefined ? textButton('boss-clear', '×', k, t('Use the database value')) : ''}</td><td>${sources}</td></tr>`;
    })
    .join('');
  const mechanics = (d?.mechanics || [])
    .map(
      m =>
        `<li><strong>${esc(m.name)}</strong>${m.affectsDamage ? ` <span class="calc-tag">${t('affects damage')}</span>` : ''}<p>${esc(m.effect)}</p></li>`,
    )
    .join('');
  const head = `<p>${esc(boss.location || '')}${d?.combatPower ? ` · ${t('entry Combat Power {n}', { n: fmt(d.combatPower) })}` : ''}</p>${boss.note ? `<p class="calc-note">${esc(boss.note)}</p>` : ''}`;
  return panel(
    `${boss.name}${d?.name ? ' · ' + d.name : ''}`,
    `${head}<div class="calc-scroll"><table class="calc-table"><thead><tr><th scope="col">${t('Stat')}</th><th scope="col">${t('Database')}</th><th scope="col">${t('How sure')}</th><th scope="col">${t('Your value')}</th><th scope="col">${t('Sources')}</th></tr></thead><tbody>${rows}</tbody></table></div>${mechanics ? `<h3>${t('Mechanics')}</h3><ul class="calc-mechanics">${mechanics}</ul>` : ''}${boss.sources?.length ? `<details><summary>${t('Sources of the boss')}</summary><ul class="calc-sources">${sourceLinks(boss.sources)}</ul></details>` : ''}`,
  );
}

// What could close a gap: the gear sources that already give the stat, and the party buffs of the
// database that add it.
function fixes(vm, stat) {
  const sources = new Set();
  for (const e of vm.ev.entries)
    if (
      (e.stat === stat || e.stat === stat + 'Bonus' || e.stat === 'pve' + stat[0].toUpperCase() + stat.slice(1)) &&
      e.source === 'game'
    )
      sources.add(e.note);
  const buffs = [];
  for (const cls of classNames)
    for (const b of partyBuffsOf(vm.catalog, cls))
      if ((b.effects || []).some(e => e.stat === stat || e.stat === stat + 'Bonus' || e.stat === stat + 'Increase'))
        buffs.push(`${b.skill} (${cls})`);
  return { sources: [...sources], buffs };
}

function readinessPanel(vm) {
  const a = vm.ui.analysis;
  if (!vm.built.boss) return '';
  if (!a?.readiness)
    return panel(
      t('Readiness'),
      `<p class="calc-wait"><span class="armory-spinner" aria-hidden="true"></span>${t('Working it out…')}</p>`,
    );
  const best = [...(a.marginal || [])].filter(m => m.gain > 0).sort((x, y) => y.percent - x.percent)[0];
  const bestNote = best
    ? `<p class="calc-note">${esc(t('For comparison, the best single step now is {step}: {p}.', { step: stepName(best), p: signedPct(best.percent) }))}</p>`
    : '';
  const names = {
    gear: t('Gear'),
    soul: t('Soul binding'),
    stones: t('Stones'),
    sets: t('Sets'),
    boards: t('Daevanion'),
    titles: t('Titles'),
    stats: t('Primary and deity stats'),
    exceed: t('Exceed'),
    other: t('Other'),
  };
  const rows = a.readiness
    .map(r => {
      if (r.state === 'unknown')
        return `<li class="calc-ready-row">${status('unknown')}<div><strong>${esc(statLabel(r.id))} ${fmt(r.current)}</strong><p class="calc-note">${t('No known target for this boss. Enter one in the boss’s values if you know it.')}</p></div></li>`;
      const f = fixes(vm, r.id);
      const worth =
        r.state === 'met'
          ? t('Met.')
          : r.gain > 0
            ? t('Closing it adds {p} to the damage.', { p: signedPct(r.percent) })
            : r.id === 'accuracy' &&
                vm.sheet.situation?.position === 'back' &&
                !vm.ev.ctx.formulas.block.params.fromBehind
              ? t(
                  'Hits from behind are never parried, so Accuracy adds nothing there. Set the position to the front to see what it is worth.',
                )
              : t('Closing it adds no damage with the formulas used (capped, or the mechanic is off).');
      const parts = r.parts
        ? t('{stat} {a} · bonus {b} · increase {c} · PvE {d}', {
            stat: statLabel(r.id),
            a: fmt(r.parts.stat),
            b: fmt(r.parts.bonus),
            c: pctText(r.parts.increase),
            d: fmt(r.parts.situational),
          })
        : '';
      return `<li class="calc-ready-row">${status(r.state)}<div><strong>${esc(statLabel(r.id))}: ${fmt(r.current)} / ${fmt(r.target)}</strong>${r.missing ? ` <span>${t('{n} missing', { n: fmt(r.missing) })}</span>` : ''}<p class="calc-note">${esc(parts)}</p><p>${esc(worth)}</p>${r.missing ? `<p class="calc-note">${f.sources.length ? esc(t('Where you get it now: {list}.', { list: f.sources.map(s => names[s] || s).join(', ') })) : ''} ${f.buffs.length ? esc(t('Party buffs that add it: {list}.', { list: f.buffs.join(', ') })) : esc(t('No party buff in the database adds it.'))}</p>` : ''}</div></li>`;
    })
    .join('');
  return panel(t('Readiness'), `<ul class="calc-ready-list">${rows}</ul>${bestNote}`, {
    note: t(
      'Your totals against the boss’s targets, with the party buffs on as set on the Party tab. Green is met, yellow within 5 %, red further, grey unknown.',
    ),
  });
}

export function bossSection(vm) {
  return `<div class="calc-split">${listPanel(vm)}<div>${profilePanel(vm)}${readinessPanel(vm)}</div></div>`;
}
