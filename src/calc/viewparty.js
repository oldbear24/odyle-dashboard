// Party (spec 17–21): the members and the buffs each brings, the uptime mode and stacking rules,
// what applies and what stacking drops, the character's own buffs and consumables, saved parties and
// the ranking of compositions.
import { t } from '../i18n.js';
import { partyBuffsOf, ownBuffsOf } from './catalog.js';
import { classNames } from './data/classes.js';
import { skillSources, stackingRules } from './data/buffs.js';
import {
  esc,
  fmt,
  signedPct,
  statLabel,
  statDelta,
  selectField,
  checkField,
  actionButton,
  textButton,
  panel,
  badge,
  numberField,
  sourceList,
} from './viewkit.js';

const reasonName = r =>
  ({
    same: t('the same buff from another member'),
    category: t('a stronger one of its kind'),
    replaced: t('a buff that replaces it'),
  })[r] || r;
const modeNames = () => [
  ['realistic', t('Realistic uptime (duration of each cooldown)')],
  ['full', t('Always up')],
  ['burst', t('Burst window (all up together)')],
];
const effectText = e =>
  `${e.appliesTo === 'enemy' ? t('Enemy') + ': ' : ''}${statLabel(e.stat)} ${statDelta(e.stat, e.value, 2)}${e.only === 'self' ? ` (${t('caster only')})` : e.only === 'party' ? ` (${t('not the caster')})` : ''}`;

function buffLine(b, checked, path) {
  const times = [
    b.durationSeconds ? t('{s} s', { s: fmt(b.durationSeconds) }) : '',
    b.cooldownSeconds ? t('every {s} s', { s: fmt(b.cooldownSeconds) }) : '',
    b.level ? t('skill level {n}', { n: b.level }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `<li class="calc-buff">${checkField(path, checked, b.skill || b.id)}<span>${esc((b.effects || []).map(effectText).join(', '))}</span><small>${esc(times)}${b.stackCategory ? ` · ${esc(t('kind: {k}', { k: b.stackCategory }))}` : ''}${b.conditions?.length ? ` · ${esc(b.conditions.join('; '))}` : ''}</small>${badge(b.custom ? 'USER' : b.confidence)}${sourceList((b.sources || []).map(i => skillSources[i]))}</li>`;
}

function membersPanel(vm) {
  const { sheet, catalog } = vm;
  const classes = classNames.map(c => [c, c]);
  const members = sheet.party.members
    .map(m => {
      const buffs = partyBuffsOf(catalog, m.class);
      return `<li class="calc-member"><div class="calc-row">${selectField(`member.${m.id}.class`, m.class, classes, t('Class'))}${textButton('member-remove', t('Remove'), m.id)}</div>${buffs.length ? `<ul class="calc-buffs">${buffs.map(b => buffLine(b, m.buffs.includes(b.id), `buff.${m.id}.${b.id}`)).join('')}</ul>` : `<p class="calc-note">${t('The database has no party buff of this class yet. Add your own on the Data tab.')}</p>`}</li>`;
    })
    .join('');
  const rules = `<div class="calc-context-checks">${checkField('party.rules.sameSkill', sheet.party.rules.sameSkill, t('The same buff from two members counts once'))}${checkField('party.rules.category', sheet.party.rules.category, t('Only the strongest of one kind counts'))}${checkField('party.rules.replaces', sheet.party.rules.replaces, t('Buffs that replace others switch them off'))}</div>`;
  const tools = actionButton('member-add', t('Add a member'));
  return panel(
    t('Party members'),
    `<div class="calc-row"><label><span>${t('Uptime')}</span>${selectField('party.uptimeMode', sheet.party.uptimeMode, modeNames(), t('Uptime'))}</label></div>${rules}${members ? `<ol class="calc-members">${members}</ol>` : `<p class="calc-note">${t('No members yet: the character fights alone.')}</p>`}`,
    {
      tools,
      note: t(
        'Realistic uptime counts each buff for the share of time it is up (10 s every 30 s is a third). Rules the game has not confirmed can be switched off.',
      ),
    },
  );
}

function appliedPanel(vm) {
  const { ev, catalog } = vm;
  const active = ev.buffs.active
    .map(a => {
      const b = catalog.buffs[a.buff.id] || a.buff;
      const member = vm.sheet.party.members.find(m => m.id === a.from);
      return `<li>${esc(b.skill || b.id)} <small>${esc(member ? member.class : t('you'))} · ${esc(t('up {p}', { p: signedPct(a.uptime, 0).replace('+', '') }))}</small></li>`;
    })
    .join('');
  const dropped = ev.buffs.dropped
    .map(
      d =>
        `<li>${esc(d.buff.skill || d.buff.id)} <small>${esc(t('left out: {why}', { why: reasonName(d.reason) }))}</small></li>`,
    )
    .join('');
  const party = ev.layers.party.values,
    own = ev.layers.temporary.values;
  const statRows = [...new Set([...Object.keys(party), ...Object.keys(own)])]
    .map(
      k =>
        `<tr><th scope="row">${esc(statLabel(k))}</th><td>${party[k] ? esc(statDelta(k, party[k])) : ''}</td><td>${own[k] ? esc(statDelta(k, own[k])) : ''}</td></tr>`,
    )
    .join('');
  const enemy = Object.entries(ev.enemy)
    .filter(
      ([k, v]) =>
        v && !Object.prototype.hasOwnProperty.call(vm.built.model.enemy.base || {}, k) && k !== 'accuracyTarget',
    )
    .map(([k, v]) => `<li>${esc(statLabel(k))} ${esc(statDelta(k, v))}</li>`)
    .join('');
  return panel(
    t('What applies'),
    `${active ? `<ul class="calc-chips">${active}</ul>` : `<p class="calc-note">${t('No buff applies.')}</p>`}${dropped ? `<h3>${t('Left out by the stacking rules')}</h3><ul class="calc-chips is-muted">${dropped}</ul>` : ''}${statRows ? `<table class="calc-table"><thead><tr><th scope="col">${t('Stat')}</th><th scope="col">${t('Party')}</th><th scope="col">${t('Own buffs')}</th></tr></thead><tbody>${statRows}</tbody></table>` : ''}${enemy ? `<h3>${t('On the enemy')}</h3><ul class="calc-chips">${enemy}</ul>` : ''}`,
  );
}

function ownPanel(vm) {
  const { sheet, catalog, answer } = vm;
  const own = ownBuffsOf(catalog, answer.profile.class);
  const consumables = catalog.consumables;
  const body = `${own.length ? `<ul class="calc-buffs">${own.map(b => buffLine(b, sheet.own.includes(b.id), `own.${b.id}`)).join('')}</ul>` : `<p class="calc-note">${t('The database has no own buff of this class yet.')}</p>`}<h3>${t('Consumables')}</h3>${consumables.length ? `<ul class="calc-buffs">${consumables.map(c => `<li class="calc-buff">${checkField(`cons.${c.id}`, sheet.consumables.includes(c.id), c.name)}<span>${esc((c.effects || []).map(effectText).join(', '))}</span>${badge('USER')}</li>`).join('')}</ul>` : `<p class="calc-note">${t('No consumables yet. Add the ones you use on the Data tab.')}</p>`}`;
  return panel(t('Your own buffs and consumables'), body, {
    note: t(
      'Own buffs switched on here count as always up. A skill in the rotation can apply one only while it lasts.',
    ),
  });
}

function savedPanel(vm) {
  const saved = vm.sheet.party.saved;
  const list = saved
    .map(
      (p, i) =>
        `<li><strong>${esc(p.name)}</strong> <small>${esc(p.classes.join(', ') || t('alone'))}</small> ${textButton('party-load', t('Use'), i)} ${textButton('party-forget', t('Forget'), i)}</li>`,
    )
    .join('');
  return panel(
    t('Saved parties'),
    `<div class="calc-row"><input class="calc-text" type="text" maxlength="40" data-calc-field="draft.partyName" value="${esc(vm.ui.draft.partyName || '')}" placeholder="${esc(t('Name'))}" aria-label="${esc(t('Name of the party'))}">${actionButton('party-save', t('Save this party'))}</div>${list ? `<ul class="calc-saved">${list}</ul>` : ''}`,
  );
}

function rankingPanel(vm) {
  const ui = vm.ui,
    r = ui.ranking;
  const classes = `<fieldset class="calc-context-checks"><legend>${t('Classes to choose from')}</legend>${classNames.map(c => checkField(`ui.partyClass.${c}`, !ui.partyClasses.length || ui.partyClasses.includes(c), c)).join('')}</fieldset>`;
  const controls = `<div class="calc-row"><label><span>${t('Party size')}</span>${numberField('ui.partySize', ui.partySize, { label: t('Party size'), min: 2, max: 10, step: 1 })}</label><label><span>${t('Most of one class')}</span>${numberField('ui.maxSame', ui.maxSame, { label: t('Most of one class'), min: 1, max: 4, step: 1 })}</label>${actionButton('party-rank', t('Rank parties'), { kind: 'primary' })}</div>${classes}`;
  let body = '';
  if (r?.running)
    body = `<p class="calc-wait"><span class="armory-spinner" aria-hidden="true"></span>${t('Working it out…')}</p>`;
  else if (r?.error) body = `<p class="calc-note">${esc(r.error)}</p>`;
  else if (r?.compositions)
    body = `<p class="calc-note">${t('{n} compositions tried. Alone: {v}.', { n: fmt(r.tried), v: fmt(r.alone) })}</p><ol class="calc-ranking">${r.compositions
      .map(
        (c, i) =>
          `<li><div><strong>${esc(c.classes.join(', '))}</strong> <span>${esc(signedPct(c.percent))}</span></div><small>${esc(t('{n} buffs apply', { n: c.buffs.length }))}${c.dropped.length ? ' · ' + esc(t('{n} left out by stacking', { n: c.dropped.length })) : ''} · ${c.tank ? t('has a tank') : t('no tank')} · ${c.healer ? t('has a healer') : t('no healer')}</small> ${textButton('party-apply', t('Use this party'), i)}</li>`,
      )
      .join('')}</ol>`;
  return panel(t('Best parties for your damage'), controls + body, {
    note: t(
      'Ranked by what the buffs of each composition add to your damage, from the buffs in the database. Survivability is listed apart: the highest damage is not always the best raid.',
    ),
  });
}

// The game's own stacking rules, as the skills' tooltips state them (data/buffs.js).
function rulesPanel() {
  if (!stackingRules.length) return '';
  return panel(
    t('Stacking rules of the game'),
    `<ul class="calc-rules">${stackingRules.map(r => `<li>${badge(r.confidence)} ${esc(r.rule)}${sourceList(r.sources.map(i => skillSources[i]))}</li>`).join('')}</ul>`,
    {
      note: t(
        'What the skills’ tooltips and patch notes say about buffs that do not stack. The rules above put them in force; a rule the game has not stated is the calculator’s assumption.',
      ),
    },
  );
}

export function partySection(vm) {
  return `<div class="calc-split">${membersPanel(vm)}<div>${appliedPanel(vm)}${ownPanel(vm)}</div></div>${savedPanel(vm)}${rankingPanel(vm)}${rulesPanel()}`;
}
