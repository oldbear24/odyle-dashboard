// What each formula and variant is, as the Formula reference shows it (spec 29): a name, the
// expression, how sure it is (VERIFIED: NCSOFT published it or it is measured and repeatable;
// OBSERVED: players measured it, not confirmed; UNKNOWN: a working assumption), notes and sources.
// The texts are in data/references.js, in English and Czech; this module picks the reader's language.
import { pick } from './viewkit.js';
import { references, referenceSources } from './data/references.js';

const empty = { name: '', expression: '', confidence: 'UNKNOWN', note: '', sources: [] };

// A formula's reference, or one variant's (its own text over the formula's).
export function referenceOf(formulaId, variantId = '') {
  const f = references[formulaId];
  if (!f) return { ...empty, name: formulaId };
  const v = (variantId && f.variants?.[variantId]) || null;
  const text = x => (x ? pick(x) : '');
  return {
    name: text(v?.name) || text(f.name),
    expression: v?.expression || f.expression || '',
    confidence: v?.confidence || f.confidence || 'UNKNOWN',
    note: text(v?.note) || text(f.note),
    sources: (v?.sources || f.sources || []).map(i => referenceSources[i]).filter(Boolean),
    formulaName: text(f.name),
  };
}
export const referenceIds = () => Object.keys(references);
export { referenceSources };
