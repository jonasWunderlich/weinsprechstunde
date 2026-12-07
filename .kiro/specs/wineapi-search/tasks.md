# Implementation Plan: wineapi-search

Stand 06.12.2026: umgesetzt (PR #3), offen sind nur 0.3 und der Praxistest mit echten Schlüsseln. Reihenfolge: zuerst reine Bausteine und Verträge, dann Formular-Assistent, dann Wizard. Nach jeder Hauptaufgabe bleiben `npx ng build editor` und die Tests grün.

Befehle (Arbeitsordner `frontend/`): `npx ng test editor --watch=false`, `npx ng build editor`; Pipeline: `make test-pipeline`.

## Vorab (manuell, Jonas)

- [x] 0.2 vinofyi in der Chrome-Konsole getestet (06.12.2026): CORS ok, `/wines/?search=` liefert Weine ohne Jahrgang und Bild.
- [ ] 0.3 Anthropic-API-Schlüssel anlegen (console.anthropic.com).

## Tasks

- [x] 1. Verträge anheben
  - [x] 1.1 import-format 1.2.0: `field_sources`, `wineapi_id`, neue Felder aus dem Feld-Mapping. _Req 9.1, 12.1_
  - [x] 1.2 editor-output 1.2.0: Schreiben der neuen und internen Felder, Invarianten (kein Schlüssel, keine JSON ersetzen). _Req 9.2, 12.2_
  - [x] 1.3 export-format 1.2.0: Export-Feldfilter. _Req 10.5_
  - [x] 1.4 contracts-index, Golden Fixtures, Vermerk weinliste/deploy-ftp/shared ohne Auswirkung. _Req 12.1, 12.3, 12.4_
- [x] 1.5 `wine-schema.json` um `alcohol`, `body`, `acidity`, `market_price`, `pairings` erweitern; Weinliste-Detailansicht und Filter prüfen. _Req 14_ (Detailansicht fertig; Filter bleiben `null`, siehe 10.)
- [x] 2. Pipeline: Export-Feldfilter mit `export_exclude_fields` + hypothesis-Tests. _Req 10_
- [x] 3. Reine Bausteine (editor)
  - [x] 3.1 `field-mapping.ts` mit Mapping-Tabelle und `mergeEmptyFields`. _Req 4.2–4.4_
  - [x] 3.2 Property-Test: nicht leere Felder bleiben unverändert. _Req 4.8, 13.2_
  - [x] 3.4 `translations.ts` mit Tabellen + Property-Test. _Req 15_
  - [x] 3.3 Einstufung `wahrscheinlich/unsicher/nicht erkannt` und Namensnormalisierung. _Req 7.4_
- [x] 4. Schlüssel und Einstellungen: `ApiKeyStore` (IndexedDB), `ProviderSettings` (Cookie), `WineApiUsage`, Dialog. _Req 1, 16.1_
- [x] 5. Provider: WineAPI, vinofyi, Claude Vision mit gemockten Tests und Fehlerabbildung. _Req 7.2, 11_
- [x] 6. Formular-Assistent
  - [x] 6.1 Button „API durchsuchen“ + Provider-Schalter am Namensfeld. _Req 2_
  - [x] 6.2 Trefferliste mit Detail-/Bildabruf beim Aufklappen. _Req 3_
  - [x] 6.3 Übernehmen mit Zusammenfassung, `field_sources`, Quellsymbol am Feld. _Req 4, 9.3, 9.4_
- [x] 7. Etiketten-Wizard
  - [x] 7.1 Auswahl mit Mehrfachauswahl und „Auswahl archivieren“; Einzelstart am Bild. _Req 5_
  - [x] 7.2 Vorbereitung: Drehen, Etikett-Rechteck, Arbeitsbild. _Req 6_
  - [x] 7.3 `LabelRecognitionService`: Stufen (Haiku → Sonnet → optional WineAPI-Bild), Drosselung, WineAPI-Abschaltung bei 429, Abbrechen. _Req 7, 16_ (umgesetzt in `recognition.ts` + `LabelWizardService`)
  - [x] 7.4 Ergebnisliste, Vorab-Haken, Prüf-Checkbox, Übernehmen, Refresh. _Req 8_
- [x] 8. Tests der Edge-Fälle aus Req 13.2/13.3, Barrierefreiheit. _Req 13_
- [x] 9. Einfalten in Domänen-Specs editor und pipeline; Eintrag in `ideas.md` als erledigt markieren; loses Skript `import_wines_by_wineapi.py` entfernen.

## Nachträge

- [x] 13. Bildauswahl: keine Vorauswahl, Rechteck-Auswahl mit der Maus als gestricheltes Rechteck, ohne Browser-Textmarkierung (`hitIds`, `setSelection`), Tests. _Req 5.1, 5.3_
- [x] 12. Überarbeitung nach Test (06.12.2026): Suche direkt unter dem Namensfeld, Name beim Übernehmen immer setzen, großes Bild im Wizard-Ergebnis, Wein bleibt nach Einzelstart geöffnet, einheitliche Optik. _Req 2.1, 4.2, 8.1, 8.9_

- [ ] 10. Weinliste-Filter für die neuen Felder (z. B. Bereich für `alcohol`, Auswahl für `body`/`pairings`); braucht Änderung am gemeinsamen FilterState. _Req 14_
- [ ] 11. Praxistest mit echten Schlüsseln in Chrome: Formular-Suche, Wizard mit 5–10 Bildern, WineAPI-Zähler beobachten; danach Kosten-Richtwert in `estimate` anpassen.

Tests: `assist/assist-pure.spec.ts` (Property-Tests Mapping/Übersetzung, Parser), `recognition.spec.ts` (Stufen), `assist.service.spec.ts` (fetch-Mock, Mehrfachklick, Teilausfall, Weinwechsel, Schlüssel nie in Meldungen), `label-wizard.service.spec.ts` (Übernehmen, kein Überschreiben, Refresh), `components/label-wizard/label-wizard.spec.ts` (Prüf-Checkbox), pipeline `test_export_filter.py`.
