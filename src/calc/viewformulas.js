// Formulas (spec 1, 29, 30): every formula the calculator uses with its expression, how sure it is,
// its sources and its variants, the parameters the reader may change and how the damage modifiers
// stack. A change applies to every character in this browser.
import { t } from '../i18n.js';
import { formulaList, configured, paramDefs, modifierDefs, stackingGroups } from './formulas.js';
import { referenceOf } from './references.js';
import { esc, numberField, selectField, actionButton, textButton, panel, badge, statLabel } from './viewkit.js';

const paramName = name =>
  ({
    exponent: t('Exponent'),
    powerShardBoost: t('Power Shard multiplier'),
    factor: t('Factor'),
    constant: t('Constant'),
    after: t('Defence after the modifiers'),
    slope: t('Per point'),
    floor: t('At least'),
    cap: t('At most'),
    kept: t('A parried hit keeps'),
    scale: t('Scale'),
    midpoint: t('Midpoint'),
    perPoint: t('Per point'),
    base: t('Base'),
    perDefense: t('Per point of Critical Damage Defense'),
    ratio: t('Share'),
    pve: t('PvE'),
    pvp: t('PvP'),
    share: t('Share dealt in PvP'),
    continuation: t('Chance of each further extra hit'),
    extra1: t('1 extra hit adds'),
    extra2: t('2 extra hits add'),
    extra3: t('3 extra hits add'),
    extra4: t('4 extra hits add'),
    perfectVsCritical: t('Perfect and critical'),
    doubleVsCritical: t('Double and critical'),
    doubleVsPerfect: t('Double and perfect'),
    step: t('Rounded up to'),
    minimum: t('At least (s)'),
  })[name] || name;
const choiceName = c =>
  ({ before: t('before'), after: t('after'), independent: t('independent'), exclusive: t('never together') })[c] || c;
const groupName = g =>
  ({ damage: t('Damage'), taken: t('Damage taken'), 'separate-1': t('Separate 1'), 'separate-2': t('Separate 2') })[
    g
  ] || g;

function params(id, variantId, config) {
  const defs = paramDefs(id, variantId),
    now = configured(config, id).params;
  const mine = config?.params?.[id] || {};
  return Object.entries(defs)
    .map(([name, d]) => {
      const path = `cfg.param.${id}.${name}`;
      const input = d.choice
        ? selectField(
            path,
            now[name],
            d.choice.map((c, i) => [i, choiceName(c)]),
            paramName(name),
          )
        : numberField(path, mine[name] ?? '', {
            percent: d.percent,
            label: paramName(name),
            min: d.percent ? d.min * 100 : d.min,
            max: d.percent ? d.max * 100 : d.max,
            placeholder: d.percent ? `${Math.round(d.value * 1e6) / 1e4}` : String(d.value),
          });
      return `<label><span>${esc(paramName(name))}${d.percent ? ' (%)' : ''}</span>${input}${mine[name] !== undefined && !d.choice ? badge('USER') : ''}</label>`;
    })
    .join('');
}

function formulaCard(f, config) {
  const c = configured(config, f.id);
  const ref = referenceOf(f.id, c.variantId);
  const variants = Object.keys(f.variants);
  const changed =
    Boolean(config?.variants?.[f.id] && config.variants[f.id] !== f.fallback) ||
    Object.keys(config?.params?.[f.id] || {}).length > 0;
  const choose =
    variants.length > 1
      ? `<label><span>${t('Variant')}</span>${selectField(
          `cfg.variant.${f.id}`,
          c.variantId,
          variants.map(v => [v, referenceOf(f.id, v).name || v]),
          t('Variant'),
        )}</label>`
      : '';
  const sources = ref.sources.length
    ? `<details><summary>${t('Sources')}</summary><ul class="calc-sources">${ref.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>${s.date ? ` <small>${esc(s.date)}</small>` : ''}</li>`).join('')}</ul></details>`
    : '';
  const p = params(f.id, c.variantId, config);
  return `<article class="calc-formula" id="calc-formula-${esc(f.id)}"><header><h3>${esc(ref.formulaName || f.id)}</h3>${badge(ref.confidence)}${changed ? ` ${badge('USER')} ${textButton('cfg-reset-one', t('Defaults'), f.id)}` : ''}</header>${ref.expression ? `<p class="calc-expression"><code>${esc(ref.expression)}</code></p>` : ''}${ref.note ? `<p class="calc-note">${esc(ref.note)}</p>` : ''}${choose || p ? `<div class="calc-fields">${choose}${p}</div>` : ''}${sources}</article>`;
}

function stackingPanel(config) {
  const groups = stackingGroups.map(g => [g, groupName(g)]);
  const rows = modifierDefs
    .map(
      m =>
        `<tr><th scope="row">${esc(statLabel(m.stat))}${m.enemy ? ` <small>${t('the enemy’s')}</small>` : ''}</th><td>${selectField(`cfg.stack.${m.id}`, config?.stacking?.[m.id] || 'damage', groups, t('Group of {stat}', { stat: statLabel(m.stat) }))}</td></tr>`,
    )
    .join('');
  return panel(
    t('How the damage modifiers stack'),
    `<table class="calc-table"><thead><tr><th scope="col">${t('Modifier')}</th><th scope="col">${t('Group')}</th></tr></thead><tbody>${rows}</tbody></table>`,
    {
      note: t(
        'Modifiers in one group add up; the groups multiply. Two boosts of 10 % in one group give 20 %, in two groups 21 %. Not published: an assumption, all in one group.',
      ),
    },
  );
}

export function formulasSection(vm) {
  const config = vm.store.config;
  const cards = formulaList.map(f => formulaCard(f, config)).join('');
  const tools = config ? actionButton('cfg-reset', t('All formulas to their defaults')) : '';
  return `${panel(t('Formula reference'), `<div class="calc-formulas">${cards}</div>`, {
    tools,
    note: t(
      'NCSOFT publishes no damage formula for AION 2. Verified means published or repeatably measured, observed means players measured it, unknown is the calculator’s assumption. Changes here apply to every character in this browser.',
    ),
  })}${stackingPanel(config)}`;
}
