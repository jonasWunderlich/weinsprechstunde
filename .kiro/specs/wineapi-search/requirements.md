# Requirements Document

## Introduction

Das Feature unterstützt den Benutzer im Editor beim Einpflegen von Weinen, damit er sich Handarbeit spart. Es hat zwei Teile:

1. **Formular-Assistent:** Über das Namensfeld eines Weins durchsucht der Benutzer die aktiven Wein-APIs, wählt in einer Trefferliste den passenden Wein und füllt damit leere Felder des Formulars.
2. **Etiketten-Wizard:** Für Bilder ohne Daten (und Weine ohne Namen) erkennt der Editor den Wein über das Etikett. Der Benutzer wählt eine Teilmenge aus, bereitet die Bilder bei Bedarf vor (drehen, Etikett markieren), prüft das Ergebnis als Liste und übernimmt die bestätigten Weine als JSON neben dem Bild. Der Wizard lässt sich auch für einen einzelnen Wein starten.

Die Erkennung arbeitet gestuft: zuerst das sehr günstige Vision-Modell Claude Haiku, erst bei unsicherem Ergebnis das stärkere Claude Sonnet. Die WineAPI (nur freier Schlüssel mit unbekanntem Kontingent) wird sparsam genutzt: eine Textsuche zum Anreichern, die Bildsuche nur als letzte Stufe. Das vom Etikett gelesene Ergebnis reicht für einen Vorschlag; eine Bestätigung durch eine Wein-API ist nicht nötig. Nichts wird ohne Bestätigung durch den Benutzer geschrieben.

Diese Fassung ersetzt den Stand vom 30.11.2026. Entfallen sind die Ablage der Rohantworten unter `api-results/` und die Statusverwaltung aus `ideas.md` (nicht gesucht / gefunden / bestätigt …): Der Benutzer entscheidet im Editor, was übernommen wird. Die Herkunft jedes übernommenen Werts wird stattdessen im internen Feld `field_sources` festgehalten.

Die neuen Felder aus dem Feld-Mapping werden Teil von `wine-schema.json` und erscheinen damit im Editor und in der Weinliste. Englische API-Werte werden kostenlos über feste Übersetzungstabellen übersetzt.

Nicht Teil dieses Features: Bedienung auf dem Handy, automatische Massensuche ohne Benutzerauswahl, ein lokaler Proxy, Änderungen an deploy-ftp und shared über das Schema hinaus.

Betroffene Domänen und Verträge (Details dort, hier nur Verweise):
- Domäne editor: #[[file:.kiro/specs/editor/requirements.md]]
- Domäne weinliste: #[[file:.kiro/specs/weinliste/requirements.md]]
- Domäne pipeline: #[[file:.kiro/specs/pipeline/requirements.md]]
- Vertrag import-format (1.1.0 → 1.2.0): #[[file:.kiro/specs/contracts/import-format.md]]
- Vertrag editor-output (1.1.0 → 1.2.0): #[[file:.kiro/specs/contracts/editor-output.md]]
- Vertrag export-format (1.1.0 → 1.2.0): #[[file:.kiro/specs/contracts/export-format.md]]
- Index: #[[file:.kiro/specs/contracts/contracts-index.md]]

Jede Anforderung trägt eine Domänenzuordnung (`[editor]`, `[pipeline]`, `[Vertrag]`).

### Verifizierte API-Fakten

- **WineAPI** (`https://api.wineapi.io`, OpenAPI unter `/spec`, öffentliche Beta): Header `X-API-Key`. CORS-Preflight für `weinsprechstunde.de` erlaubt `content-type` und `x-api-key` (geprüft am 30.11.2026). Endpunkte: `POST /identify/text` (`{"query"}`, min. 2 Zeichen), `POST /identify/image` (multipart, Feld `image`, JPEG/PNG bis 10 MB, Antwort mit `visionDetails`), `GET /wines/search`, `GET /wines/{id}`. Laut Spec ist keiner dieser Endpunkte an einen Pro-Plan gebunden. `imageUrl` liefert nur `GET /wines/{id}`. Die `confidence`-Werte sind unzuverlässig (falscher Jahrgang mit `confidence` 1). Quota und Rate-Limits sind nicht dokumentiert; jeder Endpunkt kann 429 liefern. Bei unvollständigen Daten kommt `X-Update-Status: pending` mit `Retry-After`.
- **vinofyi** (`https://vinofyi.com/api/v1/`): kostenlos, ohne Schlüssel, kein bekanntes Kontingent. Im Browser getestet am 06.12.2026: kein CORS-Fehler; `GET /api/v1/wines/?search=<Text>` liefert paginiert (`count`, `next`, `results`) konkrete Weine mit `id`, `name`, `slug`, `wine_type`, `abv`, `body`, `acidity`, `country_name`, `region_name`, `winery_name`, `avg_rating`, `rating_count`, `description` (meist leer). Kein Jahrgang, keine Rebsorten-Liste, kein Bild. Werte englisch.
- **Anthropic Messages API**: direkter Browser-Aufruf mit Schlüssel des Benutzers möglich (SDK-Option `dangerouslyAllowBrowser`). Modelle: Claude Haiku 5.5 (`claude-haiku-5-5`, 0,10 $ / 0,50 $ je Mio. Token) als Standard, Claude Sonnet 5.5 (`claude-sonnet-5-5`, 2 $ / 10 $) als Fallback.

## Glossary

- **WineEditorApp / WineEditor**: siehe Editor-Spec.
- **Provider**: eine angebundene Datenquelle: `wineapi`, `vinofyi`, `claude-vision`.
- **ProviderSettings**: Auswahl der aktiven Provider und die Modell-IDs, im Browser gespeichert.
- **ApiKeyStore**: hält die API-Schlüssel dauerhaft im Browser (IndexedDB) des Geräts.
- **Kandidat**: ein Treffer eines Providers, normalisiert auf die Felder der FieldMapping-Tabelle, mit Provider, Provider-ID und optional Vorschaubild.
- **Trefferliste**: tabellarische Anzeige der Kandidaten zu einer Suche.
- **FieldMapping**: feste Zuordnung Provider-Feld → Wein-Feld (Design, Abschnitt „Feld-Mapping“).
- **field_sources**: internes, schema-fremdes Objekt im Wein-JSON: je Feld die Herkunft (`label`, `wineapi`, `vinofyi`) und das Datum der Übernahme.
- **wineapi_id**: internes, schema-fremdes Feld (UUID) mit der ID des übernommenen WineAPI-Weins.
- **Etiketten-Wizard**: mehrstufiger Dialog: Auswahl → Vorbereitung → Erkennung → Ergebnisliste → Übernehmen.
- **Erkennungsergebnis**: je Bild die vom Etikett gelesenen Felder, optional ein zugeordneter Kandidat, eine Einstufung `wahrscheinlich` / `unsicher` / `nicht erkannt` und die genutzten Stufen.
- **Vorbereitung**: Drehen in 90°-Schritten und Markieren eines Etikett-Rechtecks. Wirkt nur auf das an den Provider gesendete Bild; die Originaldatei bleibt unverändert.

## Requirements

### Requirement 1: API-Schlüssel und Provider-Auswahl [editor]

**User Story:** Als Benutzer möchte ich meine API-Schlüssel einmal im Editor eintragen und wählen, welche APIs aktiv sind, damit alles ohne secrets-Datei funktioniert.

#### Acceptance Criteria

1. THE WineEditorApp SHALL einen Einstellungsdialog mit je einem maskierten Eingabefeld für den WineAPI-Schlüssel und den Anthropic-Schlüssel bereitstellen, jeweils mit Speichern und Löschen.
2. WHEN der Benutzer einen Schlüssel speichert (nach `trim` 1 bis 256 Zeichen), THE ApiKeyStore SHALL ihn dauerhaft im Browser ablegen, einen früheren Schlüssel ersetzen und eine Erfolgsmeldung anzeigen; ungültige Eingaben SHALL abgelehnt werden, ohne den gespeicherten Schlüssel zu ändern.
3. WHEN der Benutzer einen Schlüssel löscht, THE ApiKeyStore SHALL ihn entfernen und das Feld leeren.
4. THE WineEditor SHALL neben dem Namensfeld einstellbar machen, welche Such-Provider (`wineapi`, `vinofyi`, beide standardmäßig aktiv) sind; die Auswahl SHALL im Browser gespeichert werden und nach einem Neuladen erhalten bleiben.
5. WHILE für einen aktiven Provider ein nötiger Schlüssel fehlt, THE WineEditor SHALL diesen Provider als „Schlüssel fehlt“ kennzeichnen und für ihn keine Anfrage senden.
6. THE WineEditorApp SHALL Schlüssel nur im ApiKeyStore und im Auth-Header der Anfrage an den jeweiligen Provider verwenden und sie in keiner Fehlermeldung, keinem Log, keinem Wein-JSON, keiner Datei im Import_Ordner, keiner Config und keinem Build-Bundle ausgeben.
7. THE WineEditorApp SHALL gespeicherte Schlüssel nur maskiert anzeigen.

### Requirement 2: Suche über das Namensfeld [editor]

**User Story:** Als Benutzer möchte ich über das Namensfeld die aktiven APIs durchsuchen, auch bei bereits ausgefüllten Weinen.

#### Acceptance Criteria

1. THE WineEditor SHALL direkt unter dem Namensfeld (vor allen anderen Hinweisen und Feldern) den Button „API durchsuchen“ samt Provider-Schaltern zeigen und die Trefferliste ebenfalls dort öffnen, für angelegte Weine, Entwürfe und bereits ausgefüllte Weine. (Geändert 06.12.2026 nach Test durch Jonas.)
2. WHILE das Namensfeld nach `trim` 2 bis 200 Zeichen enthält, mindestens ein aktiver Provider nutzbar ist und keine Suche läuft, THE WineEditor SHALL den Button aktivieren, sonst deaktivieren.
3. WHEN der Benutzer den Button betätigt oder im Namensfeld Strg/Cmd+Enter drückt, THE WineEditor SHALL je aktivem Provider genau eine Suchanfrage senden (WineAPI: `POST /identify/text`).
4. THE WineEditor SHALL Suchanfragen ausschließlich auf ausdrückliche Auslösung senden; Tippen, Auswahl eines Weins, Laden und Speichern SHALL keine Anfrage auslösen.
5. WHEN Antworten eintreffen, THE WineEditor SHALL die Kandidaten aller Provider in einer gemeinsamen Trefferliste (Requirement 3) anzeigen; ein Provider, der fehlschlägt, SHALL die Treffer der anderen nicht verhindern und als Fehlerzeile erscheinen.
6. WHILE eine Suche läuft, THE WineEditor SHALL einen Ladehinweis zeigen und `aria-busy="true"` setzen; mehrfaches Auslösen SHALL keine weitere Anfrage senden.
7. WHEN der Benutzer während einer Suche einen anderen Wein wählt, THE WineEditor SHALL die Antworten der früheren Suche verwerfen.
8. IF eine Anfrage nach 30 Sekunden nicht beantwortet ist, THEN THE WineEditor SHALL sie abbrechen und als Fehler des Providers anzeigen.

### Requirement 3: Trefferliste [editor]

**User Story:** Als Benutzer möchte ich die Treffer übersichtlich vergleichen, damit ich den richtigen Wein schnell erkenne.

#### Acceptance Criteria

1. THE WineEditor SHALL die Kandidaten als Tabelle mit den Spalten Vorschaubild, Name, Jahrgang, Weingut, Region, Land, Typ und Quelle anzeigen; fehlende Werte als „–“.
2. THE WineEditor SHALL bei jedem Kandidaten die Werte hervorheben, die von den aktuellen Formularwerten abweichen.
3. WHEN der Benutzer einen WineAPI-Kandidaten aufklappt, THE WineEditor SHALL einmalig `GET /wines/{id}` abrufen und das Vorschaubild (`imageUrl`) sowie die Detailfelder anzeigen; die Detailantwort SHALL für die Dauer der Sitzung zwischengespeichert werden.
4. THE WineEditor SHALL die Konfidenz nicht als verlässlich darstellen und einen Hinweis zeigen, dass jeder Treffer vor dem Übernehmen zu prüfen ist.
5. WHEN keine Kandidaten gefunden wurden, THE WineEditor SHALL „Kein Treffer“ anzeigen.
6. THE WineEditor SHALL je Kandidat einen Button „Übernehmen“ anbieten, dessen zugänglicher Name Name und Jahrgang des Kandidaten enthält.

### Requirement 4: Übernehmen in das Formular [editor, Vertrag]

**User Story:** Als Benutzer möchte ich mit einem Klick den Namen und die leeren Felder aus dem Treffer übernehmen, ohne dass meine übrigen Eingaben überschrieben werden.

#### Acceptance Criteria

1. WHEN der Benutzer „Übernehmen“ betätigt, THE WineEditor SHALL (falls noch nicht geladen) die Detailantwort des Kandidaten abrufen und die Werte gemäß FieldMapping übertragen.
2. THE WineEditor SHALL den Namen des Treffers immer übernehmen (auch wenn das Namensfeld schon einen Wert hat) und alle anderen Felder nur füllen, wenn sie leer sind (`null`, fehlend, leerer String, leeres Array); andere Felder mit Wert SHALL unverändert bleiben. Hat der Treffer keinen Namen, bleibt der eigene. (Geändert 06.12.2026: Name wird mit übernommen.)
3. THE WineEditor SHALL Werte für Felder, die im FieldMapping als „neues Feld“ geführt sind, als zusätzliche Felder im Wein-JSON anlegen, wenn sie dort noch nicht existieren.
4. THE WineEditor SHALL für jedes gefüllte Feld in `field_sources` die Quelle und das Datum (`JJJJ-MM-TT`) eintragen und bei WineAPI-Kandidaten `wineapi_id` setzen.
5. THE WineEditor SHALL vor dem Speichern direkt am gewählten Treffer eine Zusammenfassung zeigen (Namensänderung „alt → neu“ und „n leere Felder werden gefüllt“ mit der Liste der Felder); erst Bestätigen speichert über den normalen Speicherpfad (Auto-Save, Konfliktschutz, Drei-Wege-Merge nach editor-output).
6. WHILE ein Entwurf ohne JSON-Datei geöffnet ist, THE WineEditor SHALL die Werte in den Entwurf übernehmen; geschrieben wird beim Anlegen des Entwurfs.
7. IF der Detailabruf scheitert, THEN THE WineEditor SHALL nur die Felder aus dem Suchtreffer übernehmen und darauf hinweisen, dass Details fehlen.
8. FOR ALL Weine und Kandidaten SHALL nach dem Übernehmen jedes vorher nicht leere Feld außer `name` seinen Wert behalten (Invariante, Property-Test für `mergeEmptyFields`, Beispieltests für den Namen).

### Requirement 5: Etiketten-Wizard – Auswahl [editor]

**User Story:** Als Benutzer möchte ich aus den Bildern ohne Daten eine Teilmenge für die Erkennung auswählen und Unbrauchbares direkt archivieren.

#### Acceptance Criteria

1. THE WineEditorApp SHALL einen Button „Etiketten erkennen“ in der Kopfzeile bereitstellen, der den Wizard mit allen Kandidaten (ohne Vorauswahl) öffnet: Bilder ohne JSON (Liste „unbekannt“) und angelegte Weine mit Bild, aber ohne Namen.
2. THE WineEditor SHALL beim geöffneten Bild eines einzelnen Weins einen Button „Etikett erkennen“ anbieten, der den Wizard nur für diesen Wein öffnet und die Auswahlstufe überspringt.
3. THE Etiketten-Wizard SHALL die Kandidaten als Kachelraster mit Vorschaubild und Dateiname anzeigen; beim Öffnen SHALL nichts ausgewählt sein. Auswahl per Klick (umschalten), per Rechteck-Auswahl (mit der Maus ein gestricheltes Rechteck ziehen, ohne native Textmarkierung des Browsers, auch auf einer Kachel beginnend; alle berührten Kacheln kommen zur bestehenden Auswahl dazu), sowie „Alle“ und „Keine“. Ohne Auswahl sind „Bilder vorbereiten“ und „Erkennung starten“ gesperrt. (Geändert 06.12.2026 nach Test durch Jonas: vorher alles vorausgewählt.)
4. THE Etiketten-Wizard SHALL einen Button „Auswahl archivieren“ anbieten, der die gewählten Bilder (bzw. Weine) nach Bestätigung über den bestehenden Archivpfad nach `_archive/` verschiebt und aus der Auswahl entfernt.
5. THE Etiketten-Wizard SHALL anzeigen, wie viele Bilder gewählt sind und eine grobe Kostenschätzung für den ungünstigsten Fall (alle Stufen) ausgeben.
6. WHEN der Benutzer die Erkennung zum ersten Mal in einer Sitzung startet, THE Etiketten-Wizard SHALL darauf hinweisen, dass Bilder an Drittanbieter (WineAPI, Anthropic) gesendet werden, und erst nach Bestätigung fortfahren.

### Requirement 6: Etiketten-Wizard – Vorbereitung [editor]

**User Story:** Als Benutzer möchte ich ein Bild drehen oder das Etikett markieren, wenn die Erkennung sonst scheitern würde.

#### Acceptance Criteria

1. THE Etiketten-Wizard SHALL die Ausrichtung zuerst aus den EXIF-Daten übernehmen.
2. THE Etiketten-Wizard SHALL je Bild optional Drehen in 90°-Schritten und das Aufziehen eines Etikett-Rechtecks erlauben; die Vorbereitung ist kein Pflichtschritt.
3. THE Etiketten-Wizard SHALL aus Drehung und Rechteck ein verkleinertes Arbeitsbild (längste Kante höchstens 1600 px, JPEG) erzeugen und nur dieses an Provider senden; die Originaldatei SHALL unverändert bleiben.
4. WHEN ein Bild in der Erkennung als `nicht erkannt` oder `unsicher` endet, THE Etiketten-Wizard SHALL anbieten, es vorzubereiten und nur dieses Bild erneut zu erkennen.

### Requirement 7: Etiketten-Wizard – Erkennung [editor]

**User Story:** Als Benutzer möchte ich, dass zuerst die günstige Erkennung probiert wird und nur bei Bedarf die teurere.

#### Acceptance Criteria

1. THE Etiketten-Wizard SHALL je Bild die Stufen in dieser Reihenfolge ausführen und abbrechen, sobald ein Ergebnis `wahrscheinlich` ist: (1) Vision-Standardmodell (Haiku), (2) Vision-Fallbackmodell (Sonnet), (3) WineAPI `POST /identify/image`, nur wenn die Stufen 1 und 2 keinen Namen gelesen haben und die Stufe im Wizard eingeschaltet ist. Nicht aktive oder nicht nutzbare Provider werden übersprungen.
2. THE Vision-Stufen SHALL die Etikettfelder als strukturiertes JSON gemäß FieldMapping lesen, keine Werte erfinden, keinen Jahrgang raten und unlesbare Felder als `null` liefern.
3. WHEN eine Vision-Stufe einen Namen gelesen hat, THE Etiketten-Wizard SHALL mit dem gelesenen Namen zuerst vinofyi (kostenlos) und, falls aktiv und das Kontingent es erlaubt, einmal WineAPI `POST /identify/text` abfragen und einen passenden Kandidaten zuordnen, wenn der Name übereinstimmt und (sofern der Kandidat einen Jahrgang hat) auch der Jahrgang.
4. THE Etiketten-Wizard SHALL ein Ergebnis als `wahrscheinlich` einstufen, wenn ein Name gelesen wurde und entweder ein Kandidat mit gleichem Jahrgang und ähnlichem Namen zugeordnet ist oder das Vision-Modell den Namen und mindestens zwei weitere Felder als sicher lesbar meldet; sonst `unsicher`, ohne Namen `nicht erkannt`.
5. THE Etiketten-Wizard SHALL Bilder nacheinander mit höchstens 2 gleichzeitigen Anfragen verarbeiten, den Fortschritt (n von m) anzeigen und einen Abbrechen-Button anbieten; bereits fertige Ergebnisse SHALL beim Abbrechen erhalten bleiben.
6. IF ein Provider mit 429 antwortet, THEN THE Etiketten-Wizard SHALL den Lauf pausieren, die Wartezeit anzeigen und danach fortsetzen oder auf Wunsch abbrechen.
7. IF ein Provider mit 401/403 antwortet, THEN THE Etiketten-Wizard SHALL diesen Provider für den Lauf deaktivieren und einen Hinweis auf den Schlüssel anzeigen.

### Requirement 8: Etiketten-Wizard – Ergebnisliste und Übernehmen [editor, Vertrag]

**User Story:** Als Benutzer möchte ich das Ergebnis als Liste prüfen, in der wahrscheinliche Treffer schon angehakt sind, und nichts versehentlich übernehmen.

#### Acceptance Criteria

1. THE Etiketten-Wizard SHALL die Ergebnisse als Liste von Karten zeigen: links das Bild groß genug zum Abgleichen (das Arbeitsbild, also gedreht und ggf. auf das Etikett zugeschnitten, bis ca. 520 px hoch), rechts daneben die erkannten Felder (Name, Jahrgang, Weingut bearbeitbar), Quelle je Feld, Einstufung und eine Checkbox „übernehmen“. (Geändert 06.12.2026.)
2. THE Etiketten-Wizard SHALL Ergebnisse mit Einstufung `wahrscheinlich` vorab anhaken; `unsicher` und `nicht erkannt` SHALL nicht angehakt sein.
3. THE Etiketten-Wizard SHALL je Ergebnis erlauben, es zu verwerfen (Haken entfernen), den zugeordneten Kandidaten gegen einen anderen aus der Trefferliste zu tauschen oder einzelne Felder vor dem Übernehmen zu ändern.
4. THE Etiketten-Wizard SHALL den Button „Erkennungen übernehmen“ nur aktivieren, wenn mindestens ein Ergebnis angehakt ist und die direkt daneben liegende Checkbox „Ich habe die Liste geprüft“ gesetzt ist; die Checkbox SHALL bei jedem Öffnen der Ergebnisliste leer sein.
5. WHEN der Benutzer übernimmt, THE WineEditorApp SHALL je angehaktem Ergebnis: bei einem Bild ohne JSON einen Entwurf mit `{Bild-Stem}.json` neben dem Bild anlegen (Editor-Spec Req 17.36/17.37, `tasting_date` aus EXIF); bei einem angelegten Wein nur leere Felder gemäß Requirement 4.2–4.4 füllen.
6. THE WineEditorApp SHALL bestehende JSON-Dateien nie ersetzen; existiert inzwischen eine JSON zum Bild, SHALL das Ergebnis übersprungen und als Konflikt gemeldet werden.
7. WHEN alle Übernahmen abgeschlossen sind, THE WineEditorApp SHALL die Editor-Liste neu einlesen (`refresh`) und eine Zusammenfassung (angelegt, ergänzt, übersprungen, Fehler) anzeigen.
9. WHEN der Wizard für einen einzelnen Wein aus dem Formular gestartet wurde, THE WineEditorApp SHALL diesen Wein nach dem Übernehmen geöffnet lassen bzw. den neu angelegten Eintrag öffnen und mit dem geschriebenen Stand neu laden; ohne Fehler oder Übersprungenes SHALL sich der Wizard dabei schließen. (Neu 06.12.2026.)
8. IF das Schreiben einer Datei scheitert, THEN THE WineEditorApp SHALL mit den übrigen Ergebnissen fortfahren und den Fehler in der Zusammenfassung nennen.

### Requirement 9: Interne Felder field_sources und wineapi_id [editor, pipeline, Vertrag]

**User Story:** Als Betreiber möchte ich nachvollziehen, woher ein Wert stammt, ohne dass das öffentlich sichtbar wird.

#### Acceptance Criteria

1. [Vertrag] THE Vertrag import-format SHALL `field_sources` (Objekt: Feldname → `{source, date}`) und `wineapi_id` (String, UUID) als optionale interne, schema-fremde Felder dokumentieren.
2. [Vertrag] THE Vertrag editor-output SHALL festhalten, dass der Editor beim Übernehmen zusätzlich `field_sources`, `wineapi_id` und die im FieldMapping als „neues Feld“ geführten Felder schreibt; alle übrigen schema-fremden Felder bleiben unverändert (Property 28).
3. [editor] THE WineEditor SHALL `field_sources` und `wineapi_id` in keinem Eingabefeld anzeigen; die Quelle eines Felds SHALL als kleines Symbol mit Tooltip am Feld erkennbar sein.
4. [editor] WHEN der Benutzer ein Feld mit Quelle von Hand ändert, THE WineEditor SHALL den Eintrag dieses Felds in `field_sources` auf `manual` setzen.
5. [pipeline] THE ImportScript SHALL `field_sources` und `wineapi_id` in `prepare` unverändert erhalten.

### Requirement 10: Export-Feldfilter [pipeline, Vertrag]

**User Story:** Als Betreiber möchte ich interne Felder aus der öffentlichen `wines.json` heraushalten.

#### Acceptance Criteria

1. [pipeline] WHEN die Phase `export` läuft, THE ImportScript SHALL die Felder der Standardliste `["wineapi_id", "field_sources"]` aus allen Einträgen von `wines.json` entfernen, bei beiden `scaffold_mode`-Werten.
2. [pipeline] WHERE die Config `export_exclude_fields` (Liste von Strings) enthält, THE ImportScript SHALL diese Felder zusätzlich entfernen; ein ungültiger Wert SHALL mit Exit-Code ungleich 0 und Meldung abbrechen, ohne `wines.json` zu schreiben.
3. [pipeline] THE Export-Feldfilter SHALL Quell-JSONs nicht verändern und die übrigen Felder, ihre Reihenfolge und die Sortierung unverändert lassen.
4. FOR ALL Eingaben SHALL kein Eintrag in `wines.json` ein ausgeschlossenes Feld enthalten, und der Filter SHALL idempotent sein (Property-Tests mit hypothesis).
5. [Vertrag] THE Vertrag export-format SHALL Filter, Standardliste und `export_exclude_fields` dokumentieren.

### Requirement 11: Fehlerbehandlung [editor]

#### Acceptance Criteria

1. THE WineEditorApp SHALL für 401/403 („Schlüssel ungültig“), 413 („Bild zu groß“), 429 („Limit erreicht“), Zeitüberschreitung, Netzwerkfehler, unerwartetes Antwortformat und sonstige Fehlerstatus (mit Statuscode) je eine deutsche Meldung mit Provider-Namen und `role="alert"` anzeigen.
2. IF eine Anfrage scheitert, THEN THE WineEditorApp SHALL keine Wein-Daten ändern und nichts speichern.
3. THE WineEditorApp SHALL keinen Schlüssel, auch nicht teilweise, in Meldungen ausgeben.

### Requirement 12: Verträge [Vertrag]

#### Acceptance Criteria

1. THE Verträge import-format, editor-output und export-format SHALL auf 1.2.0 angehoben werden, mit datiertem Changelog-Eintrag; der contracts-index SHALL die neuen Versionen ausweisen.
2. THE Vertrag editor-output SHALL als Invariante festhalten, dass kein API-Schlüssel in einer Datei im Import_Ordner landet und der Editor beim Übernehmen keine bestehende JSON-Datei ersetzt.
3. THE Maintainer SHALL vermerken, dass deploy-ftp (export-format) geprüft wurde und keine Auswirkung besteht, dass weinliste nur durch die Schemaerweiterung (Req 14) betroffen ist und shared unverändert bleibt.
4. THE Golden Fixtures SHALL `field_sources` und `wineapi_id` in mindestens einem Import-Fixture enthalten und in `fixtures/export/wines.json` in keinem Eintrag.

### Requirement 13: Qualität und Tests [editor, pipeline]

#### Acceptance Criteria

1. [editor] THE Tests SHALL ausschließlich gemockte Netzwerkaufrufe verwenden und fehlschlagen, wenn ein ungemockter Aufruf erfolgt.
2. [editor] THE Tests SHALL abdecken: Mehrfachklick ergibt eine Anfrage je Provider, Weinwechsel während laufender Suche, fehlender Schlüssel, Teilausfall eines Providers, nur leere Felder werden gefüllt (Property-Test, fast-check, ≥ 100 Läufe), Stufenabbruch bei `wahrscheinlich`, Übernehmen nur mit gesetzter Checkbox, kein Überschreiben bestehender JSON, Refresh nach Übernehmen.
3. [editor] THE Tests SHALL prüfen, dass kein Schlüssel in Meldungen, Wein-JSON oder geschriebenen Dateien vorkommt.
4. [editor] THE WineEditorApp SHALL alle neuen Buttons mit zugänglichem Namen versehen und Fokus nach Suche/Fehler auf Trefferliste bzw. Meldung setzen.

### Requirement 14: Neue Felder in Schema, Editor und Weinliste [editor, weinliste, Vertrag]

**User Story:** Als Benutzer möchte ich die zusätzlichen Angaben aus der API auch im Editor bearbeiten und in der Weinliste sehen.

#### Acceptance Criteria

1. [Vertrag] THE `wine-schema.json` SHALL um die Felder `alcohol` (number, `decimals` 1), `body` (text), `acidity` (text), `market_price` (text) und `pairings` (multi-value) erweitert werden, alle mit `filter_type: null` und `default_filter: false`.
2. [editor] THE WineEditor SHALL die neuen Felder wie alle Schema-Felder im Formular anzeigen und speichern.
3. [weinliste] THE Weinliste SHALL die neuen Felder in der Detailansicht mit deutschen Beschriftungen anzeigen, wenn sie gesetzt sind. Filter für die neuen Felder folgen später, weil sie eine Änderung an shared (`FilterState`) brauchen.
4. [pipeline] THE ImportScript SHALL die neuen Felder in `wines.json` exportieren; bei `scaffold_mode=true` werden fehlende als `null` ergänzt.
5. [Vertrag] THE Verträge import-format und export-format SHALL die Schemaerweiterung im Changelog nennen; weinliste ist dabei Konsument mit Auswirkung (Anzeige und Filter).

### Requirement 15: Übersetzung der API-Werte [editor]

**User Story:** Als Benutzer möchte ich deutsche Werte, ohne dafür zu bezahlen.

#### Acceptance Criteria

1. THE WineEditorApp SHALL englische Werte für `type`, `country`, `body`, `acidity` und `pairings` beim Übernehmen über feste Übersetzungstabellen ins Deutsche übertragen; unbekannte Werte SHALL unverändert übernommen und in der Zusammenfassung markiert werden.
2. THE Vision-Stufen SHALL ihre Felder direkt auf Deutsch liefern (Vorgabe im Prompt, keine Zusatzkosten).
3. THE WineEditorApp SHALL `description` aus der WineAPI unverändert (englisch) übernehmen; eine kostenpflichtige Übersetzung findet nicht statt.
4. FOR ALL Werte einer Übersetzungstabelle SHALL die Übersetzung deterministisch und idempotent sein (Property-Test).

### Requirement 16: Sparsamer Umgang mit dem WineAPI-Kontingent [editor]

**User Story:** Als Benutzer mit freiem WineAPI-Schlüssel möchte ich den großen Erstimport schaffen, ohne das Kontingent unbemerkt aufzubrauchen.

#### Acceptance Criteria

1. THE WineEditorApp SHALL die Anzahl der WineAPI-Anfragen je Kalendermonat lokal im Browser zählen und in den Einstellungen anzeigen.
2. THE Etiketten-Wizard SHALL vor dem Start anzeigen, wie viele WineAPI-Anfragen der Lauf höchstens braucht, und einen Schalter „WineAPI im Wizard nutzen“ (Standard an) sowie „Bildsuche der WineAPI als letzte Stufe“ (Standard aus) anbieten.
3. THE Etiketten-Wizard SHALL WineAPI-Anfragen mit mindestens 1 Sekunde Abstand senden.
4. WHEN die WineAPI mit 429 antwortet, THE Etiketten-Wizard SHALL die WineAPI für den Rest des Laufs abschalten, mit den Vision-Stufen weiterarbeiten und den Hinweis „WineAPI-Limit erreicht, Rest nur per Etikett erkannt“ zeigen.
5. THE Formular-Assistent SHALL Detailabrufe (`GET /wines/{id}`) nur beim Aufklappen oder Übernehmen eines Kandidaten senden und je Sitzung zwischenspeichern.

## Offene Punkte

1. **Limits:** Freier WineAPI-Schlüssel, genaues Kontingent unbekannt. Entschieden: Suche nur auf Klick, kein Debounce (Req 2.4, 16).
