# Editor: frisches Laden, Cache-Update, Save-Queue und feldweiser Drei-Wege-Merge (Pass 2)

Der Branch liest einen Wein beim Öffnen frisch von der Platte (Cache-Stand read-only mit `aria-busy`, latest-wins per Token). Nach jedem erfolgreichen Save ersetzt er den Cache-Eintrag mit dem `writeJson`-Zeitstempel und serialisiert Saves pro Wein. Beim Speichern wird neu gelesen und bei abweichendem Zeitstempel feldweise gemergt (`mergeThreeWay`). Nur echte Feldkonflikte öffnen einen Dialog ohne Vorauswahl. Die vier Befunde aus Pass 1 sind mit a3eb30c behoben. Testläufe wurden nicht neu ausgeführt; Ergebnisse laut Commit-Messages: 241 Tests grün, Build ok, Lint sauber, pytest 122.

Watch for: nur kleine, nicht blockierende Lücken (Fix für `takeFromDisk` ohne eigenen Test, Dialog zeigt Feldschlüssel statt Label, Einrückung im Template).

**Verdict**: APPROVED

## High-level view

Laden und Cache folgen den Entscheidungen (a)-(c). Der Lade-Effekt hängt am Pfad (`createdPath`), nicht am Eintrag. `applyEntryState` setzt dasselbe Objekt in `_entries` und `wineData.wines` und berührt weder Formular noch Debounce-Timer. Fehlende Datei und defektes JSON ersetzen das Formular durch `role="alert"` mit Verweis auf „Aktualisieren"; ohne Slot ist Speichern nicht möglich.

Die Warteschlange (d) hängt jeden Save an eine Promise-Kette pro Slot. Der Flush beim Wechsel, beim Zerstören und vor dem Archivieren (e) ist dokumentiert. Bei Fehlschlag wird nichts überschrieben, ein schließbarer Hinweis nennt die Datei, und Archivieren bricht ab.

Der Merge ist eine reine Funktion mit fast-check-Property. Der Dialog zeigt nur Konfliktfelder mit beiden Werten, Wahl je Feld ohne Vorauswahl, Fokus beim Erscheinen. Vertrag 1.1.0, Index, Req 17.25, Property 17 (abgehakt) und die eine Pipeline-Zeile sind konsistent. Scope eingehalten: außerhalb von editor, specs/editor, specs/contracts nur die eine Zeile in `.kiro/specs/pipeline/tasks.md`; shared, weinliste, package.json, angular.json unberührt. Commit-Reihenfolge (fix, fix, docs, feat, docs, fix) und Stil (englisch, kleingeschrieben) passen.

<details>
<summary>Issues (3)</summary>

1. **`takeFromDisk` ohne Test (confirmed)** — Das Auslassen von Feldern mit wartendem Debounce (`hasPending`) ist laut Bericht nur per Code-Review abgesichert. Optional einen Test mit Fake-Timern ergänzen.
2. **Dialog zeigt Feldschlüssel (confirmed)** — `<legend>{{ c.field }}</legend>` statt lesbarem Label; konsistent zum Formular, aber für Nutzer wenig freundlich. Optional Label-Mapping.
3. **Template-Einrückung (confirmed)** — Mehrere `[readonly]="loading()"`-Zeilen und die `loadErrorBox`-Zeile sind falsch eingerückt bzw. zu lang; `prettier` laufen lassen.

</details>

<details>
<summary>Details</summary>

## Lesen, Cache und Race-Fälle

`openEntry` erhöht den Token, sichert den vorigen Slot per `flush()`, deaktiviert ihn und zeigt den Cache-Stand read-only. `loadFresh` wartet auf `pendingFlush`, damit A->B->A die geschriebene Datei sieht, und prüft den Token nach jedem `await`. Der Save-Service wird erst mit dem frischen `lastModified` initialisiert. Eingaben während `loading()` werden in `onInput`, Chips, Medien- und Bild-Handlern verworfen; Felder sind `readonly`, Buttons `disabled`, das Formular trägt `aria-busy`. Ein sichtbarer Ladehinweis als Text fehlt, ist aber nicht gefordert.

## Gaps bei archive, ImagePicker, link-image

ImagePicker-Auswahl läuft über `pickImage` mit Loading-Guard und denselben Save-Pfad, damit konsistent. link-image und Archivieren holen per `refresh()` frische Stände. Ändert link-image die JSON, sieht der nächste Auto-Save einen abweichenden Zeitstempel und löst über den Merge auf (Feld kommt von der Platte), also kein falscher Konflikt. Der Report nennt ImagePicker als nicht separat untersucht; aus dem Diff ergibt sich kein Widerspruch. Ein Debounce-Write nach Archivieren ist nicht separat getestet (Flush vor Archiv).

## Testabdeckung

Abgedeckt: A->B->A mit simulierter Platte, externer Konflikt und Merge, readonly beim Laden, latest-wins (auch über `selectRelative`), fehlende Datei, defektes JSON, Cache (Identität, Filter/Liste, Formular nicht zurückgesetzt), zwei gleichzeitige Saves, Flush beim Wechsel inkl. Fehlschlag, Archiv-Abbruch, Dialogpfade (Meine/Platte, Fokus), Merge-Unit-Tests und Property 17 mit fast-check. Nicht getestet: `hasPending`-Ausnahme in `takeFromDisk`.

</details>

## File map

<details>
<summary>Dateien</summary>

Alle Änderungen unter `frontend/projects/editor/src/app/` (wine-editor, wine-merge, editor-save.service, editor-state.service, file-system-access.service), `.kiro/specs/editor/*`, `.kiro/specs/contracts/{editor-output,contracts-index}.md` und eine Zeile in `.kiro/specs/pipeline/tasks.md`. Vollständig: `git diff main...editor-load-merge`.

</details>
