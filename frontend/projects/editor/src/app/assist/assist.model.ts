/**
 * Gemeinsame Typen des API-Assistenten (Spec wineapi-search).
 *
 * Alle Provider liefern ihre Treffer bereits über das Feld-Mapping normalisiert
 * ({@link MappedWine}); die Rohantwort bleibt nur im Speicher (`raw`) und wird nie
 * geschrieben.
 */

/** Angebundene Such-Provider. */
export type SearchProviderId = 'wineapi' | 'vinofyi';

/** Herkunft eines übernommenen Werts (Req 9). */
export type FieldSourceKind = 'label' | 'wineapi' | 'vinofyi' | 'manual';

/** Eintrag in `field_sources`: Quelle und Datum der Übernahme (`JJJJ-MM-TT`). */
export interface FieldSource {
  source: FieldSourceKind;
  date: string;
  /** Provider-ID des Treffers (WineAPI-UUID, vinofyi-ID), falls vorhanden. */
  id?: string;
}

/** Die vom Assistenten befüllbaren Wein-Felder (Design, Abschnitt „Feld-Mapping“). */
export interface MappedWine {
  name: string;
  year: number;
  country: string;
  origin: string;
  grape: string[];
  type: string;
  producer: string;
  quality: string;
  description: string;
  alcohol: number;
  body: string;
  acidity: string;
  market_price: string;
  pairings: string[];
}

export type MappedField = keyof MappedWine;

/** Reihenfolge der Felder in Zusammenfassungen und Tabellen. */
export const MAPPED_FIELDS: MappedField[] = [
  'name',
  'year',
  'producer',
  'country',
  'origin',
  'grape',
  'type',
  'quality',
  'alcohol',
  'body',
  'acidity',
  'market_price',
  'pairings',
  'description',
];

/** Interne, schema-fremde Felder, die der Assistent schreibt (Req 9). */
export const INTERNAL_FIELDS = ['field_sources', 'wineapi_id'] as const;

/** Ein normalisierter Treffer eines Providers. */
export interface Candidate {
  provider: SearchProviderId | 'label';
  /** WineAPI-UUID bzw. vinofyi-ID; `null` bei reiner Etikettlesung. */
  providerId: string | null;
  fields: Partial<MappedWine>;
  /** Vorschaubild, erst nach dem Detailabruf (nur WineAPI). */
  imageUrl: string | null;
  /** `true`, wenn die Detailfelder bereits geladen sind. */
  detailed: boolean;
  /** Felder, deren englischer Wert in keiner Übersetzungstabelle stand (Req 15.1). */
  untranslated?: MappedField[];
}

/** Ergebnis einer Suche eines Providers (Teilausfälle bleiben sichtbar, Req 2.5). */
export interface ProviderResult {
  provider: SearchProviderId;
  candidates: Candidate[];
  error: string | null;
}
