/**
 * Kostenlose Übersetzung englischer API-Werte über feste Tabellen (Spec wineapi-search
 * Req 15). Kein Übersetzungsdienst. Unbekannte Werte bleiben unverändert und werden von
 * {@link translate} als `known: false` gemeldet.
 */

export type TranslationKind = 'type' | 'country' | 'body' | 'acidity' | 'pairing';

const TYPE: Record<string, string> = {
  red: 'Rotwein',
  'red wine': 'Rotwein',
  white: 'Weißwein',
  'white wine': 'Weißwein',
  rose: 'Rosé',
  rosé: 'Rosé',
  'rose wine': 'Rosé',
  sparkling: 'Schaumwein',
  'sparkling wine': 'Schaumwein',
  champagne: 'Schaumwein',
  dessert: 'Süßwein',
  'dessert wine': 'Süßwein',
  sweet: 'Süßwein',
  fortified: 'Likörwein',
  'fortified wine': 'Likörwein',
  port: 'Likörwein',
  orange: 'Orange Wine',
};

const COUNTRY: Record<string, string> = {
  germany: 'Deutschland',
  france: 'Frankreich',
  italy: 'Italien',
  spain: 'Spanien',
  portugal: 'Portugal',
  austria: 'Österreich',
  switzerland: 'Schweiz',
  'united states': 'USA',
  usa: 'USA',
  'united states of america': 'USA',
  argentina: 'Argentinien',
  chile: 'Chile',
  'south africa': 'Südafrika',
  australia: 'Australien',
  'new zealand': 'Neuseeland',
  greece: 'Griechenland',
  hungary: 'Ungarn',
  slovenia: 'Slowenien',
  croatia: 'Kroatien',
  georgia: 'Georgien',
  lebanon: 'Libanon',
  israel: 'Israel',
  canada: 'Kanada',
  uruguay: 'Uruguay',
  romania: 'Rumänien',
  bulgaria: 'Bulgarien',
  moldova: 'Moldau',
  'czech republic': 'Tschechien',
  czechia: 'Tschechien',
  slovakia: 'Slowakei',
  luxembourg: 'Luxemburg',
  'united kingdom': 'Großbritannien',
  england: 'England',
  china: 'China',
  japan: 'Japan',
  mexico: 'Mexiko',
  brazil: 'Brasilien',
  turkey: 'Türkei',
  cyprus: 'Zypern',
  macedonia: 'Nordmazedonien',
  'north macedonia': 'Nordmazedonien',
  serbia: 'Serbien',
};

const BODY: Record<string, string> = {
  'very light-bodied': 'sehr leicht',
  'light-bodied': 'leicht',
  light: 'leicht',
  'medium-bodied': 'mittel',
  medium: 'mittel',
  'medium-light': 'leicht bis mittel',
  'medium-full': 'mittel bis kräftig',
  'full-bodied': 'kräftig',
  full: 'kräftig',
  'very full-bodied': 'sehr kräftig',
};

const ACIDITY: Record<string, string> = {
  low: 'niedrig',
  'medium-low': 'mittel bis niedrig',
  medium: 'mittel',
  'medium-high': 'mittel bis hoch',
  high: 'hoch',
  'very high': 'sehr hoch',
};

const PAIRING: Record<string, string> = {
  beef: 'Rind',
  lamb: 'Lamm',
  pork: 'Schwein',
  veal: 'Kalb',
  venison: 'Wild',
  game: 'Wild',
  'game (deer, venison)': 'Wild',
  poultry: 'Geflügel',
  chicken: 'Hähnchen',
  duck: 'Ente',
  fish: 'Fisch',
  'lean fish': 'magerer Fisch',
  'rich fish': 'fetter Fisch',
  'rich fish (salmon, tuna etc)': 'fetter Fisch',
  shellfish: 'Meeresfrüchte',
  seafood: 'Meeresfrüchte',
  pasta: 'Pasta',
  pizza: 'Pizza',
  cheese: 'Käse',
  'mature and hard cheese': 'gereifter Hartkäse',
  'mild and soft cheese': 'milder Weichkäse',
  'goat cheese': 'Ziegenkäse',
  'blue cheese': 'Blauschimmelkäse',
  vegetarian: 'Vegetarisch',
  vegetables: 'Gemüse',
  mushrooms: 'Pilze',
  'spicy food': 'scharfe Küche',
  spicy: 'scharfe Küche',
  asian: 'Asiatische Küche',
  'asian food': 'Asiatische Küche',
  dessert: 'Dessert',
  'sweet desserts': 'Süße Desserts',
  'fruity desserts': 'Fruchtdesserts',
  chocolate: 'Schokolade',
  aperitif: 'Aperitif',
  appetizers: 'Vorspeisen',
  'appetizers and snacks': 'Vorspeisen und Snacks',
  'cured meat': 'Wurstwaren',
  salad: 'Salat',
  barbecue: 'Grill',
  bbq: 'Grill',
  asparagus: 'Spargel',
};

const TABLES: Record<TranslationKind, Record<string, string>> = {
  type: TYPE,
  country: COUNTRY,
  body: BODY,
  acidity: ACIDITY,
  pairing: PAIRING,
};

/** Alle deutschen Zielwerte je Tabelle (für Idempotenz: deutsche Werte bleiben stehen). */
const GERMAN_VALUES: Record<TranslationKind, Set<string>> = {
  type: new Set(Object.values(TYPE)),
  country: new Set(Object.values(COUNTRY)),
  body: new Set(Object.values(BODY)),
  acidity: new Set(Object.values(ACIDITY)),
  pairing: new Set(Object.values(PAIRING)),
};

export interface Translation {
  value: string;
  /** `false`, wenn der Wert in keiner Tabelle steht (bleibt unverändert, Req 15.1). */
  known: boolean;
}

/**
 * Übersetzt einen englischen Wert ins Deutsche. Bereits deutsche Zielwerte bleiben
 * unverändert und gelten als bekannt (idempotent). Vergleich ohne Groß-/Kleinschreibung.
 */
export function translate(kind: TranslationKind, raw: string): Translation {
  const value = raw.trim();
  if (value === '') return { value, known: true };
  if (GERMAN_VALUES[kind].has(value)) return { value, known: true };
  // Nur eigene Tabelleneinträge, nie Objekt-Prototyp-Schlüssel wie „constructor“.
  const key = value.toLowerCase();
  const table = TABLES[kind];
  const hit = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
  return hit ? { value: hit, known: true } : { value, known: false };
}

/** Kurzform: nur der übersetzte Wert. */
export function translateValue(kind: TranslationKind, raw: string): string {
  return translate(kind, raw).value;
}
