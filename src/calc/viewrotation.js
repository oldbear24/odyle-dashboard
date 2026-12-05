// Rotation (spec 25, 28): the skills by priority with their times, the fight's length and resource,
// and what the fight gives: damage, DPS, peak, each skill's share, time spent and buff uptime.
import { t } from '../i18n.js';
import { rotationOf } from './model.js';
import { ownBuffsOf } from './catalog.js';
import { encounterLengths } from './rotation.js';
import {
  esc,
  fmt,
  pctText,
  numberField,
  textField,
  selectField,
  checkField,
  actionButton,
  textButton,
  panel,
  badge,
  bars,
  line,
  timeline,
} from './viewkit.js';

function skillsPanel(vm) {
  const { sheet, built, catalog, profile } = vm;
  const own = ownBuffsOf(catalog, profile.class);
  const buffOptions = [['', t('None')], ...own.map(b => [b.id, b.skill || b.id])];
  const values = built.model.rotation.skills;
  const rows = sheet.rotation.skills
    .map((r, i) => {
      const s = values[i] || r;
      const editable = r.source === 'own';
      const f = field => (editable ? `rot.${i}.${field}` : `skill.${r.id}.${field}`);
      return `<tr${r.enabled === false ? ' class="is-empty"' : ''}><td>${checkField(`rot.${i}.enabled`, r.enabled !== false, t('Use'))}</td><th scope="row">${editable ? textField(`rot.${i}.name`, r.name, t('Name')) : esc(s.name || r.name)} ${badge(editable ? 'USER' : s.edited ? 'USER' : s.confidence || 'UNKNOWN')}</th><td>${numberField(f('coefficient'), s.coefficient, { percent: true, label: t('Attack coefficient'), step: 1 })}</td><td>${numberField(f('hits'), s.hits, { label: t('Hits'), min: 1, step: 1 })}</td><td>${numberField(f('castSeconds'), s.castSeconds, { label: t('Cast time'), step: 0.05 })}</td><td>${numberField(f('animationSeconds'), s.animationSeconds, { label: t('Animation'), step: 0.05 })}</td><td>${numberField(f('cooldownSeconds'), s.cooldownSeconds, { label: t('Cooldown'), step: 0.5 })}</td><td>${numberField(f('cost'), s.cost, { label: t('Resource cost'), step: 1 })}</td><td>${own.length ? selectField(`rot.${i}.buff`, r.buff || '', buffOptions, t('Applies')) : ''}</td><td class="calc-order">${textButton('rot-up', '↑', i, t('Higher priority'))}${textButton('rot-down', '↓', i, t('Lower priority'))}${textButton('rot-remove', '×', i, t('Remove'))}</td></tr>`;
    })
    .join('');
  const skills = built.skills.map(s => [s.id, s.name]);
  const add = skills.length
    ? `${selectField('draft.rotationSkill', vm.ui.draft.rotationSkill || skills[0][0], skills, t('Skill to add'))}${actionButton('rot-add', t('Add'))}`
    : '';
  const head = `<thead><tr><th scope="col">${t('Use')}</th><th scope="col">${t('Skill')}</th><th scope="col">${t('Coefficient %')}</th><th scope="col">${t('Hits')}</th><th scope="col">${t('Cast s')}</th><th scope="col">${t('Animation s')}</th><th scope="col">${t('Cooldown s')}</th><th scope="col">${t('Cost')}</th><th scope="col">${t('Applies')}</th><th scope="col">${t('Priority')}</th></tr></thead>`;
  return panel(
    t('Skills by priority'),
    `<div class="calc-row">${add}${profile.own ? '' : actionButton('rot-equipped', t('Skills on the bar'))}${actionButton('rot-own', t('Own skill'))}</div>${rows ? `<div class="calc-scroll"><table class="calc-table calc-rotation">${head}<tbody>${rows}</tbody></table></div>` : `<p class="calc-note">${profile.own ? t('No skills yet. Add the skills you use, in the order you use them.') : t('No skills yet. “Skills on the bar” adds those PLAYNC lists as equipped.')}</p>`}`,
    {
      note: t(
        'Each moment the first skill that is ready and affordable is used. Changes to a skill’s values here change it everywhere in this calculator. Skills the database does not know start as one hit of 100 % with a 1-second animation and no cooldown.',
      ),
    },
  );
}

function fightPanel(vm) {
  const r = vm.sheet.rotation;
  const lengths = encounterLengths
    .map(s =>
      actionButton('rot-length', t('{s} s', { s }), { arg: s, kind: r.seconds === s ? 'primary' : 'secondary' }),
    )
    .join('');
  const resource = r.resource || { max: 0, start: 0, regen: 0 };
  return panel(
    t('Fight'),
    `<div class="calc-row"><span class="calc-tools">${lengths}</span><label><span>${t('Length (s)')}</span>${numberField('rot.seconds', r.seconds, { label: t('Length (s)'), min: 5, max: 3600, step: 5 })}</label></div><div class="calc-row"><label><span>${t('Resource at most')}</span>${numberField('rot.resource.max', resource.max, { label: t('Resource at most'), min: 0, step: 1 })}</label><label><span>${t('At the start')}</span>${numberField('rot.resource.start', resource.start, { label: t('At the start'), min: 0, step: 1 })}</label><label><span>${t('Back per second')}</span>${numberField('rot.resource.regen', resource.regen, { label: t('Back per second'), min: 0, step: 0.5 })}</label></div><div class="calc-context-checks">${checkField('ui.rotationRandom', vm.ui.rotationRandom, t('Random rolls (seeded) instead of expected damage'))}</div>`,
    { note: t('Leave the resource at 0 when skills cost nothing that matters.') },
  );
}

function resultPanel(vm) {
  const fight = rotationOf(vm.built.model, vm.catalog, { random: vm.ui.rotationRandom ? vm.ui.seed || 'odyle' : null });
  if (!fight) return '';
  const skills = [...fight.skills]
    .filter(s => s.casts)
    .sort((a, b) => b.damage - a.damage)
    .map(s => ({
      label: s.name,
      value: s.damage,
      text: fmt(s.damage),
      note: `${t('{n}×', { n: fmt(s.casts) })} · ${pctText(s.share)}`,
    }));
  const time = [
    [t('Casting'), fight.casting],
    [t('Animations'), fight.animating],
    [t('Waiting for cooldowns'), fight.waiting],
  ];
  const buffs = fight.uptimes.map(u => {
    const b = vm.catalog.buffs[u.id];
    return { label: b?.skill || u.id, windows: u.windows, note: pctText(u.uptime, 0) };
  });
  return panel(
    t('Result'),
    `<dl class="calc-mini"><div><dt>${t('Damage')}</dt><dd>${fmt(fight.total)}</dd></div><div><dt>${t('DPS')}</dt><dd>${fmt(fight.dps)}</dd></div><div><dt>${t('Peak DPS (5 s)')}</dt><dd>${fmt(fight.peak)}</dd></div>${time.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${fmt(v, 1)} s</dd></div>`).join('')}</dl>${bars(skills, { title: t('Damage per skill'), valueLabel: t('Damage') })}${line(
      fight.overTime.map(p => ({ x: p.second, y: p.dps })),
      { title: t('DPS so far') },
    )}${buffs.length ? timeline(buffs, fight.seconds, { title: t('Buff uptime') }) : ''}`,
  );
}

export function rotationSection(vm) {
  return skillsPanel(vm) + fightPanel(vm) + resultPanel(vm);
}
