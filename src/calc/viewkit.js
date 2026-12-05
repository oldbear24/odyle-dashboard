// What the calculator's pages share (src/calc/view*.js): numbers as the reader's language writes
// them, stat names, confidence badges, form fields bound to the sheet (app/calc.js reads
// data-calc-field paths) and small charts. Charts carry one series in the accent colour, a title
// that names it, a hover readout on each mark and a table of the same numbers; colour never says
// anything on its own.
import { t, language, locale } from '../i18n.js';
import { escape as esc } from '../model.js';
import { isPercent, shown } from './stats.js';

export { esc };
// A number with up to `digits` decimals in the reader's language.
export const fmt = (n, digits = 0) =>
  Number.isFinite(Number(n))
    ? Number(n).toLocaleString(locale(), { maximumFractionDigits: digits, minimumFractionDigits: 0 })
    : '–';
// A share as a percent: 0.1234 → "12.3 %".
export const pctText = (n, digits = 1) => (Number.isFinite(Number(n)) ? `${fmt(Number(n) * 100, digits)} %` : '–');
// A signed share: "+1.2 %", "−0.4 %".
export const signedPct = (n, digits = 2) =>
  Number.isFinite(Number(n)) ? `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n) * 100, digits)} %` : '–';
export const signed = (n, digits = 0) =>
  Number.isFinite(Number(n)) ? `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n), digits)}` : '–';
// A stat's value as the game writes it: "1,234" or "12.5 %".
export const statValue = (key, value, digits = 2) =>
  isPercent(key) ? `${fmt(shown(key, value), digits)} %` : fmt(value, digits);
export const statDelta = (key, value, digits = 2) =>
  isPercent(key) ? `${signed(shown(key, value), digits)} %` : signed(value, digits);

// Text kept in two languages in the calculator's data ({ en, cs }, or plain English).
export const pick = text => (text && typeof text === 'object' ? text[language()] || text.en || '' : String(text ?? ''));

// The calculator's names of its stats, as PLAYNC's Global pages name them.
export function statLabel(key) {
  return (
    {
      weaponMin: t('Weapon attack (minimum)'),
      weaponMax: t('Weapon attack (maximum)'),
      attack: t('Attack'),
      attackIncrease: t('Attack increase'),
      attackBonus: t('Attack Bonus'),
      pveAttack: t('PvE Attack'),
      bossAttack: t('Boss Attack'),
      pvpAttack: t('PvP Attack'),
      speciesAttack: t('Species Attack'),
      weaponDamageBoost: t('Weapon Damage Boost'),
      powerShardDamage: t('Power Shard Damage Bonus'),
      critical: t('Critical Hit'),
      criticalIncrease: t('Critical Hit increase'),
      pveCritical: t('PvE Critical Hit'),
      pvpCritical: t('PvP Critical Hit'),
      frontCritical: t('Front Attack Critical Hit'),
      backCritical: t('Back Attack Critical Hit'),
      criticalDamageBoost: t('Critical Damage Boost'),
      perfectChance: t('Perfect Chance'),
      doubleChance: t('Double Chance'),
      multiHitChance: t('Multi-hit Chance'),
      damageBoost: t('Damage Boost'),
      pveDamageBoost: t('PvE Damage Boost'),
      bossDamageBoost: t('Boss Damage Boost'),
      pvpDamageBoost: t('PvP Damage Boost'),
      speciesDamageBoost: t('Species Damage Boost'),
      frontDamageBoost: t('Front Attack Damage Boost'),
      backDamageBoost: t('Back Attack Damage Boost'),
      accuracy: t('Accuracy'),
      accuracyBonus: t('Accuracy Bonus'),
      accuracyIncrease: t('Accuracy increase'),
      pveAccuracy: t('PvE Accuracy'),
      pvpAccuracy: t('PvP Accuracy'),
      penetration: t('Penetration'),
      endurancePenetration: t('Endurance Penetration'),
      regenerationPenetration: t('Regeneration Penetration'),
      combatSpeed: t('Combat Speed'),
      cooldownReduction: t('Cooldown Reduction'),
      defense: t('Defense'),
      defenseBonus: t('Defense Bonus'),
      defenseIncrease: t('Defense increase'),
      pveDefense: t('PvE Defense'),
      bossDefense: t('Boss Defense'),
      block: t('Block'),
      blockIncrease: t('Block increase'),
      evasion: t('Evasion'),
      evasionBonus: t('Evasion Bonus'),
      evasionIncrease: t('Evasion increase'),
      pveEvasion: t('PvE Evasion'),
      criticalResist: t('Critical Hit Resist'),
      criticalResistIncrease: t('Critical Hit Resist increase'),
      criticalDamageDefense: t('Critical Damage Defense'),
      criticalDamageTolerance: t('Critical Damage Tolerance'),
      perfectResist: t('Perfect Resist'),
      doubleResist: t('Double Resist'),
      multiHitResist: t('Multi-hit Resist'),
      damageTolerance: t('Damage Tolerance'),
      pveDamageTolerance: t('PvE Damage Tolerance'),
      weaponDamageTolerance: t('Weapon Damage Tolerance'),
      endurance: t('Endurance'),
      hp: t('HP'),
      hpIncrease: t('HP increase'),
      damageTaken: t('Damage taken'),
      accuracyTarget: t('Accuracy target'),
      criticalTarget: t('Critical Hit target'),
      enrageSeconds: t('Enrage after'),
    }[key] || key
  );
}
export const groupLabel = group =>
  ({
    attack: t('Attack'),
    critical: t('Critical'),
    special: t('Special hits'),
    modifiers: t('Damage modifiers'),
    accuracy: t('Accuracy and penetration'),
    speed: t('Speed'),
    defence: t('Defence'),
  })[group] || group;

// How sure a value is (spec 1): VERIFIED, OBSERVED, UNKNOWN, or USER for what the reader typed.
export function badge(confidence) {
  const c = ['VERIFIED', 'OBSERVED', 'UNKNOWN', 'USER'].includes(confidence) ? confidence : 'UNKNOWN';
  const label = { VERIFIED: t('Verified'), OBSERVED: t('Observed'), UNKNOWN: t('Unknown'), USER: t('Yours') }[c];
  const about = {
    VERIFIED: t('Confirmed by the game’s own data or a repeatable test.'),
    OBSERVED: t('Reported by players’ testing, not confirmed independently.'),
    UNKNOWN: t('No usable evidence: a placeholder you can change.'),
    USER: t('A value you entered in this browser.'),
  }[c];
  return `<span class="calc-badge is-${c.toLowerCase()}" title="${esc(about)}">${esc(label)}</span>`;
}

// A number field bound to a sheet path. A percent field shows and reads percents (the store keeps
// decimals). opts: { percent, step, min, max, label, placeholder, wide }.
export function numberField(path, value, opts = {}) {
  const percent = opts.percent ?? false;
  const v = value === null || value === undefined || value === '' ? '' : percent ? round(Number(value) * 100) : value;
  return `<input class="calc-number${opts.wide ? ' is-wide' : ''}" type="number" inputmode="decimal" data-calc-field="${esc(path)}"${percent ? ' data-calc-percent' : ''} value="${esc(v)}"${opts.step ? ` step="${opts.step}"` : ' step="any"'}${opts.min !== undefined ? ` min="${opts.min}"` : ''}${opts.max !== undefined ? ` max="${opts.max}"` : ''}${opts.placeholder !== undefined ? ` placeholder="${esc(opts.placeholder)}"` : ''} aria-label="${esc(opts.label || '')}">`;
}
const round = n => Math.round(n * 1e6) / 1e6;
export function statField(path, key, value, label) {
  return numberField(path, value, { percent: isPercent(key), label: label || statLabel(key) });
}
export function textField(path, value, label, max = 80) {
  return `<input class="calc-text" type="text" maxlength="${max}" data-calc-field="${esc(path)}" value="${esc(value ?? '')}" aria-label="${esc(label)}">`;
}
// A select bound to a path: options [[value, label]].
export function selectField(path, value, options, label) {
  return `<select data-calc-field="${esc(path)}" aria-label="${esc(label)}">${options
    .map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`)
    .join('')}</select>`;
}
export function checkField(path, checked, label, opts = {}) {
  return `<label class="calc-check"><input type="checkbox" data-calc-field="${esc(path)}" data-calc-bool${checked ? ' checked' : ''}${opts.disabled ? ' disabled' : ''}><span>${esc(label)}</span></label>`;
}
// A button that runs a calculator action (app/calc.js): data-calc-do with an optional argument.
export function actionButton(action, label, { arg = '', kind = 'secondary', icon = '', title = '' } = {}) {
  return `<button type="button" class="button ${kind}" data-calc-do="${esc(action)}"${arg !== '' ? ` data-calc-arg="${esc(arg)}"` : ''}${title ? ` title="${esc(title)}"` : ''}>${icon}${esc(label)}</button>`;
}
export function textButton(action, label, arg = '', title = '') {
  return `<button type="button" class="text-button calc-link" data-calc-do="${esc(action)}"${arg !== '' ? ` data-calc-arg="${esc(arg)}"` : ''}${title ? ` title="${esc(title)}"` : ''}>${esc(label)}</button>`;
}

export const panel = (title, body, { id = '', note = '', tools = '' } = {}) =>
  `<section class="armory-panel calc-panel"${id ? ` aria-labelledby="${esc(id)}"` : ''}><div class="section-heading"><h2${id ? ` id="${esc(id)}"` : ''}>${esc(title)}</h2>${tools}</div>${note ? `<p class="calc-note">${note}</p>` : ''}${body}</section>`;

// Horizontal bars of one series: rows [{ label, value, text, note }], the longest the widest; a
// negative value grows the other way from the axis. The same rows read as a table.
export function bars(rows, { title, valueLabel = t('Value'), table = true } = {}) {
  const max = Math.max(...rows.map(r => Math.abs(Number(r.value) || 0)), 1e-12);
  const anyNegative = rows.some(r => r.value < 0);
  const items = rows
    .map(r => {
      const w = (Math.abs(Number(r.value) || 0) / max) * (anyNegative ? 50 : 100);
      const style = anyNegative
        ? r.value < 0
          ? `width:${w}%;margin-left:${50 - w}%`
          : `width:${w}%;margin-left:50%`
        : `width:${w}%`;
      return `<li title="${esc(`${r.label}: ${r.text}`)}"><span class="calc-bar-label">${esc(r.label)}</span><span class="calc-bar-track${anyNegative ? ' is-split' : ''}"><i class="${r.value < 0 ? 'is-negative' : ''}" style="${style}"></i></span><span class="calc-bar-value">${esc(r.text)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</span></li>`;
    })
    .join('');
  const tableHtml = table
    ? `<details class="calc-table-view"><summary>${t('As a table')}</summary><table><thead><tr><th scope="col">${esc(title || '')}</th><th scope="col">${esc(valueLabel)}</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(r.text)}</td></tr>`).join('')}</tbody></table></details>`
    : '';
  return `<figure class="calc-bars" role="group" aria-label="${esc(title || '')}">${title ? `<figcaption>${esc(title)}</figcaption>` : ''}<ul>${items}</ul></figure>${tableHtml}`;
}

// A histogram of one series: bins [{ from, to, count }].
export function histogram(bins, { title, format = v => fmt(v) } = {}) {
  if (!bins?.length) return '';
  const max = Math.max(...bins.map(b => b.count), 1),
    total = bins.reduce((n, b) => n + b.count, 0);
  const cols = bins
    .map(b => {
      const h = (b.count / max) * 100;
      return `<span title="${esc(`${format(b.from)} – ${format(b.to)}: ${fmt(b.count)} (${pctText(b.count / total)})`)}"><i style="height:${h}%"></i></span>`;
    })
    .join('');
  return `<figure class="calc-histogram" role="group" aria-label="${esc(title || '')}">${title ? `<figcaption>${esc(title)}</figcaption>` : ''}<div class="calc-histogram-plot">${cols}</div><div class="calc-histogram-axis" aria-hidden="true"><span>${esc(format(bins[0].from))}</span><span>${esc(format(bins.at(-1).to))}</span></div></figure><details class="calc-table-view"><summary>${t('As a table')}</summary><table><thead><tr><th scope="col">${t('From')}</th><th scope="col">${t('To')}</th><th scope="col">${t('Casts')}</th></tr></thead><tbody>${bins.map(b => `<tr><td>${esc(format(b.from))}</td><td>${esc(format(b.to))}</td><td>${fmt(b.count)}</td></tr>`).join('')}</tbody></table></details>`;
}

// A line of one series over time: points [{ x, y }] (x seconds), drawn in an SVG stretched to the
// plot with a 2 px stroke; each point a hover target.
export function line(points, { title, format = v => fmt(v), xLabel = s => `${fmt(s)} s` } = {}) {
  if (!points?.length) return '';
  const maxY = Math.max(...points.map(p => p.y), 1e-12),
    maxX = Math.max(...points.map(p => p.x), 1);
  const xy = p => `${((p.x / maxX) * 1000).toFixed(1)},${(100 - (p.y / maxY) * 94).toFixed(2)}`;
  const d = 'M' + points.map(xy).join('L');
  const marks = points
    .map(
      p =>
        `<span style="left:${((p.x / maxX) * 100).toFixed(2)}%" title="${esc(`${xLabel(p.x)}: ${format(p.y)}`)}"></span>`,
    )
    .join('');
  return `<figure class="calc-line" role="group" aria-label="${esc(title || '')}">${title ? `<figcaption>${esc(title)} <strong>${esc(format(points.at(-1).y))}</strong></figcaption>` : ''}<div class="calc-line-plot"><span class="calc-line-top" aria-hidden="true">${esc(format(maxY))}</span><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="${d}"/></svg><div class="calc-line-marks">${marks}</div></div><div class="calc-histogram-axis" aria-hidden="true"><span>${esc(xLabel(0))}</span><span>${esc(xLabel(maxX))}</span></div></figure>`;
}

// Windows on a time axis, one row each: rows [{ label, windows: [{ from, to }], note }].
export function timeline(rows, seconds, { title } = {}) {
  if (!rows.length) return '';
  const items = rows
    .map(
      r =>
        `<li><span class="calc-bar-label">${esc(r.label)}</span><span class="calc-timeline-track">${r.windows
          .map(
            w =>
              `<i style="left:${((w.from / seconds) * 100).toFixed(2)}%;width:${(((Math.min(seconds, w.to) - w.from) / seconds) * 100).toFixed(2)}%" title="${esc(`${fmt(w.from, 1)} – ${fmt(Math.min(seconds, w.to), 1)} s`)}"></i>`,
          )
          .join('')}</span><span class="calc-bar-value">${esc(r.note || '')}</span></li>`,
    )
    .join('');
  return `<figure class="calc-bars calc-timeline" role="group" aria-label="${esc(title || '')}">${title ? `<figcaption>${esc(title)}</figcaption>` : ''}<ul>${items}</ul></figure>`;
}

// A status (spec 16): met, close, short or unknown, with an icon and a word, never colour alone.
export function status(state) {
  const s = ['met', 'close', 'short', 'unknown'].includes(state) ? state : 'unknown';
  const [mark, label] = {
    met: ['✓', t('Met')],
    close: ['≈', t('Close')],
    short: ['✕', t('Short')],
    unknown: ['?', t('Unknown')],
  }[s];
  return `<span class="calc-status is-${s}"><b aria-hidden="true">${mark}</b>${esc(label)}</span>`;
}

// Links to sources [{ url, title, region, date }] in a closed list, or ''.
export function sourceList(list, summary = t('Sources')) {
  const items = (list || []).filter(s => s?.url && /^https:\/\//.test(s.url));
  if (!items.length) return '';
  return `<details class="calc-sources-box"><summary>${esc(summary)} (${items.length})</summary><ul class="calc-sources">${items
    .map(
      s =>
        `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.url)}</a>${s.region || s.date ? ` <small>${esc([s.region, s.date].filter(Boolean).join(' · '))}</small>` : ''}</li>`,
    )
    .join('')}</ul></details>`;
}

// A loadout's name as shown: the built-in first one is "As in the game".
export const loadoutName = l => (l?.id === 'game' && l.name === 'Game' ? t('As in the game') : l?.name || '');

// A marginal step's name: "+10 Attack", "+1 % Damage Boost", "+1 % critical chance (+37 Critical Hit)".
export function stepName(m) {
  if (m.id === 'criticalChance')
    return m.value === null
      ? t('+1 % critical chance (capped)')
      : t('+1 % critical chance ({n} Critical Hit)', { n: fmt(m.value) });
  if (m.id === 'weaponMax') return t('+1 weapon maximum');
  const percent = [
    'attackIncrease',
    'criticalDamageBoost',
    'perfectChance',
    'doubleChance',
    'multiHitChance',
    'damageBoost',
    'weaponDamageBoost',
    'combatSpeed',
  ].includes(m.id);
  return percent ? `+${fmt(m.value * 100)} % ${statLabel(m.stat)}` : `+${fmt(m.value)} ${statLabel(m.stat)}`;
}
