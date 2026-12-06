import { Candidate, MappedWine } from './assist.model';
import { isEmptyValue } from './field-mapping';

/**
 * Einstufung eines Erkennungsergebnisses (Spec wineapi-search Req 7.4). Die
 * `confidence`-Werte der WineAPI werden bewusst nicht verwendet.
 */
export type Verdict = 'wahrscheinlich' | 'unsicher' | 'nicht erkannt';

/** Kleinbuchstaben, Umlaute vereinfacht, nur Buchstaben/Ziffern, einfache Leerzeichen. */
export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function bigrams(s: string): Map<string, number> {
  const out = new Map<string, number>();
  const t = s.replace(/ /g, '');
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/**
 * Namensähnlichkeit 0..1 (Sørensen-Dice über Bigramme der normalisierten Namen).
 * Enthält ein Name den anderen vollständig, gilt das als Treffer (1).
 */
export function nameSimilarity(a: string, b: string): number {
  const x = normalizeName(a);
  const y = normalizeName(b);
  if (x === '' || y === '') return 0;
  if (x === y || x.includes(y) || y.includes(x)) return 1;
  const ga = bigrams(x);
  const gb = bigrams(y);
  let overlap = 0;
  let total = 0;
  for (const [g, n] of ga) {
    overlap += Math.min(n, gb.get(g) ?? 0);
    total += n;
  }
  for (const n of gb.values()) total += n;
  return total === 0 ? 0 : (2 * overlap) / total;
}

export const NAME_MATCH_THRESHOLD = 0.8;

/**
 * Passt ein Kandidat zum vom Etikett gelesenen Wein? Name ähnlich genug und – sofern
 * beide einen Jahrgang haben – gleicher Jahrgang (Req 7.3).
 */
export function candidateMatches(label: Partial<MappedWine>, c: Candidate): boolean {
  if (!label.name || !c.fields.name) return false;
  if (nameSimilarity(label.name, c.fields.name) < NAME_MATCH_THRESHOLD) return false;
  if (label.year !== undefined && c.fields.year !== undefined && label.year !== c.fields.year) {
    return false;
  }
  return true;
}

/**
 * `wahrscheinlich`: Name gelesen UND (passender Kandidat ODER Name + mindestens zwei
 * weitere Felder als sicher gemeldet). Ohne Namen `nicht erkannt`, sonst `unsicher`.
 */
export function classify(
  label: Partial<MappedWine>,
  sureFields: string[],
  matched: Candidate | null,
): Verdict {
  if (isEmptyValue(label.name)) return 'nicht erkannt';
  if (matched) return 'wahrscheinlich';
  const sure = new Set(sureFields);
  const others = Object.keys(label).filter(
    (k) => k !== 'name' && sure.has(k) && !isEmptyValue((label as Record<string, unknown>)[k]),
  );
  return sure.has('name') && others.length >= 2 ? 'wahrscheinlich' : 'unsicher';
}
