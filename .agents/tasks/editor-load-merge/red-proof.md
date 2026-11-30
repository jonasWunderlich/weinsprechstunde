# Red-Proof: editor-load-merge (Commit 1, Tests gegen ungefixten Code)

Branch `editor-load-merge`, Basis a2cd9a3 (Editor-Code unverändert). Neue Datei:
`frontend/projects/editor/src/app/components/wine-editor/wine-editor.load-merge.spec.ts`
Lauf: `cd frontend && npx ng test editor --watch=false --include='**/wine-editor.load-merge.spec.ts'`
Ergebnis: 13 Tests, 9 rot, 4 grün (die 4 grünen sind Gegenproben bzw. durch den Ist-Zustand trivial erfüllt).

## Rot (Symptome)

Regression A -> B -> A mit simulierter Platte (hochzählender mtime, Konfliktprüfung in writeJson):
- `zeigt beim Wiederöffnen den gespeicherten Stand (nicht den alten Scan-Stand)` -> Symptom 2:
  `AssertionError: expected '5' to be '9.5'` (Formular zeigt alten Preis aus dem Scan-Cache)
- `meldet nach dem Wiederöffnen keinen Konflikt beim nächsten Auto-Save` -> Symptom 1:
  `expected <div ...> to be null` (conflict-banner sichtbar, Status `conflict`)
- `zeigt beim Öffnen eine extern geänderte Datei im frischen Stand`: `expected '5' to be '7'`

Laden:
- `zeigt zunächst den Cache read-only (aria-busy) und gibt nach dem Lesen frei`: `expected null to be 'true'` (kein aria-busy)
- `ersetzt das Formular durch eine Warnung, wenn die Datei nicht mehr existiert`: `expected <form> to be null`
- `ersetzt das Formular durch eine Warnung bei defektem JSON`: `expected <form> to be null`

Cache:
- `ersetzt den Eintrag mit demselben Objekt in Cache und Wine-Daten, lastModified vom Schreibvorgang`: `expected 'Alpha' to be 'Alpha Neu'`
- `Filter und Liste arbeiten mit dem gespeicherten Stand`: `expected [] to deeply equal ['a.json']`
- `aktualisiert den Cache auch nach „Überschreiben"`: `expected 1001 to be 1004` (lastModified im Cache veraltet)

## Grün vor dem Fix (Gegenproben / Schutz vor Überkorrektur)
- `erkennt eine echte externe Änderung nach dem Öffnen weiterhin als Konflikt`
- `latest-wins: späte Antwort einer früheren Auswahl wird verworfen` (ohne Laden trivial)
- `latest-wins: schnelles Weiterklicken über selectRelative` (ohne Laden trivial)
- `setzt das Formular nicht zurück: Eingabe in einem anderen Feld bleibt erhalten` (ohne Cache-Update trivial; schützt nach dem Fix vor Fallstrick 1)
