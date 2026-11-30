# Requirements Document

## Introduction

Das Feature bindet die API von wineapi.io in den Editor ein, um einen Wein in einem Katalog zu identifizieren. Der Benutzer sucht per Text (Namensfeld) oder per Bild (Original-Bilddatei), prüft die Kandidaten in einer Vorschau und bestätigt genau einen Treffer. Erst nach der Bestätigung ruft der Editor die Details ab, schreibt die Antwort als Datei `api-results/wineapi/<id>.json` in den Import-Ordner und setzt das interne Feld `wineapi_id` im Wein-JSON.

Nicht Teil dieses Features: das Übernehmen der API-Daten in die Wein-Felder, ein weiterer Detail-Aufruf über den Pflichtaufruf hinaus, Massensuche, automatische Suche, Archivieren der `api-results`-Dateien sowie Änderungen an Weinliste, deploy-ftp und shared.

Betroffene Domänen und Verträge (Details stehen dort, hier nur Verweise):
- Domäne editor: #[[file:.kiro/specs/editor/requirements.md]]
- Domäne pipeline: #[[file:.kiro/specs/pipeline/requirements.md]]
- Vertrag import-format (1.1.0 → 1.2.0): #[[file:.kiro/specs/contracts/import-format.md]]
- Vertrag editor-output (1.1.0 → 1.2.0): #[[file:.kiro/specs/contracts/editor-output.md]]
- Vertrag export-format (1.1.0 → 1.2.0): #[[file:.kiro/specs/contracts/export-format.md]]
- Index: #[[file:.kiro/specs/contracts/contracts-index.md]]

Jede Anforderung trägt eine Domänenzuordnung (`[editor]`, `[pipeline]`, `[Vertrag]`), damit sie später in die Domänen-Specs eingefaltet werden kann. Weinliste, deploy-ftp und shared erhalten nur den Vermerk „Vertragsänderung geprüft, keine Auswirkung" (Requirement 11).

Verifizierte API-Fakten (ohne Schlüssel): Basis-URL `https://api.wineapi.io`, Authentifizierung per Header `X-API-Key`. Der Server beantwortet den CORS-Preflight für `weinsprechstunde.de` mit den erlaubten Headern `content-type` und `x-api-key`; der Browser greift direkt zu. Die Felder `confidence` sind nicht verlässlich (falscher Jahrgang mit `confidence` 1, nicht erkanntes Etikett mit `wine` = `null`). Treffer werden deshalb nie automatisch übernommen. Quota und Rate-Limits sind unbekannt.

## Glossary

- **WineEditorApp**: Statische Angular-App der Domäne editor (siehe Editor-Spec).
- **WineEditor**: Bearbeitungsformular für einen Eintrag der WineEditorApp.
- **WineApi**: Dienst wineapi.io unter `https://api.wineapi.io`.
- **WineApiClient**: Komponente der WineEditorApp, die Anfragen an die WineApi stellt (`fetch`).
- **ApiKeyStore**: Komponente der WineEditorApp, die den API-Schlüssel im IndexedDB des Browsers hält.
- **Suchlauf**: Eine Anfrage an `POST /identify/text` oder `POST /identify/image`, ausgelöst durch einen Klick.
- **Kandidat**: Treffer der WineApi mit `id` (UUID), `name`, optional `vintage`, `type`, `winery`, `region`, `country`, `ratingsCount`, `confidence`.
- **Suchergebnis**: Antwort eines Suchlaufs mit `confidence`, `wine` (Kandidat oder `null`) und `suggestions` (Kandidaten-Array); bei der Bildsuche zusätzlich `submissionId`.
- **Kein-Treffer-Ergebnis**: Nichtleere Antwort mit `wine` = `null` und leeren `suggestions`.
- **Detailantwort**: Antwort von `GET /wines/{id}` für einen Kandidaten.
- **ResultFile**: Datei `<import_dir>/api-results/wineapi/<id>.json` mit der Detailantwort als eingerücktem JSON.
- **ApiResultsDir**: Ordner `api-results/` auf oberster Ebene von `import_dir`.
- **wineapi_id**: Internes, schema-fremdes Feld im Wein-JSON (String, UUID); verweist auf die ResultFile.
- **ResultPreview**: Ausklappbarer Bereich unter dem Bild im WineEditor mit Kandidatenliste und Rohantwort.
- **Export_Feldfilter**: Filter der Pipeline-Phase `export`, der konfigurierte Felder aus `wines.json` entfernt.
- **ImportScript**: Python-Pipeline (`prepare`, `export`, `image-export`, `optimize-images`), siehe Pipeline-Spec.
- **Import_Ordner**: Das vom Benutzer freigegebene `import_dir`.

## Requirements

### Requirement 1: API-Schlüssel verwalten [editor]

**User Story:** Als Benutzer des Editors möchte ich meinen wineapi.io-Schlüssel im Editor eingeben und wieder löschen können, damit die Suche ohne Schlüssel im Code oder in Dateien funktioniert.

#### Acceptance Criteria

1. THE WineEditorApp SHALL ein maskiertes Eingabefeld (oder einen Dialog) für den API-Schlüssel mit je einer Schaltfläche zum Speichern und zum Löschen bereitstellen.
2. WHEN der Benutzer einen Schlüssel speichert, der nach Entfernen von führenden und nachfolgenden Leerzeichen mindestens 1 und höchstens 256 Zeichen lang ist, THE ApiKeyStore SHALL den getrimmten Schlüssel in der IndexedDB des Browsers des aktuellen Geräts ablegen, einen zuvor gespeicherten Schlüssel dabei ersetzen und dem Benutzer innerhalb von 1 Sekunde eine Erfolgsmeldung anzeigen.
3. IF der Benutzer speichert und das Eingabefeld leer ist, nur aus Leerzeichen besteht oder länger als 256 Zeichen ist, THEN THE WineEditorApp SHALL den Speichervorgang ablehnen, eine Fehlermeldung zur ungültigen Eingabe anzeigen und den bisher gespeicherten Schlüssel unverändert lassen.
4. WHEN der Benutzer den Schlüssel löscht, THE ApiKeyStore SHALL den gespeicherten Schlüssel aus der IndexedDB entfernen, sodass ein anschließendes Lesen keinen Schlüssel liefert, und das Eingabefeld leeren.
5. IF das Schreiben in oder Löschen aus der IndexedDB fehlschlägt oder IndexedDB nicht verfügbar ist, THEN THE WineEditorApp SHALL eine Fehlermeldung anzeigen, die den Fehlschlag benennt, und den zuvor gespeicherten Zustand unverändert lassen.
6. THE WineEditorApp SHALL den API-Schlüssel ausschließlich im ApiKeyStore und im Header `X-API-Key` der Anfragen an die WineApi verwenden.
7. WHILE kein API-Schlüssel im ApiKeyStore gespeichert ist, THE WineEditor SHALL alle Such-Buttons deaktiviert halten und einen sichtbaren Hinweis anzeigen, dass ein Schlüssel einzugeben ist.
8. WHEN ein API-Schlüssel erfolgreich gespeichert wurde, THE WineEditor SHALL die Such-Buttons ohne erneutes Laden der Seite aktivieren und den Hinweis ausblenden.
9. THE WineEditorApp SHALL den API-Schlüssel in keiner Fehlermeldung, keinem Log-Eintrag, keiner Wein-JSON, keiner ResultFile, keinem Import_Ordner, keiner Config und keinem Build-Bundle enthalten.
10. THE WineEditorApp SHALL einen gespeicherten Schlüssel nur maskiert darstellen (Eingabefeld vom Typ Passwort oder Anzeige durch Platzhalterzeichen, ohne Klartext-Zeichen des Schlüssels).

### Requirement 2: Textsuche [editor]

**User Story:** Als Benutzer möchte ich den Namen eines Weins im Katalog suchen, damit ich Kandidaten für den Wein sehe.

#### Acceptance Criteria

1. THE WineEditor SHALL im Bereich des Namensfeldes einen Button „Suchen" anzeigen.
2. WHILE das Namensfeld nach `trim` nichtleeren Text mit höchstens 200 Zeichen enthält und ein API-Schlüssel vorhanden ist und kein Suchlauf läuft, THE WineEditor SHALL den Button „Suchen" aktivieren.
3. WHILE das Namensfeld nach `trim` leer ist oder mehr als 200 Zeichen enthält oder kein API-Schlüssel vorhanden ist oder ein Suchlauf läuft, THE WineEditor SHALL den Button „Suchen" deaktivieren.
4. WHEN der Benutzer „Suchen" betätigt, THE WineApiClient SHALL `POST /identify/text` mit dem JSON `{"query": "<Text>"}` senden, wobei `<Text>` genau der Text im Namensfeld ist.
5. WHEN der Benutzer „Suchen" betätigt, THE WineApiClient SHALL den Header `X-API-Key` mit dem gespeicherten Schlüssel senden.
6. WHERE ein Entwurf ohne JSON-Datei geöffnet ist und das Namensfeld nichtleeren Text enthält, THE WineEditor SHALL die Textsuche ohne Anlegen einer JSON-Datei erlauben.
7. WHEN eine gültige Antwort eintrifft, THE WineEditor SHALL die Kandidaten in der ResultPreview anzeigen (Requirement 5) und den Fokus auf den Vorschaubereich setzen.
8. WHILE ein Suchlauf läuft, THE WineEditor SHALL einen Ladehinweis im Bereich des Namensfeldes anzeigen und ihn ausblenden, sobald der Suchlauf mit Antwort, Fehler oder Timeout endet.
9. IF die Antwort nicht innerhalb von 30 Sekunden eintrifft, der Server mit einem Fehlerstatus antwortet oder die Antwort kein gültiges Ergebnisformat hat, THEN THE WineEditor SHALL eine Fehlermeldung mit der Fehlerursache anzeigen, den Button „Suchen" wieder aktivieren und den bisherigen Inhalt des Formulars und der ResultPreview unverändert lassen.
10. WHEN eine gültige Antwort mit null Kandidaten eintrifft, THE WineEditor SHALL in der ResultPreview den Hinweis „Kein Treffer" anzeigen und den Fokus auf den Vorschaubereich setzen.

### Requirement 3: Bildsuche [editor]

**User Story:** Als Benutzer möchte ich ein Weinetikett im Katalog suchen, damit ich einen Wein auch ohne verlässlichen Namen identifizieren kann.

#### Acceptance Criteria

1. WHILE dem Wein ein Bild zugeordnet und die Bilddatei im Import_Ordner lesbar ist, THE WineEditor SHALL einen Bildsuche-Button mit dem sichtbaren Label „Bild im Katalog suchen" horizontal mittig am unteren Rand des Bild-Vorschaubereichs anzeigen.
2. IF dem Wein kein Bild zugeordnet ist oder die Bilddatei im Import_Ordner nicht lesbar ist, THEN THE WineEditor SHALL den Bildsuche-Button nicht anzeigen.
3. WHILE kein API-Schlüssel vorhanden ist oder ein Bildsuchlauf läuft, THE WineEditor SHALL den Bildsuche-Button deaktivieren, sodass er keinen Klick auslöst und keine zweite Anfrage gestartet wird.
4. WHEN der Benutzer den aktivierten Bildsuche-Button betätigt, THE WineApiClient SHALL `POST /identify/image` als `multipart/form-data` mit dem Feld `image` senden, dessen Inhalt byteidentisch mit der Original-Bilddatei aus dem Import_Ordner ist (kein Skalieren, Zuschneiden oder Umkodieren).
5. WHEN eine gültige Antwort mit mindestens einem Kandidaten eintrifft, THE WineEditor SHALL alle gelieferten Kandidaten in der ResultPreview anzeigen und den Tastaturfokus auf den Vorschaubereich setzen.
6. WHEN eine gültige Antwort ohne Kandidaten eintrifft, THE WineEditor SHALL in der ResultPreview den Hinweis „Kein Treffer" anzeigen und den Bildsuche-Button wieder aktivieren.
7. IF die Anfrage fehlschlägt (Netzwerkfehler, Zeitüberschreitung nach 30 Sekunden, Fehlerantwort des Servers oder ungültige Antwort), THEN THE WineEditor SHALL eine Fehlermeldung anzeigen, die Wein-Daten unverändert lassen und den Bildsuche-Button wieder aktivieren.
8. WHEN der Benutzer in einer Sitzung zum ersten Mal die Bildsuche betätigt, THE WineEditor SHALL vor dem Senden einen Hinweis anzeigen, dass das Bild an einen Drittanbieter gesendet wird, und die Anfrage erst nach Bestätigung des Benutzers senden.
9. IF der Benutzer den Drittanbieter-Hinweis ablehnt oder schließt, THEN THE WineEditor SHALL keine Anfrage senden und den Hinweis beim nächsten Betätigen der Bildsuche erneut anzeigen.

### Requirement 4: Wiederholte Suche und Nebenläufigkeit [editor]

**User Story:** Als Benutzer möchte ich erkennen, ob bereits ein Ergebnis vorliegt, und versehentliche Mehrfachanfragen vermeiden, damit ich das Kontingent der WineApi schone.

#### Acceptance Criteria

1. WHILE der ausgewählte Wein eine nicht leere `wineapi_id` besitzt, THE WineEditor SHALL den Textsuche-Button mit „Erneut suchen" und den Bildsuche-Button mit „Bild erneut suchen" beschriften.
2. WHILE der ausgewählte Wein keine oder eine leere `wineapi_id` besitzt, THE WineEditor SHALL den Textsuche-Button mit „Suchen" und den Bildsuche-Button mit „Bild im Katalog suchen" beschriften.
3. THE WineApiClient SHALL Anfragen an die WineApi ausschließlich nach einem Klick auf einen Such- oder Übernehmen-Button senden; Auswahl eines Weins, Laden, Speichern und Eingaben in Formularfeldern SHALL keine Anfrage auslösen.
4. WHILE ein Suchlauf oder ein Übernehmen läuft, THE WineEditor SHALL beide Such-Buttons sowie alle „Übernehmen"-Buttons deaktivieren und `aria-busy="true"` auf dem betroffenen Bereich setzen.
5. WHEN ein Suchlauf oder ein Übernehmen endet (Erfolg, Fehler oder Abbruch), THE WineEditor SHALL die Buttons wieder aktivieren und `aria-busy` entfernen oder auf `"false"` setzen.
6. WHEN der Benutzer während eines laufenden Suchlaufs oder Übernehmens erneut auf einen Such- oder Übernehmen-Button klickt, THE WineEditor SHALL keine zusätzliche Anfrage senden; pro Wein läuft höchstens eine Anfrage gleichzeitig.
7. WHEN der Benutzer während eines laufenden Suchlaufs oder Übernehmens einen anderen Wein auswählt, THE WineEditor SHALL die Antwort der früheren Auswahl verwerfen, sie weder anzeigen noch in die Daten übernehmen oder speichern, und den Bedienzustand des neu gewählten Weins gemäß Kriterium 4 und 5 nur von dessen eigenen laufenden Anfragen abhängig machen.
8. IF eine Anfrage 30 Sekunden ohne Antwort bleibt, THEN THE WineApiClient SHALL die Anfrage abbrechen, THE WineEditor SHALL die Fehlermeldung aus Requirement 7 anzeigen und die bisherigen Weindaten unverändert lassen.

### Requirement 5: Vorschau der Kandidaten [editor]

**User Story:** Als Benutzer möchte ich die Kandidaten und die Rohantwort prüfen, damit ich selbst entscheide, ob ein Treffer passt.

#### Acceptance Criteria

1. THE WineEditor SHALL unter dem Bild eine ausklappbare ResultPreview anzeigen, deren Schaltelement `aria-expanded="true"` im ausgeklappten und `aria-expanded="false"` im eingeklappten Zustand trägt.
2. WHEN ein Suchlauf erfolgreich endet, THE WineEditor SHALL die ResultPreview ausklappen und die Kandidaten anzeigen, wobei `wine` (falls nicht `null`) an Position 1 steht, danach die `suggestions` in Antwortreihenfolge.
3. IF eine Suchantwort weder `wine` (nicht `null`) noch ein Element in `suggestions` enthält, THEN THE WineEditor SHALL in der ausgeklappten ResultPreview den Hinweis „Kein Treffer" anzeigen und die Rohantwort gemäß Kriterium 6 weiterhin anzeigen.
4. THE WineEditor SHALL je Kandidat `name`, `vintage`, `winery`, `region`, `country` und `confidence` anzeigen und jeden fehlenden Wert (nicht vorhanden, `null` oder leerer String) als „–" darstellen.
5. THE WineEditor SHALL je Kandidat genau einen Button „Übernehmen" bereitstellen, dessen zugänglicher Name den Namen und den Jahrgang des Kandidaten enthält (fehlende Werte als „–").
6. THE WineEditor SHALL unter den Kandidaten die rohe Antwort des Suchlaufs als mit 2 Leerzeichen eingerückten JSON-Text in einem `<pre>`-Element anzeigen.
7. WHILE der ausgewählte Wein eine `wineapi_id` besitzt und für diesen Wein kein aktueller Suchlauf vorliegt, THE ResultPreview SHALL den Inhalt der ResultFile `<id>.json` als mit 2 Leerzeichen eingerückten JSON-Text in einem `<pre>`-Element anzeigen.
8. IF der Wein eine `wineapi_id` besitzt und die ResultFile fehlt, nicht lesbar oder kein gültiges JSON ist, THEN THE ResultPreview SHALL anstelle des Inhalts einen Hinweis anzeigen, dass die Datei fehlt bzw. nicht gelesen werden kann, ohne den übrigen Editor zu blockieren.
9. THE WineEditor SHALL in der ResultPreview, solange Kandidaten angezeigt werden, die Konfidenz nicht als verlässlich darstellen und einen Hinweis anzeigen, dass jeder Treffer vor dem Übernehmen zu prüfen ist.
10. WHEN der Benutzer einen anderen Wein auswählt, THE WineEditor SHALL innerhalb desselben Änderungszyklus Kandidaten, Rohantwort und Hinweise des vorherigen Weins aus der ResultPreview entfernen.

### Requirement 6: Bestätigen und Speichern [editor]

**User Story:** Als Benutzer möchte ich einen Treffer bestätigen und das Ergebnis speichern, damit der Wein dauerhaft mit dem Katalogeintrag verknüpft ist.

#### Acceptance Criteria

1. WHILE ein Kandidat nicht bestätigt ist, THE WineEditor SHALL keine Datei schreiben und `wineapi_id` nicht ändern.
2. WHEN der Benutzer bei einem Kandidaten „Übernehmen" betätigt, THE WineApiClient SHALL `GET /wines/{id}` genau einmal mit der `id` dieses Kandidaten aufrufen.
3. WHILE der Detailaufruf oder das Schreiben der ResultFile läuft, THE WineEditor SHALL die Schaltfläche „Übernehmen" deaktivieren und einen Ladezustand anzeigen, sodass ein zweites Übernehmen nicht ausgelöst werden kann.
4. WHEN die Detailantwort erfolgreich eintrifft, THE WineEditor SHALL die ResultFile `api-results/wineapi/<id>.json` mit der Detailantwort als eingerücktem JSON (UTF-8) in den Import_Ordner schreiben und fehlende Ordner anlegen.
5. WHEN die ResultFile erfolgreich geschrieben ist, THE WineEditor SHALL `wineapi_id` mit der `id` im Wein-JSON über den normalen Speicherpfad des Editors setzen (Warteschlange und Konfliktschutz nach Editor-Spec Req 17.21a und 17.25 gelten weiter).
6. WHEN `wineapi_id` erfolgreich gespeichert ist, THE WineEditor SHALL eine Erfolgsmeldung mit `role="status"` anzeigen.
7. IF der Detailaufruf scheitert (Netzwerkfehler, Fehlerantwort oder keine Antwort innerhalb von 30 Sekunden), THEN THE WineEditor SHALL keine Datei schreiben, `wineapi_id` nicht setzen, die Kandidatenliste erhalten und eine Fehlermeldung mit `role="alert"` anzeigen, die die Ursache des Fehlschlags nennt.
8. IF das Schreiben der ResultFile scheitert, THEN THE WineEditor SHALL `wineapi_id` nicht setzen, keine unvollständige ResultFile zurücklassen und eine Fehlermeldung mit `role="alert"` anzeigen.
9. IF das Setzen von `wineapi_id` nach erfolgreichem Schreiben der ResultFile nicht gespeichert werden kann, THEN THE WineEditor SHALL die ResultFile bestehen lassen, den bisherigen `wineapi_id`-Wert unverändert lassen und eine Fehlermeldung mit `role="alert"` anzeigen, die auf das fehlgeschlagene Speichern hinweist.
10. WHEN eine ResultFile mit derselben `id` bereits existiert, THE WineEditor SHALL diese Datei überschreiben.
11. WHEN der Benutzer nach einem früheren Ergebnis einen Kandidaten mit anderer `id` bestätigt, THE WineEditor SHALL eine neue ResultFile anlegen und die bisherige ResultFile unverändert lassen.
12. WHILE ein Entwurf ohne JSON-Datei geöffnet ist, THE WineEditor SHALL „Übernehmen" deaktivieren, bis der Wein angelegt ist (Editor-Spec Req 17.39).
13. WHEN das Übernehmen erfolgreich abgeschlossen ist, THE WineEditor SHALL alle Wein-Felder außer `wineapi_id` (z. B. `name`, `year`, `country`) unverändert lassen.
14. FOR ALL erfolgreich übernommenen Kandidaten SHALL das Lesen und Parsen der ResultFile `<wineapi_id>.json` ein Objekt ergeben, das der Detailantwort inhaltlich gleich ist (Round-Trip: schreiben, lesen, parsen, ohne Datenverlust).

### Requirement 7: Fehlerbehandlung [editor]

**User Story:** Als Benutzer möchte ich bei Fehlern der WineApi eine verständliche Meldung sehen, damit ich weiß, was zu tun ist.

#### Acceptance Criteria

1. IF die WineApi mit 401 oder 403 antwortet, THEN THE WineEditor SHALL innerhalb von 1 Sekunde nach Eingang der Antwort eine deutsche Fehlermeldung anzeigen, dass der API-Schlüssel ungültig ist, und nichts speichern; bereits gespeicherte Daten und der Formularinhalt bleiben unverändert.
2. IF die WineApi mit 429 antwortet, THEN THE WineEditor SHALL innerhalb von 1 Sekunde nach Eingang der Antwort eine deutsche Fehlermeldung anzeigen, dass das Limit erreicht ist, und nichts speichern; bereits gespeicherte Daten und der Formularinhalt bleiben unverändert.
3. IF die WineApi bei der Bildsuche mit 413 antwortet, THEN THE WineEditor SHALL innerhalb von 1 Sekunde nach Eingang der Antwort eine deutsche Fehlermeldung anzeigen, dass das Bild zu groß ist, und nichts speichern; bereits gespeicherte Daten und der Formularinhalt bleiben unverändert.
4. IF ein Netzwerkfehler auftritt oder die WineApi nicht innerhalb des konfigurierten Timeouts antwortet, THEN THE WineEditor SHALL eine deutsche Fehlermeldung anzeigen (bei Netzwerkfehler zur Verbindung, bei Timeout zur Zeitüberschreitung) und nichts speichern; bereits gespeicherte Daten und der Formularinhalt bleiben unverändert.
5. IF die Antwort der WineApi nicht dem erwarteten Format entspricht (kein JSON-Objekt, `suggestions` kein Array, Kandidat ohne `id`), THEN THE WineEditor SHALL innerhalb von 1 Sekunde nach Eingang der Antwort eine deutsche Fehlermeldung zu einer unerwarteten Antwort anzeigen und nichts speichern; bereits gespeicherte Daten und der Formularinhalt bleiben unverändert.
6. IF die WineApi mit einem Fehlerstatus (4xx oder 5xx) antwortet, der nicht in den Kriterien 1 bis 3 behandelt ist, THEN THE WineEditor SHALL innerhalb von 1 Sekunde nach Eingang der Antwort eine deutsche Fehlermeldung anzeigen, die den numerischen HTTP-Status enthält, und nichts speichern; bereits gespeicherte Daten und der Formularinhalt bleiben unverändert.
7. WHEN THE WineEditor eine Fehlermeldung dieses Requirements anzeigt, THE WineEditor SHALL die Meldung mit `role="alert"` ausgeben und den Fokus auf die Meldung setzen.
8. THE WineEditor SHALL den API-Schlüssel (weder vollständig noch teilweise) in keiner Fehlermeldung ausgeben.
9. WHEN die Antwort ein Kein-Treffer-Ergebnis ist, THE WineEditor SHALL den Hinweis „Kein Treffer" anzeigen, die rohe Antwort in der ResultPreview zeigen und nichts speichern; bereits gespeicherte Daten und der Formularinhalt bleiben unverändert.
10. WHEN eine neue Anfrage an die WineApi gestartet wird, THE WineEditor SHALL eine zuvor angezeigte Fehlermeldung dieses Requirements entfernen.

### Requirement 8: Speicherort und Ignorierung von api-results [editor, pipeline, Vertrag]

**User Story:** Als Betreiber möchte ich, dass die Ergebnisdateien im Import-Ordner liegen, aber nirgends als Wein oder Medium behandelt werden, damit Pipeline und Editor-Listen unverändert bleiben.

#### Acceptance Criteria

1. [editor] WHEN das WineEditor eine ResultFile schreibt, THE WineEditor SHALL die Datei ausschließlich unter `<import_dir>/api-results/wineapi/<id>.json` innerhalb der bestehenden Ordnerfreigabe ablegen, ohne eine zweite Ordnerfreigabe zu verlangen.
2. [editor] WHEN das WineEditorApp die Weinliste, das Bild-Listing oder das Medien-Listing scannt, THE WineEditorApp SHALL den ApiResultsDir auf oberster Ebene von `import_dir` mit allen Unterordnern und Dateien vollständig ignorieren, sodass keine darin liegende Datei in einer dieser drei Listen erscheint.
3. [pipeline] WHEN `collect_json_files` oder `collect_image_files` ausgeführt wird, THE ImportScript SHALL den ApiResultsDir auf oberster Ebene von `import_dir` mit allen Unterordnern und Dateien vollständig ignorieren, sodass `prepare`, `export`, `image-export` (inkl. Medien-Export) und `optimize-images` keine Datei darin lesen, ändern, anlegen, löschen oder verarbeiten.
4. [pipeline] WHEN `collect_json_files` oder `collect_image_files` einen Ordner namens `api-results` unterhalb einer tieferen Ebene als der obersten von `import_dir` antrifft, THE ImportScript SHALL diesen Ordner wie einen normalen Unterordner behandeln, analog zu `_archive`.
5. [pipeline] THE ImportScript SHALL die Behandlung von `_archive` gegenüber dem Stand vor dieser Änderung unverändert lassen.
6. [Vertrag] THE Vertrag import-format SHALL `api-results/` auf oberster Ebene von `import_dir` als vollständig ignorierten Ordner und den Pfad `api-results/wineapi/<id>.json` dokumentieren, mit Versionsanhebung und Changelog-Eintrag.
7. [Vertrag] THE Projekt SHALL das Verzeichnis `api-results/` nicht versionieren; WHERE `import_dir` im Repo liegt, THE `.gitignore` SHALL `api-results/` durch den bestehenden Eintrag für `import/` abdecken, sodass `git status` keine Datei unter `api-results/` als unversioniert oder geändert anzeigt.
8. FOR ALL Dateimengen in `import_dir` SHALL das Hinzufügen, Ändern oder Entfernen beliebiger Dateien unter `<import_dir>/api-results/` die Ergebnisse von `collect_json_files` und `collect_image_files` nicht verändern (Invariante, Property-Test mit mindestens 100 generierten Dateimengen).

### Requirement 9: Internes Feld wineapi_id [editor, pipeline, Vertrag]

**User Story:** Als Betreiber möchte ich die Verknüpfung im Wein-JSON speichern, ohne dass sie öffentlich sichtbar wird.

#### Acceptance Criteria

1. [Vertrag] THE Vertrag import-format SHALL `wineapi_id` als reserviertes internes, schema-fremdes Feld dokumentieren, mit Typ String, Format UUID (36 Zeichen, Schreibweise 8-4-4-4-12 in Hexadezimalziffern) und der Eigenschaft optional (Feld darf fehlen).
2. [editor] THE WineEditor SHALL `wineapi_id` in keinem Eingabefeld, keiner Formularkomponente und keiner Wein-Detailansicht anzeigen.
3. [editor] WHEN der Editor einen Wein lädt, speichert oder per Drei-Wege-Merge zusammenführt, THE WineEditorApp SHALL den Wert von `wineapi_id` Zeichen für Zeichen unverändert erhalten (Editor-Spec Req 17.27, Property 28 gilt).
4. [editor] IF der Editor einen Wein speichert, dessen `wineapi_id` nicht vorhanden ist, THEN THE WineEditorApp SHALL den Schlüssel `wineapi_id` nicht neu anlegen.
5. [pipeline] WHEN `prepare` ein Wein-JSON verarbeitet, THE ImportScript SHALL den Wert von `wineapi_id` Zeichen für Zeichen unverändert in der Import-Datei erhalten, auch wenn der Wert kein gültiges UUID-Format hat.
6. [pipeline] THE ImportScript SHALL `wineapi_id` in keiner Variante von `scaffold_mode` in die Datei `wines.json` schreiben (Requirement 10).
7. [Vertrag] THE Vertrag editor-output SHALL festhalten, dass das Setzen von `wineapi_id` über die Auto-Save-Regeln erfolgt und der Schlüssel entfernt wird, wenn der Wert leer ist (leerer String oder nur Leerzeichen).
8. [Vertrag] WHEN sich die Vertragsinhalte zu `wineapi_id` ändern, THE Vertrag import-format und THE Vertrag editor-output SHALL jeweils die Version anheben und einen Changelog-Eintrag mit Datum enthalten.

### Requirement 10: Export-Feldfilter [pipeline, Vertrag]

**User Story:** Als Betreiber möchte ich interne Felder aus der öffentlichen wines.json heraushalten, damit keine internen Daten veröffentlicht werden.

#### Acceptance Criteria

1. [pipeline] WHEN die Phase `export` ausgeführt wird, THE ImportScript SHALL jedes Feld aus der Standardliste `["wineapi_id"]` aus allen Einträgen von `wines.json` entfernen.
2. [pipeline] WHERE die Config den optionalen Schlüssel `export_exclude_fields` (Liste von Strings, 0 bis 100 Einträge, je 1 bis 100 Zeichen) enthält, THE ImportScript SHALL zusätzlich diese Felder aus allen Einträgen von `wines.json` entfernen. Die Feldnamen werden case-sensitiv verglichen. Ein Feldname, der in keinem Eintrag vorkommt, bleibt wirkungslos und führt weder zu Fehler noch zu Warnung.
3. [pipeline] THE Export_Feldfilter SHALL bei `scaffold_mode=true` und bei `scaffold_mode=false` wirken; bei `scaffold_mode=true` SHALL ein ausgeschlossenes Feld nicht als `null` ergänzt werden.
4. [pipeline] THE ImportScript SHALL alle nicht ausgeschlossenen Felder (auch schema-fremde) mit unverändertem Namen und Wert in `wines.json` erhalten.
5. [pipeline] THE Export_Feldfilter SHALL die Quell-JSON-Dateien im Import_Ordner nicht verändern (Inhalt und Änderungszeitpunkt bleiben gleich).
6. [pipeline] IF `export_exclude_fields` vorhanden, aber kein Array ist oder ein Element kein String ist, THEN THE ImportScript SHALL mit Exit-Code ungleich 0 abbrechen, auf stderr eine Fehlermeldung ausgeben, die den Schlüssel `export_exclude_fields` und die Art des Verstoßes nennt, und `wines.json` unverändert lassen (kein Teilschreiben).
7. [pipeline] WHERE `export_exclude_fields` fehlt, `null` oder ein leeres Array ist, THE ImportScript SHALL nur die Standardliste anwenden.
8. [pipeline] THE ImportScript SHALL die Sortierung der Einträge, die Reihenfolge der verbleibenden Felder und die übrigen Invarianten von `wines.json` unverändert lassen.
9. [Vertrag] THE Vertrag export-format SHALL den Feldfilter, die Standardliste, den Config-Schlüssel `export_exclude_fields` samt Typ und Fehlerverhalten dokumentieren, mit Versionsanhebung und Changelog-Eintrag.
10. FOR ALL Einträge und FOR ALL Mengen `export_exclude_fields` SHALL kein Eintrag in `wines.json` ein Feld der Standardliste oder von `export_exclude_fields` enthalten, und die Menge der übrigen Felder SHALL der Eingabe entsprechen (Invariante, Property-Test, gilt für beide `scaffold_mode`-Werte).
11. FOR ALL Eingaben SHALL das Anwenden des Export_Feldfilters auf die bereits gefilterte Ausgabe dieselbe Ausgabe ergeben (Idempotenz, Property-Test).

### Requirement 11: Verträge und Konsumenten [Vertrag]

**User Story:** Als Maintainer möchte ich die Vertragsänderungen sauber versioniert haben, damit alle Domänen konsistent bleiben.

#### Acceptance Criteria

1. THE Vertrag import-format SHALL von Version 1.1.0 auf Version 1.2.0 angehoben werden und einen Changelog-Eintrag mit Datum (Format JJJJ-MM-TT) erhalten, der `api-results/`, `wineapi_id` und den Pfad `api-results/wineapi/<id>.json` benennt.
2. THE Vertrag editor-output SHALL von Version 1.1.0 auf Version 1.2.0 angehoben werden und einen Changelog-Eintrag mit Datum (Format JJJJ-MM-TT) erhalten, der festhält, dass der Editor zusätzlich `api-results/wineapi/<id>.json` schreibt und `wineapi_id` setzt.
3. THE Vertrag editor-output SHALL als Invariante festhalten, dass der API-Schlüssel in keiner Datei innerhalb des Import_Ordners gespeichert wird.
4. THE Vertrag editor-output SHALL als Invariante festhalten, dass der Editor Dateien unter `api-results/wineapi/<id>.json` ausschließlich innerhalb des freigegebenen `import_dir` schreibt und diese Dateien weder archiviert noch löscht.
5. THE Vertrag export-format SHALL von Version 1.1.0 auf Version 1.2.0 angehoben werden und einen Changelog-Eintrag mit Datum (Format JJJJ-MM-TT) zum Export-Feldfilter erhalten, der die vom Filter ausgeschlossenen Felder (darunter `wineapi_id`) benennt.
6. THE contracts-index SHALL für import-format, editor-output und export-format jeweils die Version 1.2.0 ausweisen und keine Version 1.1.0 dieser drei Verträge mehr enthalten.
7. WHEN ein Vertrag gemäß den Kriterien 1 bis 5 geändert wird, THE Maintainer SHALL in den Tasks der Domänen editor und pipeline je mindestens einen Pflichtschritt zur Anpassung an die neue Vertragsversion anlegen.
8. THE Maintainer SHALL in den Tasks vermerken, dass die Konsumenten weinliste (export-format) und deploy-ftp (export-format) geprüft wurden und keine Auswirkung besteht, sowie dass shared unverändert bleibt.
9. THE Maintainer SHALL die Golden Fixtures (`fixtures/import/`, `fixtures/export/wines.json`) so ergänzen, dass `wineapi_id` in mindestens einem Import-Fixture vorkommt und in `fixtures/export/wines.json` in keinem Eintrag vorkommt.
10. WHEN die Contract-Tests der Seiten editor und pipeline ausgeführt werden, THE Contract-Tests SHALL jeweils fehlschlagen, wenn `wineapi_id` im Import-Fixture fehlt oder im Export-Fixture vorkommt.

### Requirement 12: Qualität, Barrierefreiheit und Tests [editor, pipeline]

**User Story:** Als Maintainer möchte ich ein barrierefreies, ohne Netzwerk testbares Feature, damit Änderungen sicher sind.

#### Acceptance Criteria

1. [editor] THE WineEditor SHALL jedem neuen Button einen nicht leeren zugänglichen Namen (sichtbarer Text oder `aria-label`) geben, der die Aktion benennt.
2. [editor] THE WineEditor SHALL am Schalter des Vorschaubereichs `aria-expanded="true"` setzen, solange der Bereich geöffnet ist, und `aria-expanded="false"`, solange er geschlossen ist.
3. [editor] WHILE eine WineApi-Anfrage läuft, THE WineEditor SHALL `aria-busy="true"` am betroffenen Bereich setzen und es nach Abschluss der Anfrage (Erfolg oder Fehler) auf `aria-busy="false"` setzen oder entfernen.
4. [editor] WHEN ein Suchlauf mit Ergebnis oder das Übernehmen erfolgreich endet, THE WineEditor SHALL den Fokus innerhalb von 500 ms auf die ResultPreview setzen.
5. [editor] IF ein Suchlauf oder das Übernehmen mit einem Fehler endet, THEN THE WineEditor SHALL den Fokus innerhalb von 500 ms auf die Fehlermeldung setzen.
6. [editor] THE WineEditorApp SHALL in allen Tests der WineApi-Anbindung einen gemockten `fetch` verwenden; THE Tests SHALL fehlschlagen, wenn ein nicht gemockter Netzwerkaufruf erfolgt.
7. [editor] THE Tests SHALL je einen eigenen Testfall für folgende Edge-Fälle enthalten: Mehrfachklick (mindestens 3 Klicks innerhalb von 100 ms ergeben genau 1 Anfrage), Wechsel des Weins während einer laufenden Anfrage (Ergebnis wird dem neuen Wein nicht zugeordnet), fehlender Schlüssel, Entwurf ohne JSON, Wein ohne Bild, Kein-Treffer-Ergebnis sowie je einen Fehlerfall für jeden Statuscode aus Requirement 7.
8. [editor] THE Tests SHALL prüfen, dass der API-Schlüssel in keiner Fehlermeldung, im Wein-JSON und in der ResultFile als Zeichenfolge vorkommt.
9. [editor] THE Tests SHALL einen Property-Test mit fast-check (mindestens 100 Durchläufe) enthalten, der prüft, dass `wineapi_id` im Auto-Save und im Drei-Wege-Merge unverändert erhalten bleibt.
10. [pipeline] THE Tests SHALL die Property-Tests aus Requirement 8.8, 10.10 und 10.11 mit hypothesis enthalten (mindestens 100 Beispiele je Test).
11. [pipeline] WHEN die Phasen `prepare`, `export`, `image-export` oder `optimize-images` ausgeführt werden, THE Tests SHALL prüfen, dass Inhalt, Dateiname und Änderungszeitpunkt aller Dateien unter `api-results/` je Phase unverändert bleiben und keine Datei dort neu angelegt oder gelöscht wird.
