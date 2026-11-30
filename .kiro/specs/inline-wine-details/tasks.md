# Implementation Plan: inline-wine-details

## Overview

Der modale `WineDetailDialog` der Weinliste wird durch ein inline aufklappendes `WineDetailPanel` ersetzt. Die Umsetzung folgt dem Umbauplan im Design (Sprache: TypeScript, Angular, vitest, fast-check). Betroffen ist ausschließlich `frontend/projects/weinliste/**`; shared, Verträge, Editor, Pipeline und Deploy bleiben unberührt.

Reihenfolge: zuerst additive Bausteine (reine Funktionen, `OpenWineService`, `WineDetailPanelComponent`) neben dem bestehenden Dialog, dann Umstellung der Verwender (Tile/Grid, ListItem/List, App), erst danach Entfernung von `DialogService` und `WineDetailDialog`, zuletzt Einfaltung der Spec in die Domänen-Spec weinliste. Nach jeder Hauptaufgabe bleibt `npx ng build weinliste` grün; bestehende Specs werden gemäß Design-Tabelle „Bestehende Tests, die angepasst werden" angepasst, nicht nur ergänzt.

Befehle (Arbeitsordner `frontend/`): Tests `npx ng test weinliste --watch=false`, Build `npx ng build weinliste`, Lint `npx eslint projects/weinliste`, Isolation `git diff --stat -- frontend/projects/shared` (muss leer sein).

Property-Tests: fast-check, `numRuns: 100` (mindestens), Kommentar-Tag `// Feature: inline-wine-details, Property N: <Titel>`.

## Tasks

- [x] 1. Reine Funktionen `panel-position.ts` und `wine-nav.ts`
  - [x] 1.1 `util/panel-position.ts` anlegen
    - Typen `GridCell` und `CellOffset`, Funktionen `panelAnchorIndex`, `buildGridCells`, `countColumns` gemäß Design (rein, ohne DOM und Angular, Eingaben unverändert)
    - Pfad: `frontend/projects/weinliste/src/app/util/panel-position.ts`
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.9, 3.12, 11.1_

  - [x] 1.2 Property-Test 1 für `panelAnchorIndex`
    - **Property 1: panelAnchorIndex liegt in der Reihe der gewählten Kachel**
    - Datei `util/panel-position.spec.ts`; Generatoren: count 1..500, columnCount 1..12, cellOffset {0,1}, index 0..count−1
    - Tag `// Feature: inline-wine-details, Property 1: panelAnchorIndex liegt in der Reihe der gewählten Kachel`
    - **Validates: Requirements 3.2, 3.3, 3.4, 3.5, 11.1, 11.2**

  - [x] 1.3 Property-Test 2 für `buildGridCells`
    - **Property 2: Das Einfügen des Panels erhält die Kachelreihenfolge**
    - Gleiche Datei `util/panel-position.spec.ts`; prüft Reihenfolge, genau ein Panel direkt nach `anchorIndex`, Eingabe unverändert, Determinismus
    - Tag `// Feature: inline-wine-details, Property 2: Das Einfügen des Panels erhält die Kachelreihenfolge`
    - **Validates: Requirements 3.2, 3.9, 3.11, 10.1, 11.1, 11.3**

  - [x] 1.4 `util/wine-nav.ts` anlegen
    - `nextWine` (Modulo-Umbruch, leer → null, unbekannter/leerer Ausgangswein → erster bzw. letzter) und `scrollDelta` gemäß Design
    - Pfad: `frontend/projects/weinliste/src/app/util/wine-nav.ts`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.12_

  - [ ]* 1.5 Property-Test 5 für `nextWine`
    - **Property 5: Pfeilnavigation mit Umbruch**
    - Datei `util/wine-nav.spec.ts`
    - Tag `// Feature: inline-wine-details, Property 5: Pfeilnavigation mit Umbruch`
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4**

  - [ ]* 1.6 Property-Test 6 für `scrollDelta`
    - **Property 6: Scrollen verdeckt nichts unter dem Header**
    - Gleiche Datei `util/wine-nav.spec.ts`
    - Tag `// Feature: inline-wine-details, Property 6: Scrollen verdeckt nichts unter dem Header`
    - **Validates: Requirements 6.5**

  - [ ]* 1.7 Property-Test 7 für `countColumns` und Randfälle
    - **Property 7: Spaltenzählung ist robust**
    - Gleiche Datei wie 1.2/1.3 (`util/panel-position.spec.ts`); zusätzlich Beispieltests für leere Liste und nicht bestimmbare Werte (ColumnCount 1)
    - Tag `// Feature: inline-wine-details, Property 7: Spaltenzählung ist robust`
    - **Validates: Requirements 3.6, 3.12**

- [x] 2. `OpenWineService` neben dem bestehenden `DialogService`
  - [x] 2.1 `services/open-wine.service.ts` anlegen
    - `wine`-Signal (Objektidentität), `isOpen`, `open`, `toggle`, `close`, `idOf` (WeakMap + Zähler), `panelId`, `titleId`, `focusTrigger` mit Fallback (`.back-tile, .back-item, [data-wine-id]`, sonst `main.app-main` mit `tabindex="-1"`)
    - Effect auf `wine()` und `FilterService.filteredWines()`: schließt per `untracked`, wenn der OpenWine fehlt; tut nichts bei geschlossenem Panel; Fokus-Fallback nach dem Schließen durch den Effect (Fokus nicht auf `body`)
    - `DialogService` bleibt vorerst unverändert bestehen
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.8, 4.6, 7.8, 8.1, 8.2, 8.3, 8.4, 10.6_

  - [x] 2.2 Property-Test 3 für den Service
    - **Property 3: Höchstens ein offenes Panel und höchstens eine ActiveMark**
    - Datei `services/open-wine.service.spec.ts` (neu), `FilterService` als Mock mit Signal `filteredWines`; Aktionsfolgen aus `toggle`/`open`/`close`, inkl. Weine gleichen Namens
    - Tag `// Feature: inline-wine-details, Property 3: Höchstens ein offenes Panel und höchstens eine ActiveMark`
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.5, 1.8, 4.3, 4.4, 5.1, 5.2, 5.6**

  - [x] 2.3 Property-Test 4 für die Filter-Schließregel
    - **Property 4: Filter-Schließregel**
    - Gleiche Datei `services/open-wine.service.spec.ts`; Signal `filteredWines` des Mocks setzen, Effects per `TestBed.flushEffects()` auslösen
    - Tag `// Feature: inline-wine-details, Property 4: Filter-Schließregel`
    - **Validates: Requirements 4.6, 8.1, 8.2, 8.4**

  - [ ]* 2.4 Unit-Tests für IDs und Fokus-Helfer
    - Gleiche Datei `services/open-wine.service.spec.ts`: `idOf` stabil je Objekt und verschieden bei Doppelnamen, `panelId`/`titleId`-Format, `focusTrigger` mit vorhandenem und fehlendem Element (Fallback, Fokus nicht auf `body`)
    - _Requirements: 1.8, 7.3, 7.7, 7.8_

- [x] 3. `WineDetailPanelComponent` neben dem bestehenden Dialog
  - [x] 3.1 Komponente `components/wine-detail-panel/` anlegen
    - Aus dem Dialog ableiten: Inputs `wine`, `panelId`, `titleId`, Output `close`, Signal `imageFailed`; Template `section.panel` mit `role="region"`, `[id]`, `aria-labelledby`; Reihenfolge Kopf (`h2` mit `titleId`, Weingut, Jahr, RatingCircle, ✕-Button als Flex-Element mit `aria-label="Schließen"`), `.col-text`, `.col-media`, `.group-extra`
    - Bild mit `(error)` → `imageFailed`; `DestroyRef.onDestroy` pausiert alle `audio, video` im Host; Klasse `opening` bis `animationend`
    - SCSS: Panel-Hülle, Animation 200 ms, `prefers-reduced-motion`, zweispaltig ab 720 px, Bild `max-height: 100dvh`, `:host { display: block }`, `app-wine-detail-panel { grid-column: 1 / -1 }` wird im Grid gesetzt (Aufgabe 5.4)
    - Kein Backdrop, kein Scroll-Lock, kein `max-width`; Dialog bleibt bestehen
    - _Requirements: 1.4, 1.7, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 7.4, 7.6, 9.1, 9.2, 9.3, 9.5, 10.3, 10.4_

  - [x] 3.2 Spec `wine-detail-panel.spec.ts` aus der Dialog-Spec ableiten
    - Bestehende Tests „close-Output", `extraEntries` und die bisherige „Property 16"-Prüfung übernehmen, Eingaben als Inputs `wine`, `panelId`, `titleId`; Tests zu „rendert nichts bei null", Backdrop-Klick und Body-Scroll-Lock entfallen
    - Testfälle für `role="region"`, `aria-labelledby` verweist auf vorhandenes Element, ✕-Button fokussierbar ohne negatives `tabindex`
    - Dialog-Spec bleibt bis Aufgabe 11 unverändert bestehen
    - _Requirements: 1.4, 2.10, 7.4, 7.6, 11.5_

  - [ ]* 3.3 Property-Test 9 für den Panel-Inhalt
    - **Property 9: Panel-Inhalt zeigt genau die gesetzten Felder**
    - Gleiche Datei `wine-detail-panel.spec.ts`; erweitert die übernommene Prüfung um leere Felder (null, `''`, Leerzeichen, `[]`), leere Gruppen ohne Überschrift und Reihenfolge der Zusatzfelder
    - Tag `// Feature: inline-wine-details, Property 9: Panel-Inhalt zeigt genau die gesetzten Felder`
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4**

  - [ ]* 3.4 Unit-Tests für Bildfehler, Medien und Animationsklasse
    - Gleiche Datei `wine-detail-panel.spec.ts`: `error` am Bild blendet den Bildbereich aus, übrige Inhalte bleiben; `HTMLMediaElement.prototype.pause` per `vi.spyOn`/Stub, Zerstören der Komponente ruft `pause` auf; Klasse `opening` wird bei `animationend` entfernt
    - _Requirements: 2.6, 2.7, 2.8, 9.1, 10.3, 10.4_

- [x] 4. Checkpoint - Bausteine prüfen
  - Ensure all tests pass, ask the user if questions arise.
  - Im Ordner `frontend/`: `npx ng test weinliste --watch=false`, `npx ng build weinliste`, `npx eslint projects/weinliste` sind grün; `git diff --stat -- frontend/projects/shared` ist leer.

- [x] 5. WineTile und WineGrid auf Panel und `OpenWineService` umstellen
  - [x] 5.1 `WineTileComponent` umbauen
    - Neue Inputs `active`, `wineId`, `panelId`; Outputs `toggleDetail` und `playDetail` ersetzen `openDetail`
    - `overlayVisible = computed(() => !active() && (showInfos() || localOverlay()))`; `onTileClick()` bei `active()` → `toggleDetail`, sonst bisherige Erst-Tipp-Logik
    - `onTileKey` für `(keydown.enter)` und `(keydown.space)`: Guard `target !== currentTarget`, `repeat` ignorieren, `preventDefault`, direkt `toggleDetail` (ohne Erst-Tipp-Schritt); `onPlay(e)` mit `stopPropagation` emittiert `playDetail`
    - Attribute am `div.tile`: `aria-expanded`, `aria-controls` nur bei `active()`, `data-wine-id`, Klasse `tile--active`
    - SCSS: ActiveMark als `::after` mit Inset-Schatten `var(--color-active)` 3 px, `.tile:focus-visible` mit Outline und negativem Offset (additiv, bestehende Fokusstile unverändert)
    - _Requirements: 1.2, 1.3, 1.9, 1.10, 1.11, 1.12, 1.13, 1.15, 1.16, 1.17, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 7.1, 7.2, 7.3, 7.10, 10.2_

  - [x] 5.2 `wine-tile.spec.ts` anpassen und Tastatur-Toggle absichern
    - Output `openDetail` → `toggleDetail`/`playDetail`; Tests „Klick bei sichtbarem Overlay" und „Play" anpassen; bestehende Properties 12 und 13 bleiben; Tests für `active` (Klasse `tile--active`, Overlay ausgeblendet)
    - Test „Enter schaltet genau einmal um": `keydown` Enter auf `.tile` emittiert `toggleDetail` genau einmal (Zähler); zweites Enter bei bleibendem Fokus und `active = true` emittiert erneut genau einmal
    - Leertaste (`key: ' '`) emittiert genau einmal und `defaultPrevented === true`; Enter/Leertaste auf `.play-btn` emittieren kein `toggleDetail`; `click` auf `.play-btn` emittiert nur `playDetail`; `repeat: true` emittiert nichts
    - ARIA: `aria-expanded` true/false, `aria-controls` nur bei `active`
    - _Requirements: 1.12, 1.13, 1.15, 1.16, 1.17, 5.4, 7.1, 7.2, 7.3, 11.4, 11.5_

  - [ ]* 5.3 Property-Test 8 für das Overlay der aktiven Kachel
    - **Property 8: Overlay der aktiven Kachel ist unterdrückt**
    - Datei `wine-tile.spec.ts`; Kombinationen aus `active`, `showInfos`, `localOverlay`
    - Tag `// Feature: inline-wine-details, Property 8: Overlay der aktiven Kachel ist unterdrückt`
    - **Validates: Requirements 5.4, 5.5, 10.2**

  - [x] 5.4 `WineGridComponent` umbauen
    - `OpenWineService` statt `DialogService`; `columnCount` (Default 1), `cellOffset`, `openIndex`, `anchorIndex`, `cells` per `buildGridCells`; Template mit `data-cell`, `@for ... track cellKey(cell)` (Kachel: Wein-Objekt, Panel: `panel:<id>`), `app-wine-detail-panel` mit `(close)="closePanel(wine)"`, Kachel-Bindings `active`, `wineId`, `panelId`, `(toggleDetail)`, `(playDetail)`
    - `closePanel(w)`: `open.close()`, danach `afterNextRender` → `open.focusTrigger(w)`
    - `ResizeObserver` per `effect` auf `viewChild('grid')` inkl. Cleanup; `measure()` über `countColumns` der `offsetTop` aller `[data-cell]`; zusätzliche Messung nach Render bei Änderung von Weinanzahl oder `cellOffset`; Signal nur bei geändertem Wert setzen
    - SCSS: `.wine-grid > app-wine-detail-panel { grid-column: 1 / -1; }`, kein `grid-auto-flow: dense`; `html { scrollbar-gutter: stable; }` in `frontend/projects/weinliste/src/styles.scss`
    - `app.ts` nutzt bis Aufgabe 9 weiter `DialogService`; Öffnen aus dem Grid funktioniert in diesem Zwischenstand noch nicht vollständig (Zwischenzustand, Build bleibt grün)
    - _Requirements: 1.1, 1.8, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12, 7.7, 10.1, 10.5_

  - [x] 5.5 `wine-grid.spec.ts` anpassen und erweitern
    - `DialogService`-Mock → `OpenWineService`; Test „openDetail ruft DialogService.open" → `toggle`
    - Panel steht direkt nach der Anker-Kachel (Vorgänger-Geschwister), genau ein Panel im DOM, Zurück-Button mit `cellOffset = 1`, Klick auf andere Kachel ersetzt das Panel, ✕ schließt und `document.activeElement` ist der Auslöser (`[data-wine-id]`)
    - ARIA im Grid: `aria-expanded`, `aria-controls` zeigt auf die `id` des Panels (nur bei offenem Panel), `aria-labelledby` verweist auf ein vorhandenes Element
    - _Requirements: 1.2, 1.3, 1.5, 3.2, 3.8, 3.10, 7.3, 7.4, 7.7, 7.11, 11.4, 11.5_

  - [ ]* 5.6 Zusätzliche Grid-Komponententests
    - `ResizeObserver` per `vi.stubGlobal` stubben, `offsetTop` der `[data-cell]`-Elemente per `Object.defineProperty` setzen, Callback auslösen → Panel in erwarteter Zeile, OpenWine unverändert
    - Instanzidentität: `app-wine-tile`-Elemente und Zahl der `<img>` bleiben beim Öffnen, Schließen und Anker-Wechsel identisch (`toBe`)
    - Doppelnamen: nur der gewählte Wein ist aktiv; Filteränderung ohne OpenWine lässt geschlossen, mit OpenWine bleibt offen bzw. schließt, wenn der Wein fehlt; Fokus-Fallback, wenn der Auslöser nicht mehr existiert
    - _Requirements: 1.8, 3.7, 7.8, 8.1, 8.2, 8.4, 10.1, 10.5, 11.4_

- [x] 6. Checkpoint - Kachelansicht prüfen
  - Ensure all tests pass, ask the user if questions arise.
  - Im Ordner `frontend/`: Tests, Build und Lint grün; `git diff --stat -- frontend/projects/shared` leer.

- [x] 7. WineListItem und WineList auf Panel umstellen
  - [x] 7.1 `WineListItemComponent` umbauen
    - Inputs `active`, `wineId`, `panelId`; Output `openDetail` → `toggleDetail`; Template am `button.list-item`: nur `(click)="toggleDetail.emit(wine())"`, `(keydown.enter)` und redundantes `tabindex="0" role="button"` entfallen
    - Attribute: `aria-expanded`, `aria-controls` nur bei `active()`, `data-wine-id`, Klasse `list-item--active`
    - SCSS: `.list-item--active` mit Inset-Schatten `var(--color-active)` 3 px, `.list-item:focus-visible` mit Outline und negativem Offset (additiv)
    - _Requirements: 1.12, 1.14, 1.15, 1.16, 4.3, 4.4, 7.1, 7.2, 7.3, 7.10_

  - [x] 7.2 `WineListComponent` umbauen
    - `OpenWineService`; Template `@for (wine of wines(); track wine)` mit `app-wine-list-item` und direkt folgendem `@if (open.isOpen(wine)) { <app-wine-detail-panel ...> }` als Geschwister; Zurück-Button bleibt erstes Element oberhalb der Items; `closePanel(w)` wie im Grid
    - _Requirements: 1.8, 4.1, 4.2, 4.5, 4.6, 7.7, 7.11, 10.1_

  - [x] 7.3 `wine-list-item.spec.ts` anpassen und Klick-Toggle absichern
    - Output-Umbenennung auf `toggleDetail`; Test „Klick schaltet genau einmal um" (`click` auf `button.list-item` emittiert genau einmal, Test „Enter schaltet genau einmal um" über den nativen Pfad)
    - Strukturprüfung: Element ist ein `<button>`, `debugElement.listeners` enthält keinen `keydown`-Handler (kein Doppelauslösen von Enter); `aria-expanded` immer gesetzt, `aria-controls` nur bei `active`, Klasse `list-item--active`
    - _Requirements: 1.14, 1.15, 1.16, 4.3, 7.1, 7.2, 7.3, 11.4_

  - [x] 7.4 `wine-list.spec.ts` anlegen
    - Panel ist `nextElementSibling` des Auslöser-Items, Reihenfolge und Anzahl der Items vor und nach Öffnen/Schließen unverändert, genau eine ActiveMark, Zurück-Button bei Filter bleibt erstes Element auch bei offenem Panel, Schließen bei Filteränderung entfernt Panel und ActiveMark, Tab-Reihenfolge im DOM (✕ ist `button` ohne negatives `tabindex`)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 7.6, 7.11, 11.4_

  - [ ]* 7.5 Zusätzliche Listen-Komponententests
    - Panel-Breite entspricht der Listenbreite (Struktur, kein `max-width`), Doppelnamen in der Liste, Fokus zurück auf `button.list-item` nach ✕
    - _Requirements: 1.8, 4.1, 7.7, 11.4_

- [x] 8. Checkpoint - Listenansicht prüfen
  - Ensure all tests pass, ask the user if questions arise.
  - Im Ordner `frontend/`: Tests, Build und Lint grün; `git diff --stat -- frontend/projects/shared` leer.

- [x] 9. App-Ebene: Tastaturkürzel, Fokus, Scrollen
  - [x] 9.1 `app.ts` und `app.html` auf `OpenWineService` umstellen
    - `app-wine-detail-dialog` samt Import aus `app.html`/`app.ts` entfernen; `DialogService` durch `OpenWineService` ersetzen
    - `→`/`←` über `nextWine(fs.filteredWines(), open.wine(), ±1)` → `open.open(...)`, `preventDefault`; leere Folge tut nichts
    - `Escape` nur bei offenem Panel: `open.close()` und `afterNextRender` → `open.focusTrigger(w)`, `preventDefault`
    - `i` und `l` nicht mehr bei offenem Panel blockieren; Guards bleiben (`defaultPrevented`, Ctrl/Meta/Alt, editierbares Ziel); zusätzlich `←`/`→` nicht abfangen, wenn das Ziel `audio` oder `video` ist
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 7.7_

  - [x] 9.2 Scrollen nach Tastaturwechsel in `app.ts`
    - Nach `open.open(...)` per Pfeiltaste: `afterNextRender` → `scrollDelta` mit gemessener Höhe von `app-nav .navbar` (Fallback 0), Zielhöhe des Panels über `scrollHeight` des Inneren; `window.scrollBy` mit `behavior: 'auto'` bei `prefers-reduced-motion`, sonst `'smooth'`
    - _Requirements: 6.5, 9.3_

  - [x] 9.3 `app.spec.ts` anpassen
    - `DialogService` → `OpenWineService`; Tests, die `i`/`l` bei offenem Dialog erwarteten, umkehren (jetzt aktiv, `l` behält den OpenWine)
    - Pfeiltasten mit Modulo-Wrap, geschlossen → erster/letzter Wein, leere Weinfolge ohne Fehler, Escape schließt und fokussiert den Auslöser, Guards (editierbares Ziel, Modifier, Audio/Video-Ziel)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.6, 6.7, 6.8, 6.9, 6.10, 6.12, 11.4, 11.5_

  - [ ]* 9.4 Zusätzliche App-Tests für Scrollen
    - `window.scrollBy` per `vi.spyOn` stubben; nach Pfeiltaste wird mit dem Ergebnis von `scrollDelta` aufgerufen, `behavior: 'auto'` bei gemocktem `matchMedia('(prefers-reduced-motion: reduce)')`
    - _Requirements: 6.5, 9.3_

- [x] 10. Checkpoint - App-Ebene prüfen
  - Ensure all tests pass, ask the user if questions arise.
  - Im Ordner `frontend/`: Tests, Build und Lint grün; `git diff --stat -- frontend/projects/shared` leer.

- [x] 11. Alten Dialog und `DialogService` entfernen
  - [x] 11.1 Verwender prüfen und entfernen
    - Per Grep über `frontend/projects/weinliste/src` sicherstellen, dass `DialogService`, `dialog.service`, `WineDetailDialog` und `wine-detail-dialog` nirgends mehr verwendet werden (außer in den zu löschenden Dateien)
    - Dann löschen: `services/dialog.service.ts` (und zugehörige Spec, falls vorhanden), `components/wine-detail-dialog/` inklusive `wine-detail-dialog.spec.ts`
    - Danach Build, Tests und Lint ausführen; Vorkommen im Test-Setup oder in Barrel-Dateien bereinigen
    - _Requirements: 1.7, 11.5_

- [x] 12. Checkpoint - Gesamtabnahme
  - Ensure all tests pass, ask the user if questions arise.
  - Im Ordner `frontend/`: `npx ng test weinliste --watch=false`, `npx ng build weinliste`, `npx eslint projects/weinliste` (ESLint-Grenze editor/weinliste grün) und `git diff --stat -- frontend/projects/shared` (leer) ausführen; kein Verweis auf `WineDetailDialog` mehr in Tests (Req 11.5, 11.6, 11.7).

- [x] 13. Spec in `.kiro/specs/weinliste/` einfalten und Ordner entfernen
  - [x] 13.1 requirements in `.kiro/specs/weinliste/requirements.md` einfalten
    - Laut Ersetzungstabelle der Requirements: Glossar `WineDetailDialog` → `WineDetailPanel`, `KeyboardShortcuts` ändern; 10.1 und 10.4 anpassen; 10.5 entfernen; 10.7 bis 10.13 ersetzen; 11.4 erweitern (Zurück-Button als Rasterzelle); 12.9 ersetzen; 13.5 erweitern; 14.1 bis 14.8 ersetzen (14.2/14.3 Inhalt übernommen, 14.4 um VideoPlayer ergänzt, 14.8 entfällt); neue Requirements 1 bis 11 dieser Spec mit Annahmen A1 bis A4 übernehmen, Nummern an die Domänen-Spec anpassen
    - _Requirements: 1.1 bis 11.7 (Ersetzungstabelle)_

  - [x] 13.2 design in `.kiro/specs/weinliste/design.md` einfalten
    - Abschnitte zu `OpenWineService`, `WineDetailPanel`, Grid-/Listen-Platzierung, Track-Strategie, CSS/Animation, Tastatur/Fokus, Barrierefreiheit und Fehlerbehandlung übernehmen; Dialog-Beschreibungen ersetzen; Correctness Properties 1 bis 9 mit angepasster Nummerierung zur Domänen-Spec; Testing Strategy und Tabelle der angepassten Tests aktualisieren
    - _Requirements: 1.1 bis 11.7 (Ersetzungstabelle)_

  - [x] 13.3 tasks in `.kiro/specs/weinliste/tasks.md` einfalten
    - Abgeschlossene Punkte dieses Features als erledigt vermerken (Verweis auf ersetzte Kriterien aus der Ersetzungstabelle); keine Vertragsänderung, keine Versionsanhebung eintragen
    - _Requirements: 1.1 bis 11.7 (Ersetzungstabelle)_

  - [x] 13.4 Ordner `.kiro/specs/inline-wine-details/` entfernen
    - Erst nach 13.1 bis 13.3 und erfolgreichem Checkpoint 12: Ordner samt `requirements.md`, `design.md`, `tasks.md`, `.config.kiro` löschen (z. B. `rm -r .kiro/specs/inline-wine-details`); sicherstellen, dass in `.kiro/specs/weinliste/` keine Verweise auf den gelöschten Ordner verbleiben (Grep)
    - _Requirements: 11.6 (Abgrenzung der Requirements)_

## Notes

- Tasks mit `*` sind optional und können für ein schnelleres MVP übersprungen werden. Nicht optional sind die Property-Tests 1 bis 4 (Aufgaben 1.2, 1.3, 2.2, 2.3) und die Tests „Enter schaltet genau einmal um" (Aufgaben 5.2 und 7.3).
- Jede Task verweist auf granulare Requirements; Property-Tests nennen die Property-Nummer aus dem Design.
- Zwischenzustand zwischen Aufgabe 5 und 9: `app.ts` nutzt noch `DialogService`; Build und Tests bleiben grün, das Öffnen aus der Kachelansicht ist bis Aufgabe 9 jedoch nicht vollständig verdrahtet. `DialogService` und Dialog werden erst in Aufgabe 11 entfernt, nachdem alle Verwender umgestellt sind.
- Nur manuell im Browser prüfbar (jsdom kann das nicht belegen), daher bewusst keine Coding-Tasks:
  - Sichtbarkeit des Fokusrings auf den Covern und dass der Innenrahmen der ActiveMark ihn nicht verdeckt (Req 7.10); der optionale Kontrast-Rand im Design wird nur bei Bedarf ergänzt.
  - Öffnungsanimation (150 bis 250 ms), Wegfall bei Reduced Motion, auch bei Umschalten zur Laufzeit (Req 9).
  - Scrollverhalten mit der sticky NavBar bei Pfeiltasten-Navigation, auch wenn Kachel plus Panel höher als der Viewport sind (Req 6.5).
  - Echtes Enter und Leertaste auf dem nativen Listen-Button (genau ein Umschalten, kein Öffnen-und-sofort-Schließen) und echtes Enter/Leertaste auf der Kachel inkl. unterdrücktem Seiten-Scroll (Req 1.12 bis 1.16); jsdom erzeugt bei Tastendruck kein `click`.
  - Tab-Reihenfolge mit echter Tastatur und Verhalten bei Resize/Rotation in der Kachelansicht (Req 3.7, 7.11).
- Keine Git-Commits und keine Deploys als Tasks; shared, Verträge, Editor, Pipeline und Deploy bleiben unberührt.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.4", "2.1", "3.1"] },
    { "id": 1, "tasks": ["1.2", "1.5", "2.2", "3.2"] },
    { "id": 2, "tasks": ["1.3", "1.6", "2.3", "3.3"] },
    { "id": 3, "tasks": ["1.7", "2.4", "3.4"] },
    { "id": 4, "tasks": ["5.1", "7.1"] },
    { "id": 5, "tasks": ["5.2", "5.4", "7.2", "7.3"] },
    { "id": 6, "tasks": ["5.3", "5.5", "7.4"] },
    { "id": 7, "tasks": ["5.6", "7.5"] },
    { "id": 8, "tasks": ["9.1"] },
    { "id": 9, "tasks": ["9.2"] },
    { "id": 10, "tasks": ["9.3"] },
    { "id": 11, "tasks": ["9.4"] },
    { "id": 12, "tasks": ["11.1"] },
    { "id": 13, "tasks": ["13.1", "13.2", "13.3"] },
    { "id": 14, "tasks": ["13.4"] }
  ]
}
```
