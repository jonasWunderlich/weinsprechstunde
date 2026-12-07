# Design: wineapi-search (Formular-Assistent und Etiketten-Wizard)

Anforderungen: #[[file:.kiro/specs/wineapi-search/requirements.md]]
Domäne: #[[file:.kiro/specs/editor/design.md]]

## Überblick

Alles läuft im Editor im Browser (Chrome, File System Access). Kein Proxy, kein Server. Die Provider werden direkt per `fetch` bzw. Anthropic-SDK (`dangerouslyAllowBrowser: true`) aufgerufen, mit Schlüsseln aus dem Browser des Benutzers. Geschrieben wird ausschließlich über die bestehenden Dienste (`EditorSaveService`, `FromImageService`, `ArchiveService`), damit Auto-Save, Konfliktschutz und Archivregeln unverändert gelten.

```
WineEditor (Namensfeld) ─┐                ┌─ WineApiProvider    (identify/text, identify/image, wines/{id})
                         ├─ AssistService ┼─ VinofyiProvider    (search)
Etiketten-Wizard ────────┘                └─ ClaudeVisionProvider (Haiku → Sonnet)
         │                                         │
         └── LabelRecognitionService (Stufenlogik) ┘
                         │
         FieldMapping + mergeEmptyFields (rein, testbar)
                         │
   EditorSaveService / FromImageService / ArchiveService → import_dir
```

## Pfade

```
frontend/projects/editor/src/app/
  assist/
    providers/wine-api.provider.ts        WineAPI-Client (fetch, Timeout 30 s, AbortController)
    providers/vinofyi.provider.ts         vinofyi-Client
    providers/claude-vision.provider.ts   Anthropic-SDK, strukturierte Ausgabe
    provider.ts                           Interface SearchProvider / LabelProvider, Candidate
    api-key-store.ts                      IndexedDB (eigener Object Store, neben dem Ordner-Handle)
    provider-settings.ts                  aktive Provider + Modell-IDs (Cookie, wie UserPreferences)
    assist.service.ts                     Suche über alle aktiven Provider, Sitzungs-Cache der Details
    label-recognition.service.ts          Stufenlogik, Warteschlange (max. 2 parallel), Pause bei 429
    field-mapping.ts                      Mapping-Tabelle + mergeEmptyFields (rein)
    work-image.ts                         Drehen/Zuschneiden/Verkleinern per Canvas (rein bis auf Canvas)
  components/
    assist-settings/                      Dialog Schlüssel + Provider
    search-results/                       Trefferliste (Tabelle)
    label-wizard/                         Wizard: selection, prepare, run, review
```

Neue Abhängigkeit: `@anthropic-ai/sdk` (nur editor).

## Schlüssel und Einstellungen

- Schlüssel liegen in IndexedDB (`ApiKeyStore`, Store `api-keys`, Schlüssel `wineapi` / `anthropic`). Jonas’ Vorgabe: Speicherort egal, Hauptsache dauerhaft im Browser. IndexedDB statt Cookie, weil ein Cookie bei jedem Aufruf des Editors an den Webserver mitgeschickt würde.
- Provider-Auswahl und Modell-IDs liegen im Cookie (`SameSite=Strict`), analog `UserPreferencesService`. Standard: `wineapi` an, `vinofyi` aus, Vision-Standard `claude-haiku-5-5`, Fallback `claude-sonnet-5-5`.

## Provider-Schnittstelle

```ts
interface Candidate {
  provider: 'wineapi' | 'vinofyi' | 'label';
  providerId: string | null;      // WineAPI-UUID, vinofyi-Slug, null bei reiner Etikettlesung
  fields: Partial<MappedWine>;    // bereits über FieldMapping normalisiert
  imageUrl: string | null;        // erst nach Detailabruf
  raw: unknown;                   // nur im Speicher, nie geschrieben
}
interface SearchProvider { id; search(query: string, signal): Promise<Candidate[]>; details?(c, signal): Promise<Candidate>; }
interface LabelProvider  { id; read(image: Blob, signal): Promise<LabelResult>; }
```

`LabelResult` = gelesene Felder + je Feld `sicher: boolean` + optional Kandidaten (WineAPI liefert bei `/identify/image` `wine` und `suggestions` gleich mit).

## Feld-Mapping

Regel: Es werden nur leere Felder gefüllt (`null`, fehlend, `""`, `[]`). „Neu“ = Feld wird in `wine-schema.json` ergänzt (Req 14) und erscheint damit in Editor und Weinliste. Übersetzung über feste Tabellen in `translations.ts` (Req 15).

| Wein-Feld | WineAPI (`GET /wines/{id}`) | WineAPI-Suchtreffer | vinofyi (`/wines/?search=`) | Etikett (Vision) | Hinweis |
|---|---|---|---|---|---|
| `name` | `name` | `name` | `winery_name` + `name` | Produzent + Weinname + Lage | Jahrgang nicht im Namen |
| `year` | `vintage` | `vintage` | – | Jahrgang | nur 1800–2100, nie raten |
| `country` | `region.country` | `country` | `country_name` | Land | auf Deutsch übersetzen (Länderliste) |
| `origin` | `appellation`, sonst `region.name` | `region` | `region_name` | Anbaugebiet/Lage | |
| `grape` | `grapes[].name` | – | – | Rebsorten | Array |
| `type` | `type` | `type` | `wine_type` | Weintyp | auf vorhandene Werte abbilden (Rotwein, Weißwein, Rosé, Schaumwein, Süßwein, Likörwein) |
| `producer` | `winery.name` | `winery` | `winery_name` | Weingut | Schreibweise vom Etikett hat Vorrang |
| `quality` | `classification` | – | – | Qualitätsstufe (z. B. „Großes Gewächs“, „Spätlese“) | |
| `description` | `description` | – | `description` (meist leer) | – (nie aus dem Bild ableiten) | bleibt englisch (Req 15.3) |
| `price` | – | – | – | – | eigener Kaufpreis, wird nicht gefüllt |
| `rating` | – | – | – | – | eigene Bewertung, wird nicht gefüllt |
| `alcohol` (neu) | `alcoholContent` | – | `abv` (String → Zahl) | Alkohol % vol | Zahl |
| `body` (neu) | `body` | – | `body` („Light-bodied“ → „leicht“) | – | |
| `acidity` (neu) | `acidity` | – | `acidity` | – | |
| `market_price` (neu) | `priceRange` → Text `"12–18 USD"` | – | – | – | Text, weil das Schema keine Objekte kennt |
| `pairings` (neu) | `pairings[].food` | – | – | – | Array |
| `wineapi_id` (intern) | `id` | `id` | – | – | |
| `field_sources` (intern) | – | – | – | – | Quelle je gefülltem Feld |

Bei Etikett + Kandidat gewinnt das Etikett für `name`, `year` und `producer`; die übrigen leeren Felder kommen vom Kandidaten. Liegen Kandidaten beider APIs zum selben Wein vor, füllt zuerst WineAPI, vinofyi nur noch verbleibende Lücken. vinofyi liefert keinen Jahrgang: ein vinofyi-Kandidat zählt daher nur über den Namen und füllt `year` nie. Bei vinofyi steht in `field_sources` die Quelle `vinofyi` mit der vinofyi-`id`. `mergeEmptyFields(wine, candidate, source, date)` ist eine reine Funktion und liefert `{ wine, filled: string[] }`.

## Stufenlogik der Etikett-Erkennung

```
Arbeitsbild erzeugen (EXIF-Drehung, Benutzer-Drehung, Rechteck, ≤1600 px, JPEG)
1. Vision Haiku (strukturiertes JSON, deutsch) → ggf. /identify/text mit gelesenem Namen → wahrscheinlich? fertig
2. Vision Sonnet                               → ggf. /identify/text (nur wenn sich der Name geändert hat) → wahrscheinlich? fertig
3. WineAPI /identify/image (optional, Standard aus) nur ohne gelesenen Namen
→ Ergebnis (wahrscheinlich | unsicher | nicht erkannt)
```

- Einstufung `wahrscheinlich`: Name gelesen UND (Kandidat mit gleichem Jahrgang und Namensähnlichkeit ≥ 0,8 nach Normalisierung ODER Name + ≥ 2 weitere Felder als `sicher` gemeldet). `confidence` der WineAPI wird nicht verwendet.
- Prompt und Schema der Vision-Stufe übernehmen die Regeln aus dem alten Skript `import_wines_by_wineapi.py` (nichts erfinden, Jahrgang nicht raten, Abfülljahr ≠ Jahrgang, Beschreibung nicht aus dem Bild), ergänzt um ein `sicher`-Flag je Feld. Ausgabe über strukturierte Ausgabe (`output_config.format`).
- Warteschlange: höchstens 2 Bilder gleichzeitig für Vision; WineAPI-Anfragen seriell mit ≥ 1 s Abstand. 429 der WineAPI schaltet sie für den Rest des Laufs ab (Req 16.4); 429 von Anthropic pausiert gemäß `retry-after`.
- Kosten (Richtwert): Ein Etikettbild ≈ 1.500 Eingabe-Token. Haiku ≈ 0,0002 $ je Bild, Sonnet ≈ 0,004 $. Der Erstimport von einigen hundert Bildern liegt damit im Cent- bis niedrigen Euro-Bereich. WineAPI: höchstens 1 Textsuche je Bild (+1 Bildsuche, wenn eingeschaltet).

## Kontingent

`WineApiUsage` zählt Anfragen je Kalendermonat in IndexedDB (Schlüssel `JJJJ-MM`). Anzeige in den Einstellungen und vor dem Wizard-Start („dieser Lauf: bis zu n WineAPI-Anfragen“).

## Übersetzung

`translations.ts` enthält feste Tabellen (englisch → deutsch) für `type` (Red → Rotwein, White → Weißwein, Rose/Rosé → Rosé, Sparkling → Schaumwein, Dessert → Süßwein, Fortified → Likörwein), Länder (ISO-Ländernamen), `body`/`acidity` (light/Light-bodied → leicht, medium/Medium-bodied → mittel, full/Full-bodied → kräftig, low → niedrig, high → hoch) und häufige Speisen für `pairings`. Unbekannte Werte bleiben englisch und werden markiert. Kein Übersetzungsdienst, keine Kosten.
- Ergebnisse liegen nur im Speicher, bis der Benutzer übernimmt. Schließt er den Wizard, fragt der Editor nach, ob die Ergebnisse verworfen werden sollen.

## Übernehmen aus dem Wizard

Je angehaktem Ergebnis, nacheinander:
- Bild ohne JSON: `FromImageService.createDraft(image, fields)` (legt `{Stem}.json` neben dem Bild an, `tasting_date` aus EXIF; schlägt fehl, wenn die Datei schon existiert → Konflikt).
- angelegter Wein ohne Namen: frisch lesen, `mergeEmptyFields`, Speichern über `EditorSaveService` (Konfliktschutz).
Danach einmal `EditorStateService.refresh()`.

## Bestehender Editor, an den angedockt wird

- Liste „unbekannt“ und Filter `created-without-image`/`unknown` (`editor-list.model.ts`) liefern die Wizard-Kandidaten.
- `ArchiveService.archiveImage/archiveEntry` für „Auswahl archivieren“ (in einer Schleife; Fehler einzeln melden).
- `editor-output`: Der Editor schreibt bisher nur Schema-Felder. Für neue Felder, `field_sources` und `wineapi_id` braucht es die Vertragsänderung (Req 9, 12).

## Pipeline und Weinliste

Schemaerweiterung (Req 14): Die Pipeline liest `wine-schema.json` bereits generisch; die Weinliste zeigt Felder schemagesteuert. Zu prüfen ist die Detailansicht der Weinliste (Beschriftungen der neuen Felder) und die Reihenfolge im Editor-Formular.

Export-Feldfilter (Req 10) in `weinlib` (Phase `export`), Standardliste `["wineapi_id", "field_sources"]`. Die Ablage `api-results/` des alten Stands entfällt, deshalb keine Änderung an `collect_json_files`/`collect_image_files`.

## Testing

- vitest + fast-check im editor, `fetch` und Anthropic-SDK gemockt; ein globaler Guard lässt ungemockte Aufrufe fehlschlagen.
- Property: `mergeEmptyFields` ändert nie ein nicht leeres Feld; `filled` enthält genau die geänderten Felder; schema-fremde Felder bleiben erhalten.
- Property: Stufenlogik bricht nach dem ersten `wahrscheinlich` ab (Anzahl der Provider-Aufrufe).
- pytest + hypothesis in der Pipeline für den Export-Filter (Invariante, Idempotenz).

## Offene Punkte

Siehe Anforderungen, Abschnitt „Offene Punkte“.

## Gestaltung (überarbeitet 06.12.2026 nach Test durch Jonas)

- Gemeinsame Bausteine in `editor/src/styles.scss`: CSS-Variablen der Editor-Farben (Weinrot `#7a1f2b`, Beige, Ränder), Klassen `.btn` (`--primary`, `--ghost`, `--small`, `--danger`) und `.pill` (`--ok`, `--warn`, `--bad`, `--wine`).
- Namensfeld: darunter sofort die Leiste „API durchsuchen“ + Provider als Schalter-Pillen + Zahnrad für die Einstellungen; die Trefferliste öffnet sich als Karte direkt darunter. Treffer als Zeilen mit Miniatur, Name, Kurzzeile (Jahrgang · Weingut · Region · Land · Typ, Abweichungen gelb) und Quelle; die Bestätigung erscheint am gewählten Treffer.
- Wizard: Kopf mit nummerierten Schritten, scrollender Inhalt, feste Fußleiste mit den Aktionen des Schritts (dort auch „Ich habe die Liste geprüft“ + „Erkennungen übernehmen“). Ergebnis als Karte: links großes Arbeitsbild auf dunklem Grund, rechts die Daten.
- Einzelstart: `EditorStateService.openPath()` öffnet den geschriebenen Eintrag und erhöht `reloadTick`, damit der WineEditor ihn frisch von der Platte lädt.
