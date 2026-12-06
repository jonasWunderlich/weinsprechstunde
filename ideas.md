# Further Ideas

These are some ideas i want to add step by step to the requirements/design/tasks and put them to development

## Common

- Individuelle Ports für verschiedene Angular anwendungen wenn diese lokal laufen
- Clean Code
- Im Secret Ordner sollen noch weitere individuelle Einstellungen die nicht für das repo gedacht sind gesetzt werden: cloud directory mit zugangsdaten„


## Export

- Audio- & Video-Dateien sollen beim Export mit berücksichtigt werden und sollen in den ordner 'export/audio/' & 'export/video/' landen.

## Wine App

### Offen
- Nav Buttons um wie mit den Cursor Tasten durch Weine durchzuschalten (ist umgesetzt / muss aber noch in die anforderungen und tests müssen ergänzt werden)
- Sortlabels kürzer formulieren
- Alle Dropdowns (Sort, Select, Multiselect) sollen zugehen wenn außerhalb des Dropdowns geklickt wird oder wenn ESC Taste geklickt wird.
- Platzhalterbild in der Detailseite wenn kein Weinbild vorhanden ist.
- auf dem Iphone sieht man wie der content beim scrollen über der Navigation wieder sichtbar wird. Das ist der bereich der beim iphone blurry ist.
- wenn ich auf eine kachel klicke öffnet sich kein popup dialog sondern in der nach der aktuellen zeile fährt ein Bereich aus der die Details anzeigt. Die Details werden also dynamisch in das gesamtlayout eingefügt je nachdem welche detailskachel geöffnet wird.

### Erledigt aber noch nicht Teil der Anforderungen und Tests

- In Navigation Menü wieder oben rechts hinzufügen und unter ein Hamburger Icon verstecken. Erste Menülinks sind About, Impressum, Datenschutz diese sollen erstmal leer angelegt werden.

## Editor

- ~~Api anbinden: wineapi.io und/oder vinofyi.com. Möglichst vollständingen Datensatz in eine lokale Datenbank/Textdatei ablegen. Die ReferenzId ist das name field in der json file des weins. Im Editor das gefundene Ergebnis im Formular anzeigen. Mit einem Button kann getoggelt werden ob der Datensatz korrekt ist. Zustand ist nichtgesucht/nichtgefunden/gefunden/bestätigt/alsfalschmarkiert. Die Api-Suche erfolgt für alle weine mit dem wert nichtgesucht & alsfalschmarkiert.~~ Erledigt 06.12.2026 als Spec wineapi-search (Formular-Assistent + Etiketten-Wizard im Editor), Status-Modell entfallen.
- Feld Hide um einen Wein zu verstecken. Damit wird er nicht mit exportiert
- Tags für verschiedenste Charaktereigenschaften ergänzen oder weitere Attribute ergänzen die sich aus den API responses auslesen lassen.
- Formular etwas kompakter bauen. Zweispalten Layout
- ZURÜCKGESTELLT, abhängig von einem alternativen Datenzugriff: Editor auf dem Handy bedienbar machen. Voraussetzung ist, dass der Editor ohne File System Access API (`showDirectoryPicker`, auf iOS/Safari nicht verfügbar, auf Android unklar) an die Import-Daten kommt. Erst dann umsetzen. Layout-Idee: unter ca. 768 px Liste und Editor in voller Breite; Auswahl eines Weins klappt die Liste ein, übrig bleiben ein Button zum Ausklappen sowie Buttons für vorherigen/nächsten Wein (folgt der gefilterten und sortierten Liste); Liste zu Beginn offen. Reine UI im Projekt editor, kein Vertrag betroffen. Der Datenzugriff (OPFS mit Sync, Lesemodus o. ä.) betrifft den Vertrag editor-output und ist eine eigene Entscheidung.


## Pipeline

1. App und Editor müssen im Richtigen Ordner landen: App direkt im Hauptverzeichnis (was auch so konfiguriert ist)
2. Parameter für spezielle Builds: Nur Daten aktualisieren, Nur Apps Bauen und deployen
3. FIX: Überprüfen ob Dateien im Import Ordner bereinigt werden: Dateien sollen umbenannt werden. Am besten sollten gepflege Einträge auch in eine aufgeräumte Ordnerstruktur verschoben werden. Weine mit tasting_date und name sollten in unterordner verschoben werden /Jahr/Quartal/ Jahr und Quartal soll aus dem Tastingdate gelesen werden
4. Fehlermeldung wenn ein Deploymentschritt fehlgeschlagen ist.