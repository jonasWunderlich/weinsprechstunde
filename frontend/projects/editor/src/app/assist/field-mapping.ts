import { Wine } from '@weinsprechstunde/shared';
import {
  Candidate,
  FieldSource,
  FieldSourceKind,
  MAPPED_FIELDS,
  MappedField,
  MappedWine,
} from './assist.model';
import { TranslationKind, translate } from './translations';

/**
 * Feld-Mapping der Provider auf die Wein-Felder (Design, Abschnitt „Feld-Mapping“) und
 * das Füllen leerer Felder (Req 4.2–4.4). Rein und DOM-frei, damit die Property-Tests
 * direkt andocken.
 */

type Raw = Record<string, unknown>;

/** `true` für `null`, fehlend, leeren/Whitespace-String und leeres Array. */
export function isEmptyValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function str(v: unknown): string | undefined {
  if (typeof v === 'string' && v.trim() !== '') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.trim().replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/** Jahrgang nur 1800–2100 (nie raten, Req 7.2). */
export function parseVintage(v: unknown): number | undefined {
  const n = num(v);
  if (n === undefined || !Number.isInteger(n) || n < 1800 || n > 2100) return undefined;
  return n;
}

function nameOf(v: unknown): string | undefined {
  if (v && typeof v === 'object' && !Array.isArray(v)) return str((v as Raw)['name']);
  return str(v);
}

/** Produzent vor den Weinnamen stellen, sofern der Name ihn nicht schon enthält. */
export function composeName(producer: string | undefined, name: string | undefined): string | undefined {
  if (!name) return producer;
  if (!producer) return name;
  return name.toLowerCase().includes(producer.toLowerCase()) ? name : `${producer} ${name}`;
}

/** Ergebnis einer Normalisierung samt Feldern, deren Wert keine Übersetzung kannte. */
export interface Normalized {
  fields: Partial<MappedWine>;
  untranslated: MappedField[];
}

class Builder {
  readonly fields: Partial<MappedWine> = {};
  readonly untranslated: MappedField[] = [];

  set<K extends MappedField>(key: K, value: MappedWine[K] | undefined): void {
    if (value === undefined || isEmptyValue(value)) return;
    this.fields[key] = value;
  }

  text(key: MappedField, value: unknown, kind?: TranslationKind): void {
    const s = str(value);
    if (s === undefined) return;
    if (!kind) return this.set(key, s as never);
    const t = translate(kind, s);
    if (!t.known) this.untranslated.push(key);
    this.set(key, t.value as never);
  }

  list(key: 'grape' | 'pairings', values: unknown, kind?: TranslationKind): void {
    if (!Array.isArray(values)) return;
    const out: string[] = [];
    let unknown = false;
    for (const v of values) {
      const s = nameOf(v) ?? (v && typeof v === 'object' ? str((v as Raw)['food']) : undefined);
      if (!s) continue;
      const t = kind ? translate(kind, s) : { value: s, known: true };
      if (!t.known) unknown = true;
      if (!out.includes(t.value)) out.push(t.value);
    }
    if (unknown) this.untranslated.push(key);
    this.set(key, out);
  }

  result(): Normalized {
    return { fields: this.fields, untranslated: [...new Set(this.untranslated)] };
  }
}

/**
 * WineAPI-Suchtreffer bzw. `wine`/`suggestions` aus `/identify/*`. `winery`/`region`
 * können String oder Objekt sein (Beta-API, Schema der Treffer nicht festgelegt).
 */
export function fromWineApiCandidate(raw: Raw): Normalized {
  const b = new Builder();
  const producer = nameOf(raw['winery']);
  b.set('name', composeName(producer, str(raw['name'])));
  b.set('year', parseVintage(raw['vintage']));
  b.set('producer', producer);
  const region = raw['region'];
  b.text('origin', nameOf(region));
  const country =
    str(raw['country']) ??
    (region && typeof region === 'object' ? str((region as Raw)['country']) : undefined);
  b.text('country', country, 'country');
  b.text('type', raw['type'], 'type');
  return b.result();
}

/** WineAPI `GET /wines/{id}`. */
export function fromWineApiDetails(raw: Raw): Normalized {
  const b = new Builder();
  const producer = nameOf(raw['winery']);
  b.set('name', composeName(producer, str(raw['name'])));
  b.set('year', parseVintage(raw['vintage']));
  b.set('producer', producer);
  const region = raw['region'] as Raw | null | undefined;
  b.text('origin', str(raw['appellation']) ?? nameOf(region));
  b.text('country', region && typeof region === 'object' ? region['country'] : undefined, 'country');
  b.list('grape', raw['grapes']);
  b.text('type', raw['type'], 'type');
  b.text('quality', raw['classification']);
  b.text('description', raw['description']);
  b.set('alcohol', num(raw['alcoholContent']));
  b.text('body', raw['body'], 'body');
  b.text('acidity', raw['acidity'], 'acidity');
  const range = raw['priceRange'] as Raw | null | undefined;
  if (range && typeof range === 'object') {
    const min = num(range['min']);
    const max = num(range['max']);
    const cur = str(range['currency']) ?? '';
    if (min !== undefined && max !== undefined) {
      const text = min === max ? `${min}` : `${min}–${max}`;
      b.set('market_price', `${text} ${cur}`.trim());
    }
  }
  b.list('pairings', raw['pairings'], 'pairing');
  return b.result();
}

/** vinofyi `GET /api/v1/wines/?search=` (kein Jahrgang, keine Rebsorten, kein Bild). */
export function fromVinofyi(raw: Raw): Normalized {
  const b = new Builder();
  const producer = str(raw['winery_name']);
  b.set('name', composeName(producer, str(raw['name'])));
  b.set('producer', producer);
  b.text('country', raw['country_name'], 'country');
  b.text('origin', raw['region_name']);
  b.text('type', raw['wine_type'], 'type');
  b.set('alcohol', num(raw['abv']));
  b.text('body', raw['body'], 'body');
  b.text('acidity', raw['acidity'], 'acidity');
  b.text('description', raw['description']);
  return b.result();
}

/** Eine Quelle beim Zusammenführen, in Prioritätsreihenfolge übergeben. */
export interface SourceLayer {
  fields: Partial<MappedWine>;
  source: FieldSourceKind;
  /** Provider-ID (WineAPI-UUID oder vinofyi-ID). */
  id?: string | null;
}

export interface MergeResult {
  wine: Wine;
  /** Genau die Felder, die gefüllt wurden. */
  filled: MappedField[];
}

/**
 * Füllt nur leere Felder (Req 4.2) aus den Quellen in Prioritätsreihenfolge, trägt
 * `field_sources` ein (Req 4.4) und setzt `wineapi_id`, falls eine WineAPI-Quelle
 * mindestens ein Feld beigetragen hat und noch keine ID gesetzt ist. Die Eingabe bleibt
 * unverändert; alle anderen Felder (auch schema-fremde) bleiben erhalten.
 */
export function mergeEmptyFields(wine: Wine, layers: SourceLayer[], date: string): MergeResult {
  const out: Record<string, unknown> = { ...wine };
  const sources: Record<string, FieldSource> = isPlainObject(wine['field_sources'])
    ? { ...(wine['field_sources'] as Record<string, FieldSource>) }
    : {};
  const filled: MappedField[] = [];
  let wineApiId: string | null = null;

  for (const field of MAPPED_FIELDS) {
    if (!isEmptyValue(out[field])) continue;
    for (const layer of layers) {
      const value = layer.fields[field];
      if (isEmptyValue(value)) continue;
      out[field] = Array.isArray(value) ? [...value] : value;
      sources[field] = {
        source: layer.source,
        date,
        ...(layer.id ? { id: String(layer.id) } : {}),
      };
      filled.push(field);
      if (layer.source === 'wineapi' && layer.id && wineApiId === null) wineApiId = String(layer.id);
      break;
    }
  }

  if (filled.length > 0) out['field_sources'] = sources;
  if (wineApiId && isEmptyValue(out['wineapi_id'])) out['wineapi_id'] = wineApiId;
  return { wine: out as Wine, filled };
}

function isPlainObject(v: unknown): boolean {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Baut die Quellenliste eines Kandidaten (für {@link mergeEmptyFields}). */
export function layerOf(c: Candidate): SourceLayer {
  return {
    fields: c.fields,
    source: c.provider === 'label' ? 'label' : c.provider,
    id: c.providerId,
  };
}

/** Heutiges Datum als `JJJJ-MM-TT` (lokale Zeit). */
export function today(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Übernimmt einen Treffer am Namensfeld (Req 4.2): der Name des Treffers ersetzt immer
 * den eingegebenen, alle anderen Felder werden nur gefüllt, wenn sie leer sind.
 */
export function applyCandidate(
  wine: Wine,
  candidate: Candidate,
  date: string,
): MergeResult & { nameChange: { from: string; to: string } | null } {
  const newName = candidate.fields.name;
  const base = { ...wine } as Record<string, unknown>;
  if (!isEmptyValue(newName)) delete base['name'];
  const merged = mergeEmptyFields(base as Wine, [layerOf(candidate)], date);
  const from = isEmptyValue(wine['name']) ? '' : String(wine['name']);
  const to = isEmptyValue(newName) ? from : String(newName);
  return { ...merged, nameChange: from !== to ? { from, to } : null };
}
