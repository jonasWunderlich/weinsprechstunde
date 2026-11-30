# Design: inline-wine-details

Ersetzt den modalen `WineDetailDialog` der Weinliste durch ein inline aufklappendes `WineDetailPanel`. Betroffen ist nur `frontend/projects/weinliste`. shared (Vertrag shared-api), export-format, editor, pipeline und deploy-ftp bleiben unverändert; es gibt keine Vertragsänderung.

Grundlage: [requirements.md](requirements.md) (Requirements 1 bis 11, Annahmen A1 bis A4 verbindlich). Begriffe (OpenWine, ColumnCount, GridCellOffset, PanelAnchorIndex, ActiveMark, ReducedMotion) wie dort.

## Overview

- Der OpenWine liegt in einem Signal (Objektidentität) in einem App-internen Service. Das Panel ist reine Darstellung.
- WineGrid rendert eine Folge von Zellen (Kachel oder Panel). Die Panel-Zelle steht nach der letzten Kachel der Rasterreihe des OpenWine, berechnet durch die reine Funktion `panelAnchorIndex`.
- WineList rendert das Panel als Geschwister direkt nach dem `app-wine-list-item` des OpenWine.
- Kacheln werden über das Wein-Objekt getrackt. Öffnen, Schließen und Verschieben des Panels erzeugen keine Kachel neu, Bilder laden nicht erneut.
- Tastatur, Fokus, Scrollen und Filter-Schließregel liegen in `app.ts` bzw. im Service.

### Geprüft und ungeprüft

| Aussage | Status |
|---|---|
| Angular `^22.0.0`, vitest `^4`, jsdom `^28`, fast-check `^3.23` (`frontend/package.json`) | geprüft |
| `@angular/animations` ist nicht in `package.json` | geprüft; Animation daher reines CSS |
| Nur `.navbar` (`nav.scss`) ist `position: sticky; top: 0; z-index: 100`; `controls-row.scss` hat nichts Stickes; `.menu-dialog` ist `position: fixed` | geprüft |
| Höhe der Navbar in Pixeln | ungeprüft (Styling lässt ca. 64 px erwarten, daher zur Laufzeit messen) |
| `scroll-top-button` Positionierung | nicht gelesen |
| CSS-Animation von `grid-template-rows: 0fr → 1fr` in Zielbrowsern | ungeprüft (nur Annahme moderner Browser); Fallback siehe CSS |
| Installierte Angular-22-Version bietet `animate.enter/leave` | ungeprüft; wird nicht benötigt |
| `DialogService` wird nur von `app.ts`, `wine-grid.ts`, `wine-list.ts` und deren Specs verwendet | geprüft (Grep über `src/app`) |
| `wine-tile.html`: `div.tile` mit `(click)="onTileClick()"`, `(keydown.enter)="onTileClick()"`, `tabindex="0"`, `role="button"`; darin `button.play-btn` mit `(click)="onPlay($event)"` (kein Keydown-Handler; Enter-Keydown auf dem Play-Button bubbelt daher heute in den Kachel-Handler) | geprüft (neu) |
| `wine-list-item.html`: `button.list-item` mit `(keydown.enter)="open()"` und `(click)="open()"` sowie redundantem `tabindex="0" role="button"` | geprüft (neu) |
| Fokusstile: `wine-tile.scss` und `wine-list-item.scss` definieren weder `:focus` noch `outline` (es gilt der Browser-Default); `.tile` hat `overflow: hidden`, `wine-list-item.scss` Zeile 31 ebenfalls `overflow: hidden` (Selektor nicht im Detail gelesen); `wine-list.scss`/`wine-grid.scss` setzen `&:focus { color: var(--color-focus) }` (Zurück-Button); `styles.scss` setzt `--color-focus: rgb(0, 83, 135)` und `:focus`-Stile für Buttons/Felder | geprüft (neu) |
| Ein `outline` am `.tile` selbst wird durch dessen `overflow: hidden` nicht abgeschnitten (Outline liegt außerhalb der Border-Box und wird nicht vom eigenen Overflow geclippt); ein Clipping durch Vorfahren (`overflow` am Grid-Container) | ungeprüft; deshalb Fokusring inset (siehe CSS) |
| Browser-Verhalten: nativer `button` löst bei Enter (keydown) und Leertaste (keyup) ein `click` aus; `div role="button"` nicht | Standardverhalten (HTML-Spezifikation), nicht im Projekt getestet; jsdom simuliert es nicht |

## Pfade

```
frontend/projects/weinliste/src/app/
  services/open-wine.service.ts            (ersetzt dialog.service.ts)
  util/panel-position.ts                   panelAnchorIndex, buildGridCells, countColumns
  util/wine-nav.ts                         nextWine, scrollDelta
  components/wine-detail-panel/            (ersetzt wine-detail-dialog/)
  components/wine-grid/                    Zell-Folge, ResizeObserver
  components/wine-list/ (+ wine-list-item) Panel als Geschwister
  components/wine-tile/                    active-Input, ARIA, ActiveMark
frontend/projects/weinliste/src/styles.scss  scrollbar-gutter (siehe CSS)
```

`util/*` enthält nur reine Funktionen ohne DOM und ohne Angular-Abhängigkeit.

## Architecture

```mermaid
flowchart TD
  subgraph App["App (app.ts)"]
    KB[Tastaturkürzel i l ← → Escape]
  end
  OWS[OpenWineService<br/>wine: Signal Wine|null]
  FS[FilterService shared<br/>filteredWines, viewMode, infoToggleActive]
  Grid[WineGridComponent<br/>columnCount, cells]
  List[WineListComponent]
  Tile[WineTileComponent<br/>active, aria]
  Item[WineListItemComponent<br/>active, aria]
  Panel[WineDetailPanelComponent<br/>wine, panelId, close]
  Fn[panelAnchorIndex<br/>buildGridCells]

  KB -->|toggle / open / close| OWS
  KB -->|nextWine| FS
  FS -->|filteredWines| OWS
  OWS -.->|Effect: schließt, wenn OpenWine fehlt| OWS
  OWS --> Grid
  OWS --> List
  FS --> Grid
  FS --> List
  Grid --> Fn
  Grid --> Tile
  Grid --> Panel
  List --> Item
  List --> Panel
  Tile -->|toggleDetail / playDetail| Grid
  Item -->|toggleDetail| List
  Panel -->|close| Grid
```

Datenfluss beim Klick auf eine Kachel: `WineTile` emittiert `toggleDetail(wine)` → `WineGrid` ruft `OpenWineService.toggle(wine)` → Signal ändert sich → `cells` (computed) liefert die Folge neu → nur das Panel wird eingefügt oder entfernt, Kacheln bleiben.

```mermaid
sequenceDiagram
  participant U as Besucher
  participant T as WineTile
  participant G as WineGrid
  participant S as OpenWineService
  participant P as WineDetailPanel
  U->>T: Klick
  T->>G: toggleDetail(wine)
  G->>S: toggle(wine)
  S-->>G: wine() = wine
  G->>G: cells = buildGridCells(wines, anchor)
  G->>P: Panel-Zelle nach Anker-Kachel
  U->>P: ✕
  P->>G: close
  G->>S: close()
  G->>T: Fokus auf data-wine-id
```

## Components and Interfaces

### OpenWineService (ersetzt `DialogService`)

`providedIn: 'root'`, einzige Quelle des OpenWine (Req 10.6). Hält keinen Filterzustand. Die Weinfolge kommt weiter ausschließlich aus dem FilterService (Req 6.11).

```typescript
@Injectable({ providedIn: 'root' })
export class OpenWineService {
  readonly wine = signal<Wine | null>(null);

  isOpen(w: Wine): boolean;        // wine() === w (Objektidentität, Req 1.8)
  open(w: Wine): void;             // setzt OpenWine (Ersetzen, Play-Button, Pfeiltasten)
  toggle(w: Wine): void;           // gleicher Wein → close(), sonst open(w)
  close(): void;

  idOf(w: Wine): number;           // WeakMap<Wine, number> + Zähler, stabil je Objekt
  panelId(w: Wine): string;        // `wine-panel-${idOf(w)}`
  titleId(w: Wine): string;        // `${panelId(w)}-title`
  focusTrigger(w: Wine | null): void;
}
```

- `idOf` ersetzt den Namen als Schlüssel; Weine mit gleichem Namen erhalten verschiedene IDs (Req 1.8, 7.3).
- Filter-Schließregel (Req 4.6, 8): im Konstruktor ein `effect`, der `wine()` und `fs.filteredWines()` liest und bei `!list.includes(wine)` per `untracked` schließt. Ein Effect läuft je Änderungsbündel einmal (Req 8.3), vor dem Rendern, daher gibt es keinen Frame mit verwaistem Panel. Ist der OpenWine noch enthalten, tut der Effect nichts; die Position folgt aus `computed` (Req 8.2). Bei geschlossenem Panel tut er nichts (Req 8.4).
- Fokus-Fallback (Req 7.8): Liegt beim Schließen durch den Effect der Fokus im Panel oder auf dem Auslöser des OpenWine, merkt sich der Effect das; nach dem nächsten Render ruft er `focusTrigger(null)`, falls `document.activeElement` danach `body` ist.
- `focusTrigger(w)`: sucht `[data-wine-id="${idOf(w)}"]` (Kachel `.tile` bzw. `button.list-item`) und fokussiert es. Fehlt das Element oder ist `w` null, wird das erste vorhandene Element aus `.back-tile, .back-item, [data-wine-id]` fokussiert, sonst `main.app-main` (mit `tabindex="-1"`). Fokus wird über das DOM-Attribut gesucht, nicht über eine gespeicherte Elementreferenz, weil Grid/Liste beim Ansichtswechsel neu entstehen.

### WineDetailPanelComponent

```typescript
@Component({ selector: 'app-wine-detail-panel', changeDetection: OnPush, ... })
export class WineDetailPanelComponent {
  readonly wine = input.required<Wine>();
  readonly panelId = input.required<string>();
  readonly titleId = input.required<string>();
  readonly close = output<void>();
  readonly imageFailed = signal(false);    // Req 2.8
  // übernommen aus dem Dialog: extraEntries, hasOrigin, hasProfile, hasTasting, qualityList, hasMedia
}
```

- Host-Template: `<section class="panel" role="region" [id]="panelId()" [attr.aria-labelledby]="titleId()">`. Kein `aria-modal`, kein Backdrop, kein Scroll-Lock, kein `max-width`.
- Inhalt: Das Dialog-Template wird übernommen. Reihenfolge im DOM: Kopf (Name als `<h2 [id]="titleId()">`, Weingut, Jahr, RatingCircle, ✕-Button), `.col-text` (Herkunft, Weinprofil, Verkostung, Kaufinfo), `.col-media` (Medien), `.group-extra` (Zusatzfelder, Überschrift unverändert). Zusatzfelder stehen damit im DOM nach der letzten Gruppe (Req 2.4); die Zweispaltigkeit wird per CSS erzeugt.
- ✕-Button im Kopf als Flex-Element (nicht absolut), `type="button"`, `aria-label="Schließen"`, nativ per Enter und Leertaste bedienbar (Req 2.10, 7.7).
- Bild: `(error)` setzt `imageFailed`; `@if (src && !imageFailed())` blendet den Bereich aus. `hasMedia` berücksichtigt `imageFailed` (Req 2.8).
- Medien stoppen (Req 10.3, 10.4): `DestroyRef.onDestroy` ruft `pause()` auf allen `audio, video` im Host. Das ist nötig, weil entfernte Medienelemente im Browser weiterspielen können; der Aufruf ist synchron und damit deutlich unter 500 ms. Ein Wechsel auf einen anderen Wein erzeugt eine neue Panel-Instanz (siehe Track-Strategie), die alte wird zerstört.
- Es gibt keine Abhängigkeit zu Services; Position und Zustand bestimmen Grid und Liste.

### WineGridComponent

```typescript
export class WineGridComponent {
  readonly fs = inject(FilterService);
  readonly open = inject(OpenWineService);
  readonly wines = this.fs.filteredWines;
  readonly showBackButton = this.fs.hasActiveFilter;
  readonly cellOffset = computed<0 | 1>(() => (this.showBackButton() ? 1 : 0));
  readonly columnCount = signal(1);                         // Req 3.12: Fallback 1
  readonly openIndex = computed(() => { const w = this.open.wine(); return w ? this.wines().indexOf(w) : -1; });
  readonly anchorIndex = computed(() =>
    this.openIndex() < 0 ? -1
      : panelAnchorIndex(this.openIndex(), this.columnCount(), this.cellOffset(), this.wines().length));
  readonly cells = computed(() => buildGridCells(this.wines(), this.anchorIndex(), this.open.wine()));
  private readonly gridEl = viewChild<ElementRef<HTMLElement>>('grid');
}
```

Template-Skizze:

```html
@if (isEmpty()) { <div class="empty-state">Keine Weine gefunden</div> }
@else {
<div #grid class="wine-grid">
  @if (showBackButton()) {
  <button data-cell class="back-tile" ...>...</button>
  }
  @for (cell of cells(); track cellKey(cell)) {
    @if (cell.kind === 'tile') {
      <app-wine-tile data-cell [wine]="cell.wine" [showInfos]="fs.infoToggleActive()"
        [active]="open.isOpen(cell.wine)"
        [wineId]="open.idOf(cell.wine)" [panelId]="open.panelId(cell.wine)"
        (toggleDetail)="open.toggle($event)" (playDetail)="open.open($event)" />
    } @else {
      <app-wine-detail-panel [wine]="cell.wine" [panelId]="open.panelId(cell.wine)"
        [titleId]="open.titleId(cell.wine)" (close)="closePanel(cell.wine)" />
    }
  }
</div>
}
```

- `closePanel(w)`: `open.close()` und danach `open.focusTrigger(w)` (Req 7.7).
- Messung der ColumnCount (Req 3.6, 3.7): Ein `effect` auf `gridEl()` legt einen `ResizeObserver` an (Cleanup beim Wechsel/Zerstören). Der Callback ruft `measure()`: alle direkten Kinder mit `data-cell` (Zurück-Button und Kacheln, nicht das Panel) → Liste der `offsetTop` → `countColumns(tops)`. Zusätzlich misst ein `effect` nach jedem Render, wenn sich die Zahl der Weine oder `cellOffset` ändert (`afterNextRender`), weil bei nur einer gefüllten Reihe die Messung nur eine untere Schranke ist und ein Filterwechsel ohne Breitenänderung keinen Observer-Callback auslöst. Das Setzen des Signals schreibt nur bei geändertem Wert.
- Die gemessene Spaltenzahl enthält die Zurück-Zelle (sie ist Rasterzelle); deshalb zählt `panelAnchorIndex` den `cellOffset` bei der Reihenzuordnung mit.
- Resize bei offenem Panel (Req 3.7): ResizeObserver-Callback → Signal → `cells` neu → das Panel wandert im selben Change-Detection-Lauf (weit unter 300 ms). Die Panel-Instanz bleibt erhalten (siehe Track), nur ihr DOM-Knoten wird verschoben.
- Scrollbar-Rückkopplung: Öffnet das Panel eine vertikale Scrollbar, ändert sich die Rasterbreite und damit evtl. die Spaltenzahl. Das wird durch `html { scrollbar-gutter: stable; }` in `styles.scss` der Weinliste vermieden.

### WineListComponent / WineListItemComponent

```html
@for (wine of wines(); track wine) {
  <app-wine-list-item [wine]="wine" [active]="open.isOpen(wine)"
    [wineId]="open.idOf(wine)" [panelId]="open.panelId(wine)" (toggleDetail)="open.toggle($event)" />
  @if (open.isOpen(wine)) {
    <app-wine-detail-panel [wine]="wine" [panelId]="open.panelId(wine)"
      [titleId]="open.titleId(wine)" (close)="closePanel(wine)" />
  }
}
```

- `app-wine-list-item` und Panel sind Geschwister im Flex-Container (`gap` bleibt). Die Liste braucht keine Zellfolge, weil kein Anker berechnet wird.
- Der Zurück-Button bleibt erstes Element oberhalb der Items (Req 4.5).
- `WineListItemComponent`: neue Inputs `active`, `wineId`, `panelId`; Output `openDetail` wird zu `toggleDetail`. Am `button.list-item`: `[attr.aria-expanded]="active()"`, `[attr.aria-controls]="active() ? panelId() : null"`, `[attr.data-wine-id]="wineId()"`, Klasse `list-item--active`.
- Tastatur (Req 1.12 bis 1.16): Der Besucher tabbt durch die Listeneinträge, Enter öffnet das Panel, bei bleibendem Fokus schließt erneutes Enter. Klick und Enter lösen jeweils genau ein Umschalten aus.
- Das bisherige `(keydown.enter)="open()"` am `button.list-item` entfällt, ebenso das redundante `tabindex="0" role="button"` (ein nativer Button ist schon fokussierbar und hat die Rolle). Begründung: Ein nativer `<button>` löst bei Enter und Leertaste bereits selbst ein `click` aus. Mit Toggle-Semantik würde das zusätzliche `keydown.enter` einen Tastendruck doppelt verarbeiten: Enter öffnet per Keydown-Handler, das anschließend vom Browser erzeugte `click` schließt wieder. Enter und Leertaste laufen deshalb ausschließlich über das native Klickverhalten, es gibt am Listen-Button nur `(click)="toggleDetail.emit(wine())"`.

### WineTileComponent

Neue Inputs: `active` (bool), `wineId` (number), `panelId` (string). Outputs: `toggleDetail: Wine` und `playDetail: Wine` (ersetzen `openDetail`).

```typescript
readonly overlayVisible = computed(() => !this.active() && (this.showInfos() || this.localOverlay()));
```

- Aktive Kachel unterdrückt das Overlay auch bei InfoToggle, Hover und Tipp-Zustand (Req 5.4). Schließt das Panel, gilt wieder der aktuelle Zustand aus `showInfos` und `localOverlay` (Req 5.5), da `localOverlay` unberührt bleibt (Req 10.2).
- `onTileClick()`: ist `active()`, wird `toggleDetail` emittiert (Schließen); sonst bisherige Logik (Overlay sichtbar → `toggleDetail`, sonst Erst-Tipp zeigt Overlay; Req 5.7).
- Tastatur (Req 1.12, 1.13, 1.15 bis 1.17): Die Kachel ist ein `div role="button"`. Anders als ein nativer Button löst sie bei Enter und Leertaste kein `click` aus, daher braucht sie eigene Handler: `(keydown.enter)="onTileKey($event)"` und `(keydown.space)="onTileKey($event)"`. Das bisherige `(keydown.enter)="onTileClick()"` wird ersetzt.

  ```typescript
  onTileKey(e: Event): void {
    if (e.target !== e.currentTarget) return;   // Taste kam von einem Kind (Play-Button)
    e.preventDefault();                         // Leertaste scrollt nicht; kein Folge-Event
    this.toggleDetail.emit(this.wine());        // direkt, ohne Erst-Tipp-Overlay-Schritt
  }
  ```

  Der Erst-Tipp-Schritt (5.7) bleibt in `onTileClick()` für Maus und Touch. Tastaturnutzer haben keinen Hover; zwei Enter-Drücke bis zum Öffnen wären sonst nötig.
- Genau ein Pfad pro Aktion: Ein `div` erzeugt aus Enter/Leertaste kein `click`, es feuert also nur der Key-Handler. `preventDefault()` im Handler schließt zusätzlich aus, dass der Browser eine Standardaktion (Scrollen, Synthese eines Klicks durch Hilfstechniken) nachschiebt. Mausklick feuert nur `onTileClick()`. Wiederholtes Halten der Taste (`event.repeat`) wird ignoriert (`if ((e as KeyboardEvent).repeat) return;`), damit gehaltenes Enter nicht flackernd umschaltet.
- Play-Button: Ein Keydown auf dem `button.play-btn` bubbelt in den Kachel-Handler. Der Guard `e.target !== e.currentTarget` verhindert das; Enter/Leertaste auf dem Play-Button erzeugen nur das native `click` des Buttons, und `onPlay(e)` löst nur `playDetail` aus (`stopPropagation` hindert das Klick-Bubbling in `onTileClick()`). Ein Tastendruck auf dem Play-Button löst also weder `toggleDetail` noch beide Events aus.
- `onPlay(e)`: `stopPropagation`, emittiert `playDetail` (Öffnen oder Offenlassen, Ersetzen bei anderem Wein; Req 1.9 bis 1.11).
- `div.tile`: `role="button"`, `tabindex="0"`, `[attr.aria-expanded]="active()"`, `[attr.aria-controls]="active() ? panelId() : null"`, `[attr.data-wine-id]="wineId()"`, Klasse `tile--active`.

### App (`app.ts`)

- `app-wine-detail-dialog` und der Import entfallen aus `app.ts` und `app.html`.
- `OpenWineService` statt `DialogService`. Guards unverändert: `defaultPrevented`, Ctrl/Meta/Alt, editierbares Ziel (Req 6.6, 6.7).
- Pfeiltasten: `nextWine(list, current, dir)` (reine Funktion, `util/wine-nav.ts`):

```typescript
export function nextWine<T>(list: readonly T[], current: T | null, dir: 1 | -1): T | null;
// leer → null; current null oder nicht in list → dir=1: list[0], dir=-1: list[n-1];
// sonst list[(i + dir + n) % n]
```

  Ergebnis → `open.open(wine)`, `event.preventDefault()`. Danach `afterNextRender` → `scrollIntoViewWithOffset(wine)` (siehe Scroll).
- `Escape`: nur bei offenem Panel: `const w = open.wine(); open.close(); afterNextRender(() => open.focusTrigger(w))`, `preventDefault`.
- `i` und `l` werden nicht mehr bei offenem Panel blockiert (A1). `l` wechselt `viewMode`; der OpenWine bleibt im Service, die neue Ansicht rendert das Panel an der passenden Stelle (A2).
- Zusätzlicher Guard (Design-Entscheidung): Ist das Ziel ein `audio` oder `video`, werden `←`/`→` nicht abgefangen, damit die nativen Steuerelemente (Vor-/Zurückspulen) bedienbar bleiben. Das ergänzt Req 6.6 um Medienelemente.

## Data Models

```typescript
type GridCell =
  | { kind: 'tile'; wine: Wine }
  | { kind: 'panel'; wine: Wine };

type CellOffset = 0 | 1;
```

Zustands-Signale:

| Signal | Ort | Inhalt |
|---|---|---|
| `wine` | `OpenWineService` | OpenWine oder `null` |
| `columnCount` | `WineGridComponent` | gemessene Spalten, Default 1 |
| `localOverlay` | `WineTileComponent` | unverändert, nur lokal |
| `imageFailed` | `WineDetailPanelComponent` | Bild nicht ladbar |
| `fs.filteredWines`, `fs.viewMode`, `fs.infoToggleActive`, `fs.hasActiveFilter` | FilterService (shared-api, unverändert) | Weinfolge und Ansicht |

Abgeleitet (computed): `openIndex`, `anchorIndex`, `cells`, `cellOffset`.

Reine Funktionen (`util/panel-position.ts`):

```typescript
/** Index der letzten Kachel der Rasterreihe von `index`; Reihe = floor((index + cellOffset) / columnCount). */
export function panelAnchorIndex(index: number, columnCount: number, cellOffset: CellOffset, count: number): number {
  const cols = Number.isFinite(columnCount) && columnCount >= 1 ? Math.floor(columnCount) : 1;
  const row = Math.floor((index + cellOffset) / cols);
  const lastInRow = (row + 1) * cols - 1 - cellOffset;
  return Math.min(lastInRow, count - 1);
}

/** Tiles in Eingabereihenfolge; genau ein Panel direkt nach `anchorIndex`, wenn anchorIndex >= 0 und `open` gesetzt. */
export function buildGridCells(wines: readonly Wine[], anchorIndex: number, open: Wine | null): GridCell[];

/** Spalten = Anzahl der Zellen ab Position 0 mit demselben `top` wie die erste; leer oder nicht bestimmbar → 1. */
export function countColumns(tops: readonly number[]): number;
```

`lastInRow ≥ index` gilt, weil `index + cellOffset ≤ (row + 1) * cols - 1`.

Scroll (`util/wine-nav.ts`):

```typescript
/** Positiv = nach unten scrollen. Alle Werte in Viewport-Pixeln. */
export function scrollDelta(tileTop: number, panelBottom: number, viewportHeight: number, headerHeight: number): number {
  if (panelBottom - tileTop > viewportHeight - headerHeight) return tileTop - headerHeight; // passt nicht: Kachel unter den Header
  if (tileTop < headerHeight) return tileTop - headerHeight;
  if (panelBottom > viewportHeight) return panelBottom - viewportHeight;
  return 0;
}
```

## Track-Strategie

```typescript
cellKey = (c: GridCell) => c.kind === 'tile' ? c.wine : `panel:${open.idOf(c.wine)}`;
```

- Kacheln: Schlüssel ist das Wein-Objekt, unabhängig vom Index. Das bisherige `wine.name + $index` würde beim Einfügen des Panels alle folgenden Kacheln neu erzeugen (Index verschiebt sich) und Doppelnamen vermischen.
- Panel: Schlüssel je Wein. Beim Wechsel zu einem anderen Wein ist es eine neue Instanz, die alte wird zerstört (Medien pausieren). Bei Resize bleibt der Schlüssel gleich, Angular verschiebt den DOM-Knoten; Wiedergabe läuft weiter, das Panel springt nur in die neue Reihe.
- Begründung gegen Bildneuladen: Angular verschiebt oder belässt DOM-Knoten bei gleichem Schlüssel; die `<img>`-Elemente der Kacheln werden weder zerstört noch neu angelegt. Es entstehen keine neuen Bildanfragen (Req 10.1, 10.5). Dasselbe gilt in der Liste (`track wine`).
- Wein-Objekte sind eindeutig (aus `JSON.parse`), Duplikate nach Name sind unproblematisch (Req 1.8).

## CSS und Layout

Grid-Zelle:

```scss
.wine-grid > app-wine-detail-panel { grid-column: 1 / -1; }
```

Keine Kachel wird auf volle Breite gezogen, kein `grid-auto-flow: dense`. Das Panel belegt eine eigene Rasterzeile, die letzte Zeile der Reihe bleibt unvollständig, davor keine Lücken (Req 3.10, 3.11).

Panel-Hülle und Animation (kein `@angular/animations`):

```scss
:host { display: block; }
.panel {
  display: grid;
  grid-template-rows: 1fr;
  width: 100%;
  background: var(--color-background-surface);
  border-radius: var(--radius-input);
  box-shadow: var(--box-shadow-subtle);
}
.panel.opening { animation: panel-open 200ms ease-out; }
.panel-inner { min-height: 0; overflow: hidden; padding: 1rem 1.25rem 1.25rem; }
@keyframes panel-open { from { grid-template-rows: 0fr; opacity: 0; } to { grid-template-rows: 1fr; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .panel.opening { animation: none; } }
```

- Öffnen: 200 ms (Req 9.1). Die Klasse `opening` wird beim Erzeugen gesetzt und bei `animationend` entfernt; so spielt ein verschobenes Panel (Resize) keine zweite Öffnungsanimation ab.
- Schließen: Das Panel wird im selben Change-Detection-Lauf entfernt (0 ms Startverzögerung, Endzustand sofort, also innerhalb von 100 ms; Req 9.2). Es gibt keine Zuklapp-Animation. Das vermeidet Zwischenzustände, und erneutes Umschalten während der Öffnung (Req 9.4) zerstört die Instanz, ohne dass eine Animation „zurückgespielt" werden müsste.
- ReducedMotion: eine Media-Query statt JS. Sie gilt live, auch bei Umschalten zur Laufzeit (Req 9.3, 9.5, 7.9).
- Fallback, falls ein Zielbrowser `grid-template-rows` nicht animiert: Das Panel erscheint ohne Höhenanimation, nur das `opacity`-Fade bleibt. Funktional ohne Nachteil.

Innenlayout: `.panel-body` per `@media (min-width: 720px)` zweispaltig (`.col-text` flex 1, `.col-media` flex 0.6, `.group-extra` volle Breite darunter), darunter einspaltig. Bild: `max-width: 100%; max-height: 100dvh; width: auto; height: auto; object-fit: contain` (Req 2.9). Panel nutzt 100 % der Breite von Grid bzw. Liste ohne `max-width` (Req 2.11), keine Abhängigkeit von Breakpoint-Verhalten zwischen 320 und 2560 px außer dem Spaltenwechsel.

ActiveMark (Req 5.1, 5.2, 4.3), Innenrahmen ohne Layoutverschiebung:

```scss
// wine-tile.scss
.tile--active::after {
  content: ''; position: absolute; inset: 0; z-index: 3; pointer-events: none;
  border-radius: inherit; box-shadow: inset 0 0 0 3px var(--color-active);
}
// wine-list-item.scss
.list-item--active { box-shadow: inset 0 0 0 3px var(--color-active); }
```

Ein Pseudo-Element liegt über dem Cover-Bild (ein Inset-Schatten am `.tile` selbst würde vom Kindelement verdeckt). Der Rahmen belegt keinen Platz, Größe und Position der Kachel und der Nachbarn ändern sich nicht. Kein Pfeil, kein Verbindungselement (Req 5.3). Das Pseudo-Element hat `pointer-events: none` und fängt keine Klicks ab.

Fokusindikator (Req 7.10): Bisher gibt es keine eigenen Fokusstile an Kachel und Listeneintrag (Browser-Default, siehe Tabelle „Geprüft"). Vorhandene Fokusstile (`styles.scss`, `wine-list.scss`, `wine-grid.scss`) bleiben unverändert. Neu, nur additiv:

```scss
// wine-tile.scss
.tile:focus-visible {
  outline: 3px solid var(--color-focus-ring, #fff);
  outline-offset: -6px;   // innerhalb der Kachel, unterhalb des 3-px-Innenrahmens (3 px + 3 px Abstand)
}
.tile:focus-visible::before {  // optionaler Kontrast für helle Cover
  content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 4;
  border-radius: inherit; box-shadow: inset 0 0 0 9px rgba(0, 0, 0, 0.35);
}
// wine-list-item.scss
.list-item:focus-visible { outline: 3px solid var(--color-focus-ring, #fff); outline-offset: -6px; }
```

- Der Fokusring ist ein Outline mit negativem Offset in einer anderen Farbe als `--color-active`. Er liegt innerhalb der Border-Box, wird also weder vom `overflow: hidden` der Kachel noch von einem Vorfahren-Clipping abgeschnitten (ein positiver Offset wäre ungeprüft, siehe Tabelle). Der ActiveMark-Rahmen (äußere 3 px) und der Fokusring (3 px, 6 px eingerückt) überlagern sich nicht; ein aktiver und fokussierter Eintrag zeigt beide gleichzeitig.
- Outlines werden vom Browser über dem Inhalt des Elements gezeichnet, das Pseudo-Element der ActiveMark kann sie nicht überdecken, solange es nicht in die Fläche des Rings (ab 6 px Einrückung) zeichnet; der Innenrahmen belegt nur die äußeren 3 px.
- Der optionale Kontrast-Rand (`::before`) ist ein Vorschlag; entfällt, wenn der Ring auf den Covern im Browser gut sichtbar ist. `--color-focus-ring` wird in `styles.scss` nur ergänzt, falls `--color-focus` (dunkelblau) auf den Covern zu wenig Kontrast liefert.
- Das Hover-`transform: scale(1.02)` des Hosts betrifft den Ring nicht (Ring liegt im Element).

Scroll-Versatz: Nur die `.navbar` ist sticky, die ControlsRow nicht (geprüft). `scrollDelta` verwendet daher als `headerHeight` die zur Laufzeit gemessene Höhe von `app-nav .navbar` (`getBoundingClientRect().height`, Fallback 0 wenn nicht vorhanden). Kein fester Pixelwert. Gescrollt wird per `window.scrollBy({ top: delta, behavior })` mit `behavior: 'auto'` bei ReducedMotion, sonst `'smooth'`.

Messung während der Animation: `panelBottom = panelTop + inner.scrollHeight` (Zielhöhe), nicht der animierte Zwischenwert.

Passt Kachel plus Panel nicht in den Viewport unter dem Header, liegt die Kachel oben unter dem Header und das Panel läuft nach unten über; vollständige Sichtbarkeit beider ist dann physikalisch nicht möglich (Req 6.5 gilt als „soweit möglich", der Header verdeckt aber nie die Kachel oder das Panel-Kopfstück).

## Tastatur- und Fokuskonzept

| Taste | Verhalten |
|---|---|
| `→` / `←` | `nextWine(fs.filteredWines(), open.wine(), ±1)` → `open.open(...)`; Modulo-Wrap; geschlossen: erster bzw. letzter Wein; leere Folge: nichts |
| `Escape` | offen: schließen, Fokus auf `[data-wine-id]` des bisherigen OpenWine |
| `i`, `l` | wie ohne Panel (A1); `l` behält den OpenWine (A2) |

- Fokus beim Öffnen: bleibt auf dem Auslöser. Kein Fokus-Trap, kein Verschieben in das Panel (Req 7.5). Ausnahme ist nur die Tastaturnavigation per Pfeil, bei der der Fokus unverändert bleibt; `Escape` setzt ihn dann auf den Button des aktuell geöffneten Weins (Req 6.8).
- Panel-Inhalt ist in DOM-Reihenfolge direkt nach dem Auslöser (Grid: nach der Anker-Kachel, nicht unbedingt direkt nach dem Auslöser). Medien-Steuerelemente sind ohne negatives `tabindex` per Tab erreichbar (Req 7.6).
- ✕ (Maus, Touch, Enter, Leertaste): `close` → `closePanel(wine)` → `open.close()` und `afterNextRender` → `open.focusTrigger(wine)` (Req 7.7).
- Fehlt der Auslöser (Filteränderung): Fokus-Fallback wie beim Service beschrieben (Req 7.8).
- Escape-Ziel: Fokus in einem Eingabefeld unterdrückt das Kürzel wie bisher.

## Barrierefreiheit

| Element | Attribute |
|---|---|
| Auslöser (Kachel `div.tile`, Listen-Button) | `aria-expanded="true|false"`, `aria-controls="wine-panel-N"` nur bei offenem Panel, `data-wine-id` |
| Panel | `role="region"`, `id="wine-panel-N"`, `aria-labelledby="wine-panel-N-title"` (zeigt auf das `h2` mit dem Weinnamen) |
| ✕ | `button type="button"`, `aria-label="Schließen"` |

`aria-controls` folgt direkt aus Req 7.3: nur gesetzt, solange das Panel dieses Weins offen ist (`[attr.aria-controls]="active() ? panelId() : null"`), damit es nie auf eine nicht vorhandene ID zeigt. `aria-expanded` ist immer gesetzt. Die IDs sind über den Zähler `idOf` seitenweit eindeutig.

### Tab-Reihenfolge (Req 7.10, 7.11)

- Kacheln (`tabindex="0"`) und Listen-Buttons sind in DOM-Reihenfolge per Tab erreichbar.
- Liste: Das Panel folgt im DOM direkt auf den Auslöser; ein Tab vom Auslöser führt in das Panel (✕, dann Medien-Steuerelemente), danach zum nächsten Listeneintrag.
- Grid: Das Panel steht im DOM nach der letzten Kachel der Rasterreihe. Ein Tastaturnutzer tabbt nach dem Auslöser zunächst durch die übrigen Kacheln dieser Reihe (bis zu `columnCount − 1`), bevor er das Panel erreicht. Das ist eine bewusste Konsequenz der Platzierung (visuelle Reihenfolge entspricht der DOM-Reihenfolge, kein `tabindex` > 0, keine Umsortierung).
- Mögliche Verbesserungen, bewusst nicht umgesetzt (Entscheidung beim User):
  1. Fokus beim Öffnen automatisch ins Panel verschieben. Widerspricht Req 7.5 (Fokus bleibt auf dem Auslöser) und würde Enter-Wiederholen zum Schließen verhindern.
  2. Skip-Link bzw. versteckter Button „Zum Detailbereich" am Auslöser. Zusätzliches Element, das offen ein Panel voraussetzt.
  3. Panel im DOM unmittelbar nach dem Auslöser einhängen und per CSS `order` visuell ans Reihenende setzen. Entkoppelt Tab- von Sichtreihenfolge (WCAG 2.4.3 / 1.3.2 Risiko) und verträgt sich nicht mit dem Grid-Ankerkonzept.
  Als schnelle Wege bleiben ohnehin `Escape` (schließen, Fokus zurück) und `←`/`→` (anderer Wein) verfügbar.

## Error Handling

| Szenario | Verhalten |
|---|---|
| Leere Weinfolge | „Keine Weine gefunden"; `←`/`→` tun nichts, kein Fehler (Req 6.12). Ein offener Wein schließt per Filterregel |
| ColumnCount nicht messbar oder < 1 (`tops` leer, jsdom ohne Layout, Grid noch nicht gerendert) | `countColumns` liefert 1; Panel steht dann direkt nach der gewählten Kachel (Req 3.12) |
| Letzte Reihe unvollständig | `Math.min(lastInRow, count - 1)`, Panel nach der letzten Kachel (Req 3.5) |
| Zurück-Button vorhanden | `cellOffset = 1`, Zelle zählt in Reihe 0 (Req 3.8) |
| Resize / Rotation bei offenem Panel | ResizeObserver → neue `columnCount` → Panel wandert, OpenWine bleibt (Req 3.7) |
| Filter/Sortierung ändert die Menge | OpenWine fehlt: Panel schließt; sonst bleibt es und folgt der neuen Position (Req 8) |
| Ansichtswechsel Grid ↔ Liste | OpenWine bleibt im Service, Panel in neuer Ansicht (A2) |
| Doppelnamen | Identität über Objekt und `idOf`; getrennte Panels (Req 1.8) |
| Panel höher als Viewport | Kachel unter den Header, Rest per Seitenscroll erreichbar |
| Bild nicht ladbar | Bildbereich entfällt, Rest unverändert (Req 2.8) |
| Wein ohne jegliche Zusatzdaten | Gruppen und Beschriftungen entfallen (Req 2.2, 2.3); Name im Kopf bleibt immer |
| Audio/Video läuft beim Wechsel/Schließen | Panel-Destroy ruft `pause()` (Req 10.3, 10.4) |
| Wiederholter Klick während Öffnungsanimation | Instanz wird entfernt/ersetzt, kein Zwischenzustand (Req 9.4) |
| `Escape` mit Fokus in Audio/Video | schließt das Panel; `←`/`→` werden dort nicht abgefangen (siehe `app.ts`) |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Eigene Nummerierung dieser Spec; beim Einfalten in die Domänen-Spec weinliste werden die Nummern angepasst.

### Property 1: panelAnchorIndex liegt in der Reihe der gewählten Kachel

*For any* `count` in 1..500, `columnCount` in 1..12, `cellOffset` in {0, 1} und `index` in 0..count−1 gilt für `a = panelAnchorIndex(index, columnCount, cellOffset, count)`: `a` ist ganzzahlig, `index ≤ a ≤ count − 1`, `floor((a + cellOffset) / columnCount) == floor((index + cellOffset) / columnCount)`, und `a` ist entweder letzte Kachel der Reihe (`(a + cellOffset + 1) % columnCount == 0`) oder letzte Kachel der Weinfolge (`a == count − 1`).

**Validates: Requirements 3.2, 3.3, 3.4, 3.5, 11.1, 11.2**

### Property 2: Das Einfügen des Panels erhält die Kachelreihenfolge

*For any* Weinfolge der Länge 0..500, jeden `anchorIndex` in 0..n−1 (oder −1) und jedes `open`: Die Kacheln in `buildGridCells(...)` sind genau die Eingabeweine in Eingabereihenfolge, jeweils einmal; die Folge enthält genau ein Panel, wenn `anchorIndex ≥ 0` und `open` gesetzt ist, sonst keines; das Panel folgt unmittelbar auf die Kachel mit Index `anchorIndex`; die Eingabe wird nicht verändert; gleiche Eingaben liefern gleiche Ausgaben.

**Validates: Requirements 3.2, 3.9, 3.11, 10.1, 11.1, 11.3**

### Property 3: Höchstens ein offenes Panel und höchstens eine ActiveMark

*For any* Folge von Aktionen `toggle(w)`, `open(w)`, `close()` auf einer Weinfolge (auch mit Weinen gleichen Namens) gilt nach jeder Aktion: es gibt höchstens einen OpenWine; ein Wein `x` ist genau dann aktiv markiert (`isOpen(x)`), wenn `x` das Objekt des OpenWine ist; die Zahl der aktiven Marker ist 1 bei offenem und 0 bei geschlossenem Panel; `toggle(w)` auf den OpenWine schließt; `toggle(w)` oder `open(w)` auf einen anderen Wein ersetzt den OpenWine durch `w`.

**Validates: Requirements 1.1, 1.2, 1.3, 1.5, 1.8, 4.3, 4.4, 5.1, 5.2, 5.6**

### Property 4: Filter-Schließregel

*For any* Weinfolge `before`, OpenWine `o` (oder keiner) und neue Weinfolge `after` (anderer Filter oder andere Sortierung derselben Datenmenge): nach der Änderung ist das Panel offen genau dann, wenn `o` gesetzt war und `o` in `after` enthalten ist; ist es offen, bleibt `o` derselbe OpenWine und sein Index in der Folge ist `after.indexOf(o)`; war kein Panel offen, ist danach keines offen.

**Validates: Requirements 4.6, 8.1, 8.2, 8.4**

### Property 5: Pfeilnavigation mit Umbruch

*For any* nichtleere Liste der Länge n und jeden aktuellen Wein `c` (aus der Liste oder `null`): `nextWine(list, c, +1)` ist `list[(i + 1) % n]` für `c = list[i]`, sonst `list[0]`; `nextWine(list, c, −1)` ist `list[(i − 1 + n) % n]`, sonst `list[n − 1]`; für leere Listen ist das Ergebnis `null`; `n` Schritte `+1` führen zum Ausgangswein zurück.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4**

### Property 6: Scrollen verdeckt nichts unter dem Header

*For any* `tileTop`, `panelBottom ≥ tileTop`, `viewportHeight > headerHeight ≥ 0`: Nach Anwendung von `delta = scrollDelta(...)` gilt `tileTop − delta ≥ headerHeight`; passt der Bereich (`panelBottom − tileTop ≤ viewportHeight − headerHeight`), gilt zusätzlich `panelBottom − delta ≤ viewportHeight`; passt er nicht, gilt `tileTop − delta == headerHeight`; ist der Bereich bereits sichtbar, ist `delta == 0`.

**Validates: Requirements 6.5**

### Property 7: Spaltenzählung ist robust

*For any* Liste von `offsetTop`-Werten: `countColumns(tops) ≥ 1`; bei leerer Liste ist das Ergebnis 1; für `k` gleiche Werte gefolgt von einem größeren Wert ist das Ergebnis `k`; das Ergebnis ist höchstens `tops.length`.

**Validates: Requirements 3.6, 3.12**

### Property 8: Overlay der aktiven Kachel ist unterdrückt

*For any* Kombination aus `active`, `showInfos` und `localOverlay` gilt `overlayVisible == (!active && (showInfos || localOverlay))`; insbesondere ist bei `active == true` das Overlay nie sichtbar, und nach `active → false` hängt es wieder nur von `showInfos` und `localOverlay` ab.

**Validates: Requirements 5.4, 5.5, 10.2**

### Property 9: Panel-Inhalt zeigt genau die gesetzten Felder

*For any* Wein mit beliebigen gesetzten und leeren (null, `''`, Leerzeichen, `[]`) bekannten Feldern und beliebigen Zusatzfeldern: Jedes gesetzte Feld erscheint im DOM, kein leeres Feld und keine zugehörige Beschriftung erscheint, eine Gruppe ohne gesetztes Feld erscheint nicht (auch nicht ihre Überschrift), Zusatzfelder erscheinen nach der letzten Gruppe in der Reihenfolge ihres Auftretens.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

## Testing Strategy

Test-Setup wie bestehend: vitest + jsdom + fast-check, `ng test` für das Projekt weinliste. Keine Änderung an shared (Req 11.6); `git diff` darf dort nichts zeigen.

Bibliothek: fast-check. Jede Property wird durch genau einen Property-Test mit mindestens 100 Durchläufen (`numRuns: 100`) umgesetzt und mit Kommentar getaggt: `// Feature: inline-wine-details, Property N: <Titel>`.

### Property-Tests (`*.spec.ts`)

| Property | Datei | Ziel |
|---|---|---|
| 1, 2, 7 | `util/panel-position.spec.ts` | reine Funktionen, kein DOM |
| 5, 6 | `util/wine-nav.spec.ts` | reine Funktionen |
| 3, 4 | `services/open-wine.service.spec.ts` | Service mit `FilterService`-Mock (Signal `filteredWines`) |
| 8 | `components/wine-tile/wine-tile.spec.ts` | TestBed, bestehende Properties 12 und 13 bleiben |
| 9 | `components/wine-detail-panel/wine-detail-panel.spec.ts` | übernimmt die bisherige „Property 16"-Prüfung und erweitert sie um leere Felder und Gruppen |

### Komponententests (Beispiele)

Pflichtabdeckung gemäß Req 11.4, jeweils mindestens ein Testfall:

- ARIA: `aria-expanded` true/false, `aria-controls` zeigt auf die `id` des Panels (nur bei offenem Panel), `role="region"`, `aria-labelledby` verweist auf ein vorhandenes Element (Grid, Liste).
- Toggle: Öffnen, erneuter Klick schließt, anderer Klick ersetzt, genau ein Panel im DOM; Play-Button öffnet, lässt offen, ersetzt (Req 1.9 bis 1.11).
- Escape und ✕: Panel weg, `document.activeElement` ist der Auslöser (`[data-wine-id]`); Fallback-Fokus, wenn der Auslöser nicht mehr existiert.
- ActiveMark: Klasse `tile--active` / `list-item--active` genau einmal, Overlay der aktiven Kachel ausgeblendet.
- Tastatur-Toggle Kachel (`wine-tile.spec.ts`): `keydown` Enter auf `.tile` emittiert `toggleDetail` genau einmal (Zähler); ein zweites Enter bei bleibendem Fokus (und `active` auf `true` gesetzt) emittiert erneut genau einmal, im Grid-Test öffnet das erste Enter das Panel und das zweite schließt es. Leertaste (`keydown` mit `key: ' '`) emittiert genau einmal und `defaultPrevented === true`. `keydown` Enter und Leertaste auf `.play-btn` emittieren weder `toggleDetail` noch eine zweite Aktion in der Kachel (Guard `target !== currentTarget`); ein `click` auf `.play-btn` emittiert nur `playDetail`. Ein Keydown mit `repeat: true` emittiert nichts.
- Tastatur-Toggle Listen-Button (`wine-list-item.spec.ts`): Ein simuliertes `click` auf `button.list-item` emittiert `toggleDetail` genau einmal. jsdom erzeugt bei Enter/Leertaste kein `click` (das ist Browserverhalten), daher wird der native Pfad als Test des Klick-Pfads plus Strukturprüfung formuliert: Das Element ist ein `<button>`, und im Template existiert kein `keydown.enter`-/`keydown.space`-Handler (Prüfung über `fixture.debugElement.query(By.css('button.list-item')).listeners` auf Typ `keydown`: keine Treffer). Ein echter Enter-/Leertasten-Test gehört in eine manuelle Browserprüfung.
- ARIA bei geschlossenem Panel: `aria-expanded="false"` ist gesetzt, `aria-controls` fehlt (`getAttribute` ist `null`) bei Kachel und Listen-Button; bei offenem Panel verweist `aria-controls` auf die `id` des vorhandenen Panels.
- Tab-Reihenfolge im DOM: Im Grid steht `app-wine-detail-panel` direkt nach der letzten Kachel der Reihe (Vorgänger-Geschwister ist die Anker-Kachel, die Kacheln dazwischen stehen vor dem Panel); in der Liste ist das Panel `nextElementSibling` des Auslöser-Items; ✕-Button im Panel ist ein fokussierbarer `button` (kein `tabindex="-1"`), und kein Element im Panel trägt negatives `tabindex`. Tab selbst wird in jsdom nicht simuliert; geprüft wird die DOM-Reihenfolge.
- Fokusindikator: `.tile` und `.list-item` tragen kein `outline: none`; Computed-Style-Tests sind in jsdom nicht belastbar, die Sichtbarkeit des Rings (nicht vom Innenrahmen verdeckt) wird manuell im Browser geprüft.
- Tastatur: `app.spec.ts` mit Guards (editierbares Ziel, Modifier, Audio/Video-Ziel), Modulo-Wrap, `i` und `l` bei offenem Panel aktiv, `l` behält den OpenWine, leere Weinfolge.
- ResizeObserver: globaler Stub (`vi.stubGlobal('ResizeObserver', ...)`), `offsetTop` der `[data-cell]`-Elemente per `Object.defineProperty` gesetzt, Callback auslösen → Panel steht in der erwarteten Zeile, OpenWine unverändert.
- Instanzidentität: Referenzen der `app-wine-tile`-Elemente vor und nach Öffnen, Schließen, Anker-Wechsel sind identisch (`toBe`); Zahl der `<img>`-Elemente bleibt gleich (Req 10.1, 10.5).
- Filteränderung: `filtered.set(...)` ohne OpenWine schließt, mit OpenWine lässt offen.
- Medien: `HTMLMediaElement.prototype.pause` per `vi.spyOn`/Stub (jsdom implementiert es nicht), Panel zerstören bzw. Wein wechseln → `pause` aufgerufen (Req 10.3, 10.4).
- Listenansicht: Panel ist unmittelbar folgendes Geschwister des `app-wine-list-item`, Reihenfolge und Anzahl der Items unverändert, Zurück-Button bleibt erstes Element (Req 4.1, 4.2, 4.5).
- Grid mit Zurück-Button: `cellOffset = 1` wirkt auf die Position des Panels.
- Doppelnamen: zwei Weine gleichen Namens, nur der gewählte ist aktiv.

### Bestehende Tests, die angepasst werden

| Datei | Änderung |
|---|---|
| `wine-detail-dialog.spec.ts` | wird zu `wine-detail-panel.spec.ts`; Tests „rendert nichts bei null", „Backdrop-Klick" und „Body-Scroll-Lock" entfallen; „close-Output", `extraEntries` und „Property 16" bleiben (Eingaben als Inputs `wine`, `panelId`, `titleId`) |
| `wine-grid.spec.ts` | `DialogService`-Mock wird `OpenWineService`; Test „openDetail ruft DialogService.open" wird zu `toggle`; neue Tests für Zellen, Anker und Resize |
| `wine-tile.spec.ts` | Output `openDetail` wird zu `toggleDetail`/`playDetail`; „Klick bei sichtbarem Overlay" und „Play" angepasst; Tests für `active` |
| `app.spec.ts` | `DialogService` wird `OpenWineService`; Tests, die `i`/`l` bei offenem Dialog erwarteten, werden umgedreht (A1) |
| `wine-list` | neue Specs (bisher keine); `wine-list-item` ohne `keydown.enter`-Doppelauslösung |

Property-Based Testing greift nur für die reinen Funktionen, Zustandsübergänge und Inhaltsregeln. Layout, Animation und Reduced Motion (Req 2.9, 2.11, 7.9, 9) sind in jsdom nicht messbar und werden per Komponententest nur auf Klassen und Attribute geprüft (z. B. `opening`), die visuelle Wirkung manuell im Browser.

## Umbauplan (grobe Reihenfolge)

1. `util/panel-position.ts` und `util/wine-nav.ts` mit Property-Tests (Properties 1, 2, 5, 6, 7).
2. `OpenWineService` (aus `DialogService`), Filter-Effect, IDs, Fokus-Helfer; Property-Tests 3 und 4.
3. `WineDetailPanelComponent` aus dem Dialog ableiten (Template umordnen, ✕ im Kopf, Medien-Cleanup, `imageFailed`), Spec umbenennen und anpassen.
4. `WineTile` und `WineListItem`: neue Inputs und Outputs, ARIA, ActiveMark, Overlay-Unterdrückung; `keydown.enter`-Doppelauslösung entfernen.
5. `WineList`: Panel als Geschwister, Track auf Wein-Objekt.
6. `WineGrid`: Zell-Folge, Track, ResizeObserver-Messung, Panel-Zelle `grid-column: 1 / -1`; `scrollbar-gutter` in `styles.scss`.
7. `app.ts`/`app.html`: Dialog-Host, Body-Scroll-Lock und Backdrop entfernen; Kürzel auf OpenWine umstellen, `nextWine`, Escape-Fokus, Scroll mit gemessener Navbar-Höhe.
8. Bestehende Specs anpassen (Tabelle oben), neue Specs ergänzen; Build und Tests für `weinliste` (`ng build weinliste`, `ng test`).
9. Spec in `.kiro/specs/weinliste/{requirements,design}.md` einfalten (Ersetzungstabelle in requirements.md), Ordner `inline-wine-details` danach entfernen.
