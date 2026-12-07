# Vertrag: editor-output

- Version: 1.2.0
- Produzent (Eigentümer): editor
- Konsumenten: pipeline
- Changelog:
  - 1.2.0 (2026-12-06): Formular-Assistent und Etiketten-Wizard (Spec wineapi-search): füllen nur leere Felder (der Formular-Assistent übernimmt zusätzlich immer den Namen), schreiben `field_sources`/`wineapi_id`, legen per Wizard neue JSON neben Bildern an (nie eine bestehende ersetzen). Keine API-Schlüssel in Dateien.
  - 1.1.0 (2026-11-07): Konfliktschutz feldweise: abweichender Zeitstempel führt zu Drei-Wege-Merge; Konflikt nur bei Feldern mit abweichenden Änderungen auf beiden Seiten. Dateiformat und Schreibregeln unverändert. editor-output 1.1.0 geprüft, keine Auswirkung auf pipeline.
  - 1.0.0 (2026-11-06): Erstfassung aus Ist-Zustand.

Datenstruktur: [`wine-schema.json`](../../../wine-schema.json). Ordnerstruktur: [import-format](import-format.md). Dieser Vertrag beschreibt nur, was der Editor in den Import-Ordner schreibt.

## Schreibzugriffe (File System Access API, nur innerhalb des freigegebenen `import_dir`)

| Aktion | Ergebnis |
|---|---|
| Entwurf aus Bild anlegen | `{Bild-Stem}.json` im selben Ordner wie das Bild; alle Schema-Felder `null`, `image` = Bild-Dateiname, `tasting_date` = EXIF-Datum oder `null`; bei Formularanlage mit eingegebenen Feldwerten, `image` immer gesetzt |
| Bild mit bildlosem Eintrag verknüpfen | `image` des bestehenden Eintrags gesetzt, Bild im Ordner der JSON, keine zweite JSON |
| Auto-Save | `JSON.stringify(wine, null, 2)` in bestehende Datei (UTF-8) |
| Treffer übernehmen (Formular-Assistent) | Name immer ersetzt, sonst nur leere Felder gefüllt, `field_sources` je gefülltem Feld, `wineapi_id` bei WineAPI-Quelle; Schreiben über den Auto-Save-Weg (Konfliktschutz gilt) |
| Erkennungen übernehmen (Etiketten-Wizard) | Bild ohne JSON: neue `{Bild-Stem}.json` wie „Entwurf aus Bild“, nur wenn ein Name vorliegt und noch keine JSON existiert. Angelegter Wein: frisch lesen, nur leere Felder füllen, mit dessen `lastModified` schreiben. Danach Neuscan der Liste. |
| Archivieren | JSON + referenzierte Medien (`image`/`audio`/`video`) nach `import_dir/_archive/` verschoben (flach); Medien zuerst, JSON zuletzt; Rollback bei Fehler |

Der Editor löscht nie Dateien aus dem Import-Ordner (außer Entwurf-JSON beim Verknüpfen) und benennt nie nach `{tasting_date}-{slug}` um (das macht prepare).

## Auto-Save-Regeln

- Debounce 500 ms pro Feld.
- Beim Schreiben: Original-Objekt als Basis, nur bekannte Schema-Felder mit Formularwerten überschrieben; schema-fremde Felder unverändert.
- Wert `undefined` (nicht konvertierbar): Feld bleibt unverändert.
- Geleertes Feld (`null`): Schlüssel wird entfernt.
- Number-Felder: JSON-Zahl, Dezimal-Komma akzeptiert, Rundung nach `decimals` (`year` Integer, `rating` 1, `price` 2).
- `grape` und andere `multi-value`-Felder (`pairings`): Array aus getrimmten, nicht-leeren, duplikatfreien Tags.
- Interne Felder `field_sources`/`wineapi_id` werden wie Schema-Felder gespeichert, aber nicht als „weitere Felder“ angezeigt. Ändert der Benutzer ein übernommenes Feld, wird dessen Quelle `manual`.
- API-Schlüssel stehen nie in einer geschriebenen Datei.
- `audio`/`video`: Dateiname ohne Pfad, Datei existiert im Import-Ordner.
- Konfliktschutz: Vor dem Schreiben wird die Datei erneut gelesen. Entspricht `File.lastModified` dem zuletzt bekannten Wert, wird geschrieben. Sonst Drei-Wege-Merge je Feld (Basis = zuletzt bekannter Plattenstand, lokal, Platte; Vergleich in gespeicherten Typen, schema-fremde Felder eingeschlossen): nur lokal geänderte Felder lokal, nur auf der Platte geänderte von der Platte, gleich geänderte ohne Konflikt. Nur bei abweichend geänderten Feldern ist Konflikt; dann wird nicht geschrieben, bis der Benutzer je Feld eine Version wählt. Datei fehlt → kein Schreiben, Warnung. Das Schreiben selbst ist nicht atomar (Restrisiko bei gleichzeitiger Cloud-Synchronisation).

## Invarianten (Roundtrip)

- Property 28 (Schema-fremde Felder bleiben erhalten): Nach Laden und Auto-Save sind alle Felder außerhalb der WineSchema unverändert in der JSON; der Editor-Save ändert keine Felder außer den explizit gespeicherten. *Validates: Req 17.27.* Test: editor (fast-check).
- Vom Editor geschriebene Number-Felder entsprechen der Pipeline-Normalisierung (`prepare` ändert sie nicht mehr).
- Jeder Wein hat genau eine JSON-Quelldatei.

## Golden Fixture

- [`fixtures/import/2021/2021-01-18-keller-riesling-trocken.json`](fixtures/import/2021/2021-01-18-keller-riesling-trocken.json).
- Test editor: `frontend/projects/editor/src/app/models/contract-fixture.spec.ts`.
- Test pipeline: `scripts/tests/pipeline/test_contract_fixtures.py`.
