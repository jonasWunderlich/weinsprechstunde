# Implementation Plan: wineapi-search

Stand: Konzept, noch nicht begonnen. Reihenfolge: zuerst reine Bausteine und Verträge, dann Formular-Assistent, dann Wizard. Nach jeder Hauptaufgabe bleiben `npx ng build editor` und die Tests grün.

Befehle (Arbeitsordner `frontend/`): `npx ng test editor --watch=false`, `npx ng build editor`; Pipeline: `make test-pipeline`.

## Vorab (manuell, Jonas)

- [ ] 0.2 vinofyi in der Chrome-Konsole des Editors testen: `fetch('https://vinofyi.com/api/v1/search/?q=riesling')` (CORS, Flaschen, Bilder).
- [ ] 0.3 Anthropic-API-Schlüssel anlegen (console.anthropic.com).

## Tasks

- [ ] 1. Verträge anheben
  - [ ] 1.1 import-format 1.2.0: `field_sources`, `wineapi_id`, neue Felder aus dem Feld-Mapping. _Req 9.1, 12.1_
  - [ ] 1.2 editor-output 1.2.0: Schreiben der neuen und internen Felder, Invarianten (kein Schlüssel, keine JSON ersetzen). _Req 9.2, 12.2_
  - [ ] 1.3 export-format 1.2.0: Export-Feldfilter. _Req 10.5_
  - [ ] 1.4 contracts-index, Golden Fixtures, Vermerk weinliste/deploy-ftp/shared ohne Auswirkung. _Req 12.1, 12.3, 12.4_
- [ ] 1.5 `wine-schema.json` um `alcohol`, `body`, `acidity`, `market_price`, `pairings` erweitern; Weinliste-Detailansicht und Filter prüfen. _Req 14_
- [ ] 2. Pipeline: Export-Feldfilter mit `export_exclude_fields` + hypothesis-Tests. _Req 10_
- [ ] 3. Reine Bausteine (editor)
  - [ ] 3.1 `field-mapping.ts` mit Mapping-Tabelle und `mergeEmptyFields`. _Req 4.2–4.4_
  - [ ] 3.2 Property-Test: nicht leere Felder bleiben unverändert. _Req 4.8, 13.2_
  - [ ] 3.4 `translations.ts` mit Tabellen + Property-Test. _Req 15_
  - [ ] 3.3 Einstufung `wahrscheinlich/unsicher/nicht erkannt` und Namensnormalisierung. _Req 7.4_
- [ ] 4. Schlüssel und Einstellungen: `ApiKeyStore` (IndexedDB), `ProviderSettings` (Cookie), `WineApiUsage`, Dialog. _Req 1, 16.1_
- [ ] 5. Provider: WineAPI, vinofyi, Claude Vision mit gemockten Tests und Fehlerabbildung. _Req 7.2, 11_
- [ ] 6. Formular-Assistent
  - [ ] 6.1 Button „API durchsuchen“ + Provider-Schalter am Namensfeld. _Req 2_
  - [ ] 6.2 Trefferliste mit Detail-/Bildabruf beim Aufklappen. _Req 3_
  - [ ] 6.3 Übernehmen mit Zusammenfassung, `field_sources`, Quellsymbol am Feld. _Req 4, 9.3, 9.4_
- [ ] 7. Etiketten-Wizard
  - [ ] 7.1 Auswahl mit Mehrfachauswahl und „Auswahl archivieren“; Einzelstart am Bild. _Req 5_
  - [ ] 7.2 Vorbereitung: Drehen, Etikett-Rechteck, Arbeitsbild. _Req 6_
  - [ ] 7.3 `LabelRecognitionService`: Stufen (Haiku → Sonnet → optional WineAPI-Bild), Drosselung, WineAPI-Abschaltung bei 429, Abbrechen. _Req 7, 16_
  - [ ] 7.4 Ergebnisliste, Vorab-Haken, Prüf-Checkbox, Übernehmen, Refresh. _Req 8_
- [ ] 8. Tests der Edge-Fälle aus Req 13.2/13.3, Barrierefreiheit. _Req 13_
- [ ] 9. Einfalten in Domänen-Specs editor und pipeline; Eintrag in `ideas.md` als erledigt markieren; loses Skript `import_wines_by_wineapi.py` entfernen.
