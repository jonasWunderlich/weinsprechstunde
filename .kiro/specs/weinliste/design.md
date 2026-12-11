# Design: weinliste

Angular SPA `frontend/projects/weinliste`. Eine Route (`/`). Lädt Daten zur Laufzeit; kennt keine Import-Logik.

Verträge:
- #[[file:.kiro/specs/contracts/export-format.md]] (`data/wines.json`, `data/wine-schema.json`, `/images`, `/audio`, `/video`)
- #[[file:.kiro/specs/contracts/shared-api.md]] (Models, FilterService, `applyFiltersAndSort`, UserPreferencesService, Util)

Grundlage der Detailanzeige: Requirements 10 und 14 sowie die Annahmen A1 bis A4 in [requirements.md](requirements.md). Begriffe (OpenWine, ColumnCount, GridCellOffset, PanelAnchorIndex, ActiveMark, ReducedMotion) wie dort.

## Pfade

```
frontend/projects/weinliste/src/app/     Komponenten
  services/open-wine.service.ts          OpenWine, IDs, Fokus-Helfer, Filter-Schließregel
  util/panel-position.ts                 panelAnchorIndex, buildGridCells, countColumns
  util/wine-nav.ts                       nextWine, scrollDelta
  components/wine-detail-panel/          WineDetailPanel
  components/wine-grid/, wine-list/ (+ wine-list-item/), wine-tile/
frontend/projects/weinliste/src/styles.scss   u. a. scrollbar-gutter
frontend/projects/weinliste/public/
  data/   → ../../../../export/data      (Symlink, nur Development)
  images/ → ../../../../export/images    (Symlink, nur Development)
Build: npm run build (in frontend/) → frontend/dist/weinliste/browser/
```

Import gemeinsamer Teile nur über `@weinsprechstunde/shared`. Weinliste-Build enthält keine Weindaten. Änderungen an der Detailanzeige betreffen nur `frontend/projects/weinliste/**` (Req 15.17).

`util/*` enthält nur reine Funktionen ohne DOM und ohne Angular-Abhängigkeit.

## Geprüft und ungeprüft

Stand: Abgleich dieses Designs mit dem Code in `frontend/projects/weinliste/src/app/` (`services/open-wine.service.ts`, `util/*.ts`, `components/wine-detail-panel/*`, `wine-grid/*`, `wine-list/*`, `wine-tile/*`, `app.ts`). Bei Abweichungen zwischen früherer Beschreibung und Code gilt der Code.

| Aussage | Status |
|---|---|
| Angular `^22.0.0`, vitest `^4`, jsdom `^28`, fast-check `^3.23` | geprüft (`frontend/package.json`) |
| `@angular/animations` nicht vorhanden; Animation reines CSS | geprüft |
| Nur `.navbar` (`nav.scss`) ist `position: sticky; top: 0; z-index: 100`; ControlsRow ist nicht sticky; `.menu-dialog` ist `position: fixed` | geprüft |
| Pixelhöhe der Navbar | ungeprüft; wird zur Laufzeit gemessen (`app-nav .navbar`, Fallback 0) |
| CSS-Animation von `grid-template-rows: 0fr → 1fr` in allen Zielbrowsern | ungeprüft; ohne Unterstützung bleibt nur das Opacity-Fade |
| Sichtbarkeit des Fokusrings auf hellen Covern, Öffnungsanimation, Scrollverhalten mit sticky NavBar, echte Tastatur (Enter/Leertaste, Tab-Reihenfolge), Resize/Rotation | nur manuell im Browser prüfbar, jsdom belegt das nicht |
| Browser: nativer `button` löst bei Enter und Leertaste ein `click` aus, `div role="button"` nicht | Standardverhalten, jsdom simuliert es nicht |
| `wine-tile.html`: `div.tile` mit `(click)`, `(keydown.enter)` und `(keydown.space)` auf `onTileKey`, `tabindex="0"`, `role="button"`, `aria-expanded`, `aria-controls` nur bei `active()`, `data-wine-id`; darin `button.play-btn` | geprüft |
| `wine-list-item.html`: nativer `button.list-item` mit ausschließlich `(click)`; kein `keydown`-Handler, kein `tabindex`/`role` | geprüft |
| `OpenWineService`: der Filter-Effect schließt per `untracked`; der Fokus-Fallback läuft danach in `afterNextRender` und greift nur, wenn `document.activeElement` fehlt oder `body` ist (kein gemerkter „Fokus war im Panel"-Zustand) | geprüft (Code) |
| `WineDetailPanelComponent`: Animationszustand als Signal `opening`, per `(animationend)` (nur wenn `target === currentTarget`) zurückgesetzt | geprüft |
| `WineTileComponent.onTileKey`: `preventDefault()` vor dem `repeat`-Check, `repeat` emittiert nichts | geprüft |
| `onTileClick`: ist `active()` oder `overlayVisible()` wahr, wird `toggleDetail` emittiert; sonst setzt der Erst-Tipp bei `showInfos() === false` das lokale Overlay | geprüft |
| `app.ts`: `Escape` und Pfeiltasten werden vor `i`/`l` behandelt; `i`/`l` per `event.key.toLowerCase()` | geprüft |
| Optionaler Kontrast-Rand (`.tile:focus-visible::before`) | nicht umgesetzt |
| Variable `--color-focus-ring` | in `styles.scss` nicht definiert; es gilt der Fallback `#fff` |
| `--color-active` | in `styles.scss` definiert (`#ef5b5b`) |
| `html { scrollbar-gutter: stable }` | in `styles.scss` vorhanden |
| Panel-Styling in `wine-list.scss` (Selektor `app-wine-detail-panel`) | vorhanden, Inhalt nicht im Detail geprüft |
| Property-Tests 20, 21 (`util/panel-position.spec.ts`), 22, 23 (`services/open-wine.service.spec.ts`) | vorhanden; `util/wine-nav.spec.ts` fehlt (Properties 24, 25), ebenso Property-Tests 26 (Spaltenzählung), 27 (Overlay-Unterdrückung) und 28 (Panel-Inhalt, erweitert) |

## Router und Komponentenstruktur

```typescript
export const routes: Routes = [
  { path: '',   component: WineWallComponent },
  { path: '**', redirectTo: '' }
];
```

```
AppComponent (globale Tastaturkürzel, Lade-/Fehleranzeige)
├── NavComponent (Logo + Name; Klick = clearAllFilters + navigate '/')
└── WineWallComponent (Container, keine Route-Parameter)
    ├── ControlsRowComponent
    │   ├── FilterFieldComponent (fest: Freitextsuche "Filter"; ×n optional, mit Entfernen-Icon)
    │   ├── "Mehr Filter"-Menü (Checkbox-Liste)
    │   ├── SortButtonComponent (natives <select>, 5 Optionen)
    │   ├── InfoToggle (title "Tastenkürzel: i")
    │   └── ListToggle (title "Tastenkürzel: l")
    ├── WineGridComponent (Zellfolge aus Kacheln und höchstens einem Panel; Zurück-Button back-tile bei hasActiveFilter)
    │   ├── WineTileComponent → WineTileCover, WineTileOverlay, PlayButton (audio/video)
    │   └── WineDetailPanelComponent (Rasterzelle über die volle Breite)
    ├── WineListComponent (alle Weine; Zurück-Button back-item bei hasActiveFilter)
    │   ├── WineListItemComponent (WineTileCover-Thumbnail + Felder)
    │   └── WineDetailPanelComponent (Geschwister direkt nach dem Item des OpenWine)
    └── ScrollTopButtonComponent
```

Das WineDetailPanel ist reine Darstellung; der Zustand liegt im `OpenWineService`.

### Architektur der Detailanzeige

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
  Panel[WineDetailPanelComponent<br/>wine, panelId, titleId, close]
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
  G->>G: cells = buildGridCells(wines, anchor, wine)
  G->>P: Panel-Zelle nach Anker-Kachel
  U->>P: ✕
  P->>G: close
  G->>S: close()
  G->>T: Fokus auf data-wine-id
```

## Datenladen (Req 7)

`WineDataService` (App-intern, stellt `WineDataSource` aus shared-api bereit): `wines`, `schema`, `loadState` (`idle|loading|loaded|error`). `loadAll()` einmalig; `forkJoin` von `GET data/wines.json` und `GET data/wine-schema.json`; Fehler → `loadState = 'error'`. `AppComponent` ruft `loadAll()` in `ngOnInit` und zeigt „Lade Weine…" bzw. „Fehler beim Laden der Weindaten. Bitte Seite neu laden." Die Detailanzeige hat keinen eigenen Host in `app.html`.

## FilterService-Nutzung (Req 9, 15.10, 19)

Definition und Signatur: shared-api. Die App nutzt: `filteredWines`, `hasActiveFilter`, `clearAllFilters`, `updateFilter`, `toggleFilterField(field, visible)` (blendet aus und ruft `resetFilterKey`), `setSortOption`, `setViewMode`, `infoToggleActive`, `visibleFilterFields`. Zustand wird aus dem Cookie initialisiert (Req 19.4) und bei jeder Änderung gespeichert (19.5). `default_filter` im Schema wird für die initiale Sichtbarkeit nicht ausgewertet.

## ControlsRow (Req 9)

`FilterDescriptor { key, label, kind, field?, bound? }`. Fest: `search` („Filter", `text-search`). Optional (`OPTIONAL_DESCRIPTORS`):

| key | label | kind |
|---|---|---|
| grape, origin | Rebsorte, Region | multi-select |
| country, type, producer, quality | Land, Typ, Weingut, Qualität | dropdown |
| ratingFrom / ratingTo | Bewertung ab / bis | rating-bound |
| tastingDateFrom / tastingDateTo | Verkostung ab / bis | date-bound |
| yearFrom / yearTo | Jahrgang ab / bis | year-bound |

`removeFilter(key)` = `toggleFilterField(key, false)`. `FilterFieldComponent` rendert nach `kind`: Suchfeld; natives `<select>`; kompaktes Multiselect-Dropdown (Trigger „Alle"/Wert/„n gewählt", Panel mit „Zurücksetzen"/„Fertig"); Zahl- bzw. Datumseingabe. Sortierung: `tasting_date_desc` (Standard), `tasting_date_asc`, `rating_desc`, `price_desc`, `price_asc`.

## OpenWineService

`providedIn: 'root'`, einzige Quelle des OpenWine (Req 14.79). Hält keinen Filterzustand; die Weinfolge kommt ausschließlich aus dem FilterService (Req 10.16).

```typescript
@Injectable({ providedIn: 'root' })
export class OpenWineService {
  readonly wine = signal<Wine | null>(null);

  isOpen(w: Wine): boolean;        // wine() === w (Objektidentität, Req 14.8)
  open(w: Wine): void;             // setzt OpenWine (Ersetzen, Play-Button, Pfeiltasten)
  toggle(w: Wine): void;           // gleicher Wein → close(), sonst open(w)
  close(): void;

  idOf(w: Wine): number;           // WeakMap<Wine, number> + Zähler, stabil je Objekt
  panelId(w: Wine): string;        // `wine-panel-${idOf(w)}`
  titleId(w: Wine): string;        // `${panelId(w)}-title`
  focusTrigger(w: Wine | null): void;
}
```

- `idOf` ersetzt den Namen als Schlüssel; Weine mit gleichem Namen erhalten verschiedene IDs (Req 14.8, 14.56).
- Filter-Schließregel (Req 14.46, 14.65 bis 14.68): im Konstruktor ein `effect`, der `wine()` und `fs.filteredWines()` liest. Ist kein Wein offen oder der OpenWine noch in der Folge enthalten, tut er nichts (die Position folgt dann per `computed` in Grid bzw. Liste, Req 14.66, 14.68). Fehlt der OpenWine, schließt er per `untracked`. Ein Effect läuft je Änderungsbündel einmal (Req 14.67) und vor dem Rendern, daher gibt es keinen Frame mit verwaistem Panel.
- Fokus-Fallback (Req 14.61): Nach dem Schließen durch den Effect prüft ein `afterNextRender`, ob `document.activeElement` fehlt oder `body` ist; dann ruft er `focusTrigger(null)`.
- `focusTrigger(w)`: sucht `[data-wine-id="${idOf(w)}"]` und fokussiert es. Fehlt das Element oder ist `w` null, wird das erste Element aus `.back-tile, .back-item, [data-wine-id]` fokussiert, sonst `main.app-main` (mit gesetztem `tabindex="-1"`). Gesucht wird über das DOM-Attribut, nicht über eine gespeicherte Elementreferenz, weil Grid und Liste beim Ansichtswechsel neu entstehen.

## WineDetailPanel

```typescript
@Component({ selector: 'app-wine-detail-panel', changeDetection: OnPush, ... })
export class WineDetailPanelComponent {
  readonly wine = input.required<Wine>();
  readonly panelId = input.required<string>();
  readonly titleId = input.required<string>();
  readonly close = output<void>();
  readonly imageFailed = signal(false);   // Req 14.25
  readonly opening = signal(true);        // Öffnungsanimation läuft; (animationend) setzt false
  // abgeleitet: extraEntries, hasOrigin, hasProfile, hasTasting, qualityList, hasImage, hasMedia
}
```

- Host-Template: `<section class="panel" role="region" [id]="panelId()" [attr.aria-labelledby]="titleId()">`. Kein `aria-modal`, kein Backdrop, kein Scroll-Lock, kein `max-width`.
- Festes, gestaltetes Template (Req 14.18). Reihenfolge im DOM: Kopf (`h2` mit `titleId`, Weingut, Jahr, RatingCircle, ✕-Button), `.panel-body` mit `.col-text` (Herkunft, Weinprofil, Beschreibung als `blockquote`, Verkostung mit Datum und „Passt zu", Kaufinfo, zuletzt `.group-extra` mit Zusatzfeldern, Überschrift „Verkostungsnotizen") und `aside.col-media` (Medien, nur wenn vorhanden). Zusatzfelder stehen damit im DOM nach der letzten Gruppe (Req 14.21); die Medienleiste links entsteht per CSS.
- Zusatzfelder = Einträge außerhalb der bekannten Felder (`name, producer, year, rating, country, origin, grape, type, quality, tasting_date, description, price, image, audio, video`) mit Wert, in der Reihenfolge ihres Auftretens (Req 14.21). Leere Felder (nicht vorhanden, `null`, leerer String bzw. Leerzeichen, leere Liste) und Gruppen ohne Feld entfallen samt Beschriftung und Überschrift (Req 14.19, 14.20). Der Name im Kopf bleibt immer.
- ✕-Button im Kopf als Flex-Element (nicht absolut), `type="button"`, `aria-label="Schließen"`, nativ per Enter und Leertaste bedienbar (Req 14.27, 14.60).
- Bild: `(error)` setzt `imageFailed`; `hasImage` und `hasMedia` berücksichtigen es, der Bildbereich entfällt, übrige Inhalte bleiben (Req 14.25). Medien: `<audio controls>` inline in der Medienleiste (Req 14.23). Video (Req 14.24) läuft nicht inline: Auf dem Bild liegt ein Button „▶ Video" (`data-field="video"`); ohne Foto dient das erste Videobild (`<video preload="metadata" muted>`) als Vorschau. Der Button öffnet ein modales `<dialog class="video-overlay">` über das ganze Fenster mit `<video controls autoplay>`; das video-Element existiert nur, solange das Overlay offen ist. Schließen per ✕, Klick auf den dunklen Rand oder Esc; Tastenereignisse im Overlay werden nicht an die globalen Kürzel weitergereicht (Esc schließt nur das Video, ←/→ wechseln nicht den Wein).
- Medien stoppen (Req 14.76, 14.77): `DestroyRef.onDestroy` pausiert alle `audio, video` im Host. Entfernte Medienelemente können im Browser weiterspielen; der Aufruf ist synchron und damit unter 500 ms. Ein Wechsel auf einen anderen Wein erzeugt eine neue Panel-Instanz, die alte wird zerstört.
- Keine Abhängigkeit zu Services; Position und Zustand bestimmen Grid und Liste.

## WineGrid

```typescript
export class WineGridComponent {
  readonly fs = inject(FilterService);
  readonly open = inject(OpenWineService);
  readonly visibleWines = this.fs.filteredWines;       // kein Slice, keine Paginierung
  readonly showBackButton = this.fs.hasActiveFilter;
  readonly cellOffset = computed<0 | 1>(() => (this.showBackButton() ? 1 : 0));
  readonly columnCount = signal(1);                    // Req 14.40: Fallback 1
  readonly openIndex = computed(() => { const w = this.open.wine(); return w ? this.visibleWines().indexOf(w) : -1; });
  readonly anchorIndex = computed(() =>
    this.openIndex() < 0 ? -1
      : panelAnchorIndex(this.openIndex(), this.columnCount(), this.cellOffset(), this.visibleWines().length));
  readonly cells = computed(() => buildGridCells(this.visibleWines(), this.anchorIndex(), this.open.wine()));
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
        [active]="open.isOpen(cell.wine)" [wineId]="open.idOf(cell.wine)" [panelId]="open.panelId(cell.wine)"
        (toggleDetail)="open.toggle($event)" (playDetail)="open.open($event)" />
    } @else {
      <app-wine-detail-panel [wine]="cell.wine" [panelId]="open.panelId(cell.wine)"
        [titleId]="open.titleId(cell.wine)" (close)="closePanel(cell.wine)" />
    }
  }
</div>
}
```

- `closePanel(w)`: `open.close()`, danach `afterNextRender` → `open.focusTrigger(w)` (Req 14.60).
- Messung der ColumnCount (Req 14.34, 14.35): Ein `effect` auf `viewChild('grid')` legt einen `ResizeObserver` an (Cleanup beim Wechsel/Zerstören; ohne `ResizeObserver` keine Messung). `measure()` sammelt die `offsetTop` aller direkten Kinder mit `data-cell` (Zurück-Button und Kacheln, nicht das Panel) und ruft `countColumns`. Ein zweiter `effect` misst nach dem nächsten Render, wenn sich Weinanzahl oder `cellOffset` ändern (bei nur einer gefüllten Reihe ist die Messung nur eine untere Schranke, und ein Filterwechsel ohne Breitenänderung löst keinen Observer-Callback aus). Das Signal wird nur bei geändertem Wert gesetzt.
- Die gemessene Spaltenzahl enthält die Zurück-Zelle (sie ist Rasterzelle); deshalb zählt `panelAnchorIndex` den `cellOffset` bei der Reihenzuordnung mit (Req 14.31, 14.36).
- Resize bei offenem Panel (Req 14.35): ResizeObserver-Callback → Signal → `cells` neu → das Panel wandert im selben Change-Detection-Lauf (weit unter 300 ms). Die Panel-Instanz bleibt erhalten, nur ihr DOM-Knoten wird verschoben.
- Scrollbar-Rückkopplung: Öffnet das Panel eine vertikale Scrollbar, ändert sich die Rasterbreite und damit evtl. die Spaltenzahl. `html { scrollbar-gutter: stable; }` in `styles.scss` vermeidet das.

## WineList / WineListItem

```html
@for (wine of visibleWines(); track wine) {
  <app-wine-list-item [wine]="wine" [active]="open.isOpen(wine)"
    [wineId]="open.idOf(wine)" [panelId]="open.panelId(wine)" (toggleDetail)="open.toggle($event)" />
  @if (open.isOpen(wine)) {
    <app-wine-detail-panel [wine]="wine" [panelId]="open.panelId(wine)"
      [titleId]="open.titleId(wine)" (close)="closePanel(wine)" />
  }
}
```

- `app-wine-list-item` und Panel sind Geschwister im Flex-Container (Req 14.41); die Reihenfolge der Items bleibt unverändert (Req 14.42). Die Liste braucht keine Zellfolge, weil kein Anker berechnet wird.
- Der Zurück-Button (`back-item`) bleibt erstes Element oberhalb der Items, auch bei offenem Panel (Req 13.5, 14.45).
- `WineListItemComponent`: Inputs `active`, `wineId`, `panelId`; Output `toggleDetail`. Am `button.list-item`: `[attr.aria-expanded]="active()"`, `[attr.aria-controls]="active() ? panelId() : null"`, `[attr.data-wine-id]="wineId()"`, Klasse `list-item--active` (Req 14.43, 14.44, 14.54 bis 14.56).
- Tastatur (Req 14.12, 14.14 bis 14.16): Der Listen-Button hat ausschließlich `(click)="toggleDetail.emit(wine())"`. Ein nativer `<button>` löst bei Enter und Leertaste selbst ein `click` aus; ein zusätzlicher `keydown.enter`-Handler würde einen Tastendruck doppelt verarbeiten (Enter öffnet per Keydown, das folgende `click` schließt wieder). Redundantes `tabindex="0" role="button"` entfällt.

## WineTile

Inputs `wine`, `showInfos`, `active`, `wineId`, `panelId`. Outputs `toggleDetail: Wine` und `playDetail: Wine`.

```typescript
readonly overlayVisible = computed(() => !this.active() && (this.showInfos() || this.localOverlay()));
readonly hasMedia = computed(() => isPresent(wine().audio) || isPresent(wine().video));
```

- Das Overlay der aktiven Kachel ist unterdrückt, auch bei InfoToggle, Hover und Tipp-Zustand (Req 14.50). Schließt das Panel, gilt wieder der aktuelle Zustand aus `showInfos` und `localOverlay`, der unberührt bleibt (Req 14.51, 14.75). Hover (`mouseenter/leave`) toggelt `localOverlay` nur bei `showInfos() === false`. Das Overlay ist ein festes Template mit `@if` je Feld: rating-circle, year, name, producer, grape, origin.
- `onTileClick()`: ist `active()` oder `overlayVisible()` wahr, wird `toggleDetail` emittiert; sonst zeigt der Erst-Tipp (bei `showInfos() === false`) das Overlay (Req 14.53, 12.7, 12.8).
- Tastatur (Req 14.12, 14.13, 14.15 bis 14.17): Die Kachel ist ein `div role="button"`; sie löst bei Enter und Leertaste kein `click` aus und braucht eigene Handler `(keydown.enter)` und `(keydown.space)` → `onTileKey`:

  ```typescript
  onTileKey(e: Event): void {
    if (e.target !== e.currentTarget) return;   // Taste kam von einem Kind (Play-Button)
    e.preventDefault();                         // Leertaste scrollt nicht
    if ((e as KeyboardEvent).repeat) return;    // gehaltene Taste schaltet nicht flackernd
    this.toggleDetail.emit(this.wine());        // direkt, ohne Erst-Tipp-Schritt
  }
  ```

  Der Erst-Tipp-Schritt bleibt in `onTileClick()` für Maus und Touch. Tastaturnutzer haben keinen Hover; zwei Enter-Drücke bis zum Öffnen wären sonst nötig. Genau ein Pfad pro Aktion: Ein `div` erzeugt aus Enter/Leertaste kein `click`; Mausklick feuert nur `onTileClick()`.
- Play-Button: Ein Keydown auf `button.play-btn` bubbelt in den Kachel-Handler; der Guard `target !== currentTarget` verhindert das. Enter/Leertaste auf dem Play-Button erzeugen nur das native `click` des Buttons; `onPlay(e)` ruft `stopPropagation` (kein `onTileClick`) und emittiert `playDetail` (Öffnen, Offenlassen oder Ersetzen; Req 14.9 bis 14.11).
- `div.tile`: `role="button"`, `tabindex="0"`, `aria-expanded`, `aria-controls` nur bei `active()`, `data-wine-id`, Klasse `tile--active`.

## App (Tastaturkürzel, Req 10)

`AppComponent` hat `(document:keydown)`. Gemeinsame Guards für `i`, `l`, `←`, `→`, `Escape`: `defaultPrevented`, Ctrl/Meta/Alt, editierbares Ziel (`INPUT|TEXTAREA|SELECT|contenteditable`; Req 10.4, 10.5). Zusätzlich werden `←`/`→` nicht abgefangen, wenn das Ziel ein `audio` oder `video` ist (nativer Vor-/Rücklauf).

| Taste | Verhalten |
|---|---|
| `→` / `←` | `nextWine(fs.filteredWines(), open.wine(), ±1)` → `open.open(...)`, `preventDefault`; Modulo-Wrap; geschlossen: erster bzw. letzter Wein; leere Folge: nichts (Req 10.6 bis 10.11, 10.17) |
| `Escape` | nur bei offenem Panel: `open.close()`, `afterNextRender` → `open.focusTrigger(w)`, `preventDefault` (Req 10.13) |
| `i` | InfoToggle umschalten, auch bei offenem Panel (Req 10.2, 10.14, A1) |
| `l` | Grid/Liste wechseln, auch bei offenem Panel; der OpenWine bleibt im Service, die neue Ansicht rendert das Panel an der passenden Stelle (Req 10.3, 10.15, A1, A2) |

Nach einem Wechsel per Pfeiltaste: `afterNextRender` → `scrollToWine(wine)` (Req 10.12): Auslöser über `[data-wine-id]`, Kopfhöhe als gemessene Höhe von `app-nav .navbar` (Fallback 0), Panel-Unterkante = Oberkante des Panels + `scrollHeight` von `.panel-inner` (Zielhöhe, unabhängig von der laufenden Animation; ohne Panel im DOM zählt nur die Kachel). `window.scrollBy({ top: delta, behavior })` mit `'auto'` bei ReducedMotion (`matchMedia`), sonst `'smooth'`; bei `delta === 0` kein Aufruf.

## Reine Funktionen und Datenmodelle

```typescript
type GridCell = { kind: 'tile'; wine: Wine } | { kind: 'panel'; wine: Wine };
type CellOffset = 0 | 1;

/** Index der letzten Kachel der Rasterreihe von `index`; Reihe = floor((index + cellOffset) / columnCount). */
export function panelAnchorIndex(index: number, columnCount: number, cellOffset: CellOffset, count: number): number {
  const cols = Number.isFinite(columnCount) && columnCount >= 1 ? Math.floor(columnCount) : 1;
  const row = Math.floor((index + cellOffset) / cols);
  const lastInRow = (row + 1) * cols - 1 - cellOffset;
  return Math.min(lastInRow, count - 1);
}

/** Kacheln in Eingabereihenfolge; genau ein Panel direkt nach `anchorIndex`, wenn 0 <= anchorIndex < n und `open` gesetzt. */
export function buildGridCells(wines: readonly Wine[], anchorIndex: number, open: Wine | null): GridCell[];

/** Spalten = Anzahl der Zellen ab Position 0 mit demselben `top` wie die erste; leer oder nicht bestimmbar → 1. */
export function countColumns(tops: readonly number[]): number;

/** Modulo-Umbruch; leer → null; current null oder nicht enthalten → dir=1 erster, dir=-1 letzter Eintrag. */
export function nextWine<T>(list: readonly T[], current: T | null, dir: 1 | -1): T | null;

/** Positiv = nach unten scrollen (Viewport-Pixel). */
export function scrollDelta(tileTop: number, panelBottom: number, viewportHeight: number, headerHeight: number): number {
  if (panelBottom - tileTop > viewportHeight - headerHeight) return tileTop - headerHeight; // passt nicht: Kachel unter den Header
  if (tileTop < headerHeight) return tileTop - headerHeight;
  if (panelBottom > viewportHeight) return panelBottom - viewportHeight;
  return 0;
}
```

`lastInRow ≥ index` gilt, weil `index + cellOffset ≤ (row + 1) * cols − 1`. Eingaben werden nie verändert; gleiche Eingaben liefern gleiche Ergebnisse (Req 15.12).

Zustands-Signale:

| Signal | Ort | Inhalt |
|---|---|---|
| `wine` | `OpenWineService` | OpenWine oder `null` |
| `columnCount` | `WineGridComponent` | gemessene Spalten, Default 1 |
| `localOverlay` | `WineTileComponent` | nur lokal, unverändert durch das Panel |
| `imageFailed`, `opening` | `WineDetailPanelComponent` | Bild nicht ladbar; Öffnungsanimation läuft |
| `fs.filteredWines`, `fs.viewMode`, `fs.infoToggleActive`, `fs.hasActiveFilter` | FilterService (shared-api) | Weinfolge und Ansicht |

Abgeleitet (computed): `openIndex`, `anchorIndex`, `cells`, `cellOffset`, `overlayVisible`.

## Track-Strategie

```typescript
cellKey = (c: GridCell) => c.kind === 'tile' ? c.wine : `panel:${open.idOf(c.wine)}`;
```

- Kacheln: Schlüssel ist das Wein-Objekt, unabhängig vom Index. Ein Schlüssel aus Name und Index würde beim Einfügen des Panels alle folgenden Kacheln neu erzeugen und Doppelnamen vermischen.
- Panel: Schlüssel je Wein. Beim Wechsel zu einem anderen Wein entsteht eine neue Instanz, die alte wird zerstört (Medien pausieren). Bei Resize bleibt der Schlüssel gleich, Angular verschiebt den DOM-Knoten.
- Bei gleichem Schlüssel verschiebt oder belässt Angular DOM-Knoten; die `<img>`-Elemente der Kacheln werden weder zerstört noch neu angelegt, es entstehen keine neuen Bildanfragen (Req 14.74, 14.78). Dasselbe gilt in der Liste (`track wine`).
- Wein-Objekte sind eindeutig (aus `JSON.parse`), Duplikate nach Name sind unproblematisch (Req 14.8).

## CSS und Layout

Grid-Zelle:

```scss
.wine-grid > app-wine-detail-panel { grid-column: 1 / -1; }
```

Keine Kachel wird auf volle Breite gezogen, kein `grid-auto-flow: dense`. Das Panel belegt eine eigene Rasterzeile; die letzte Zeile der Reihe bleibt unvollständig, davor entstehen keine Lücken (Req 14.38, 14.39).

Panel-Hülle und Animation (reines CSS, kein `@angular/animations`):

```scss
:host { display: block; }
.panel { display: grid; grid-template-rows: 1fr; width: 100%;
  background: var(--color-background-surface); border-radius: var(--radius-input); box-shadow: var(--box-shadow-subtle);
  &.opening { animation: panel-open 200ms ease-out; } }
.panel-inner { min-height: 0; overflow: hidden; padding: 1rem 1.25rem 1.25rem; }
@keyframes panel-open { from { grid-template-rows: 0fr; opacity: 0; } to { grid-template-rows: 1fr; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .panel.opening { animation: none; } }
```

- Öffnen: 200 ms (Req 14.69). Die Klasse `opening` steht beim Erzeugen und wird bei `animationend` entfernt, sodass ein verschobenes Panel (Resize) keine zweite Öffnungsanimation abspielt.
- Schließen: Das Panel wird im selben Change-Detection-Lauf entfernt (0 ms Startverzögerung, Endzustand sofort; Req 14.70). Es gibt keine Zuklapp-Animation. Das vermeidet Zwischenzustände; erneutes Umschalten während der Öffnung zerstört die Instanz, ohne dass eine Animation zurückgespielt werden muss (Req 14.72).
- ReducedMotion: eine Media-Query statt JS; gilt live, auch bei Umschalten zur Laufzeit (Req 14.62, 14.71, 14.73).
- Ohne Unterstützung für die Animation von `grid-template-rows` erscheint das Panel ohne Höhenanimation, nur mit Opacity-Fade.

Übergänge (Dez 2026): Das Panel hat in Grid (`cellKey`) und Liste (`rowKey`, Zeilen aus `rows()` mit dem Panel nach dem OpenWine) den festen Track-Schlüssel `'panel'`. Beim Weiterschalten auf einen anderen Wein bleibt es dieselbe Instanz und wird nur verschoben; ein `effect` auf `wine()` misst vor dem Neuzeichnen die alte Höhe und animiert danach per Web Animations API nur von der alten auf die neue Höhe (260 ms), setzt `imageFailed` zurück, schließt ein offenes Video-Overlay und scrollt wie beim Öffnen. Das alte Bild liegt als `img.d-image-prev` mittig über dem neuen und blendet aus (320 ms), sobald das neue geladen ist. Die volle Öffnungsanimation (`opening`) läuft nur, wenn vorher kein Panel offen war. Schließen: `(animate.leave)="collapsePanel($event)"` klappt die volle Höhe in 220 ms zu und blendet aus. Bei `prefers-reduced-motion` oder ohne `Element.animate` entfallen Höhenanimation, Überblendung und Zuklappen.

Innenlayout (Variante „Medienleiste", Dez 2026): `.panel-inner` ist ein Raster, `.panel-body` hat `display: contents`. Mit Medien (`.has-media`) ab `min-width: 720px` steht `.col-media` als 240 px breite Leiste links über die volle Panelhöhe (Bereiche `media head` / `media body`), darunter einspaltig mit der Leiste als Band zwischen Kopf und Text. Die Leiste hat einen dezenten Verlauf je Weintyp: `data-tone` am Panel aus `wineTone(type)` (`red`, `white`, `rose`, `sparkling`, `sweet`, sonst `neutral`), dieselbe Tonfarbe rahmt das Beschreibungszitat. `.col-text` verteilt die Gruppen per `repeat(auto-fill, minmax(230px, 1fr))` auf mehrere Spalten; Zitat und Zusatzfelder laufen über alle Spalten. Dadurch wächst die Leiste mit dem Text, und unter kurzem Text bleibt keine Weißfläche. Ab 1000 px wird die Leiste 320 px breit und das Bild bis 400 px hoch. Blätter-Buttons ‹ › (`nav.panel-nav`, Outputs `prev`/`next`, verdrahtet auf `OpenWineService.step(±1)`, dieselbe Logik wie ←/→) erscheinen nur unter 720 px oder auf Touch-Geräten (`hover: none` und `pointer: coarse`): mit Medien links und rechts über der Medienleiste, sonst als Zeile über dem Kopf. Bild: `max-width: 100%; max-height: min(280px, 100dvh)` (mobil 220 px, ab 1000 px 400 px), `width: auto; height: auto; object-fit: contain` (Req 14.26). Das Panel nutzt 100 % der Breite von Grid bzw. Liste ohne `max-width` (Req 14.28).

ActiveMark (Req 14.43, 14.47 bis 14.49), Innenrahmen ohne Layoutverschiebung:

```scss
// wine-tile.scss
.tile--active::after { content: ''; position: absolute; inset: 0; z-index: 3; pointer-events: none;
  border-radius: inherit; box-shadow: inset 0 0 0 3px var(--color-active); }
// wine-list-item.scss
.list-item--active { box-shadow: inset 0 0 0 3px var(--color-active); }
```

Ein Pseudo-Element liegt über dem Cover-Bild (ein Inset-Schatten am `.tile` selbst würde vom Kindelement verdeckt). Der Rahmen belegt keinen Platz; er fängt keine Klicks ab. Kein Pfeil, kein Verbindungselement.

Fokusindikator (Req 14.63), additiv zu den vorhandenen Fokusstilen:

```scss
.tile:focus-visible       { outline: 3px solid var(--color-focus-ring, #fff); outline-offset: -6px; }
.list-item:focus-visible  { outline: 3px solid var(--color-focus-ring, #fff); outline-offset: -6px; }
```

Der Ring liegt innerhalb der Border-Box (negativer Offset), wird also weder vom `overflow: hidden` der Kachel noch von einem Vorfahren abgeschnitten. Er liegt 6 px eingerückt und überlagert den äußeren 3-px-Innenrahmen der ActiveMark nicht; ein aktiver und fokussierter Eintrag zeigt beide. `--color-focus-ring` ist nicht definiert, es gilt der Fallback `#fff`; ein Kontrast-Rand für helle Cover wird bei Bedarf ergänzt.

Scroll-Versatz: Nur die `.navbar` ist sticky; `scrollDelta` verwendet die gemessene Navbar-Höhe (kein fester Pixelwert). Passt Kachel plus Panel nicht unter den Header in den Viewport, liegt die Kachel direkt unter dem Header und das Panel läuft nach unten über; vollständige Sichtbarkeit beider ist dann nicht möglich, der Header verdeckt aber nie die Kachel oder den Panel-Kopf.

## Fokuskonzept

- Fokus beim Öffnen: bleibt auf dem Auslöser; kein Fokus-Trap, keine Verschiebung in das Panel (Req 14.58). Bei Pfeiltasten-Navigation bleibt der Fokus unverändert; `Escape` setzt ihn auf den Button des aktuell geöffneten Weins (Req 10.13).
- ✕ (Maus, Touch, Enter, Leertaste): `close` → `closePanel(wine)` → `open.close()` und `afterNextRender` → `open.focusTrigger(wine)` (Req 14.60).
- Fehlt der Auslöser (Filteränderung): Fokus-Fallback des Service (Req 14.61).
- Fokus in einem Eingabefeld unterdrückt die Kürzel (Req 10.4).

## Barrierefreiheit (Req 14.F)

| Element | Attribute |
|---|---|
| Auslöser (Kachel `div.tile`, Listen-Button) | `aria-expanded="true|false"` immer gesetzt, `aria-controls="wine-panel-N"` nur bei offenem Panel, `data-wine-id` |
| Panel | `role="region"`, `id="wine-panel-N"`, `aria-labelledby="wine-panel-N-title"` (zeigt auf das `h2` mit dem Weinnamen) |
| ✕ | `button type="button"`, `aria-label="Schließen"` |

`aria-controls` zeigt nie auf eine nicht vorhandene ID (Req 14.56). Die IDs sind über den Zähler `idOf` seitenweit eindeutig.

Tab-Reihenfolge (Req 14.59, 14.63, 14.64):
- Kacheln (`tabindex="0"`) und Listen-Buttons sind in DOM-Reihenfolge per Tab erreichbar.
- Liste: Das Panel folgt im DOM direkt auf den Auslöser; Tab führt vom Auslöser in das Panel (✕, dann Medien-Steuerelemente), danach zum nächsten Eintrag.
- Grid: Das Panel steht im DOM nach der letzten Kachel der Rasterreihe. Nach dem Auslöser tabbt man zunächst durch die übrigen Kacheln dieser Reihe (bis zu `columnCount − 1`), bevor das Panel erreicht wird. Das ist eine bewusste Konsequenz der Platzierung (visuelle gleich DOM-Reihenfolge, kein `tabindex` > 0, keine Umsortierung).
- Bewusst nicht umgesetzte Alternativen: Fokus beim Öffnen ins Panel verschieben (widerspricht Req 14.58 und dem Schließen per wiederholtem Enter); Skip-Link „Zum Detailbereich"; Panel im DOM direkt nach dem Auslöser einhängen und per CSS `order` ans Reihenende setzen (entkoppelt Tab- und Sichtreihenfolge). Schnelle Wege bleiben `Escape` und `←`/`→`.

## Build

Befehl und Dist-Pfad siehe oben (Deploy-seitige Sicht: Vertrag build-output, Pflege durch deploy-ftp-Domäne). Weinliste-Build ist unabhängig vom Import-Skript, ohne `prebuild`.

## Correctness Properties

Tag-Format: `// Feature: weinliste, Property N: <text>`. Mindestens 100 Iterationen (fast-check). Properties 10, 11, 14 prüfen `applyFiltersAndSort` aus shared-api (reine Funktion, kein DOM); 12, 13, 15, 16 sowie 22 bis 28 teils via TestBed, teils auf reinen Funktionen bzw. dem Service.

### Property 10: Freitextsuche: Vollständigkeit und Korrektheit
Jeder Treffer enthält den Suchbegriff (case-insensitiv) in mindestens einem `text-search`-Feld; kein Nicht-Treffer erscheint. *Validates: Req 9.2*

### Property 11: Kombinierte Filter: AND-Logik
Jeder Wein der gefilterten Ausgabe erfüllt alle aktiven Kriterien (dropdowns, multiSelects, year/rating/tastingDate-Grenzen); AND zwischen Feldern, OR innerhalb eines Multiselect-Feldes. *Validates: Req 9.13*

### Property 12: InfoToggle wirkt auf alle Kacheln
`infoToggleActive === true` und `active === false` ⇒ `overlayVisible` jeder Kachel `true`, unabhängig von `localOverlay`. Für die aktive Kachel gilt Property 27. *Validates: Req 9.17*

### Property 13: InfoToggle-Roundtrip
Aktivieren, dann Deaktivieren: `overlayVisible` hängt bei nicht aktiver Kachel wieder nur von `localOverlay` ab. *Validates: Req 9.18*

### Property 14: Reihenfolge nach Filterung erhalten
Die Reihenfolge in `visibleWines` entspricht exakt `filteredWines`. *Validates: Req 11.1*

### Property 15: WineTileOverlay: Datenvollständigkeit
Das Overlay zeigt alle vorhandenen (nicht-null) Overlay-Felder (Name, Jahr, Region, Typ, Weingut, Rating, Rebsorte). *Validates: Req 12.4*

### Property 16: WineDetailPanel: Feldvollständigkeit
Das Panel zeigt alle im Objekt vorhandenen Felder, auch unbekannte Zusatzfelder. Property 28 erweitert diese Prüfung um leere Felder, leere Gruppen und die Reihenfolge der Zusatzfelder. *Validates: Req 14.18, 14.21*

Property 19 (UserPreferences Cookie-Roundtrip) ist im Vertrag shared-api definiert; weinliste prüft die Cookie-Initialisierung (Req 19) in seinen Unit-Tests.

### Property 20: panelAnchorIndex liegt in der Reihe der gewählten Kachel
*For any* `count` in 1..500, `columnCount` in 1..12, `cellOffset` in {0, 1} und `index` in 0..count−1 gilt für `a = panelAnchorIndex(index, columnCount, cellOffset, count)`: `a` ist ganzzahlig, `index ≤ a ≤ count − 1`, `floor((a + cellOffset) / columnCount) == floor((index + cellOffset) / columnCount)`, und `a` ist entweder letzte Kachel der Reihe (`(a + cellOffset + 1) % columnCount == 0`) oder letzte Kachel der Weinfolge (`a == count − 1`). *Validates: Req 14.30 bis 14.33, 15.13*

### Property 21: Das Einfügen des Panels erhält die Kachelreihenfolge
*For any* Weinfolge der Länge 0..500, jeden `anchorIndex` in 0..n−1 (oder −1) und jedes `open`: Die Kacheln in `buildGridCells(...)` sind genau die Eingabeweine in Eingabereihenfolge, jeweils einmal; die Folge enthält genau ein Panel, wenn `anchorIndex` im Bereich liegt und `open` gesetzt ist, sonst keines; das Panel folgt unmittelbar auf die Kachel mit Index `anchorIndex`; die Eingabe bleibt unverändert; gleiche Eingaben liefern gleiche Ausgaben. *Validates: Req 14.30, 14.37, 14.39, 14.74, 15.12, 15.14*

### Property 22: Höchstens ein offenes Panel und höchstens eine ActiveMark
*For any* Folge von Aktionen `toggle(w)`, `open(w)`, `close()` auf einer Weinfolge (auch mit Weinen gleichen Namens) gilt nach jeder Aktion: höchstens ein OpenWine; `isOpen(x)` genau dann, wenn `x` das Objekt des OpenWine ist; die Zahl der aktiven Marker ist 1 bei offenem und 0 bei geschlossenem Panel; `toggle(w)` auf den OpenWine schließt; `toggle(w)` oder `open(w)` auf einen anderen Wein ersetzt den OpenWine durch `w`. *Validates: Req 14.1 bis 14.3, 14.5, 14.8, 14.43, 14.44, 14.52, 14.48*

### Property 23: Filter-Schließregel
*For any* Weinfolge `before`, OpenWine `o` (oder keiner) und neue Weinfolge `after` (anderer Filter oder andere Sortierung derselben Datenmenge): nach der Änderung ist das Panel offen genau dann, wenn `o` gesetzt war und in `after` enthalten ist; ist es offen, bleibt `o` derselbe OpenWine und sein Index ist `after.indexOf(o)`; war kein Panel offen, ist danach keines offen. *Validates: Req 14.46, 14.65, 14.66, 14.68*

### Property 24: Pfeilnavigation mit Umbruch
*For any* nichtleere Liste der Länge n und jeden aktuellen Wein `c` (aus der Liste oder `null`): `nextWine(list, c, +1)` ist `list[(i + 1) % n]` für `c = list[i]`, sonst `list[0]`; `nextWine(list, c, −1)` ist `list[(i − 1 + n) % n]`, sonst `list[n − 1]`; für leere Listen ist das Ergebnis `null`; `n` Schritte `+1` führen zum Ausgangswein zurück. *Validates: Req 10.6 bis 10.11*

### Property 25: Scrollen verdeckt nichts unter dem Header
*For any* `tileTop`, `panelBottom ≥ tileTop`, `viewportHeight > headerHeight ≥ 0`: Nach Anwendung von `delta = scrollDelta(...)` gilt `tileTop − delta ≥ headerHeight`; passt der Bereich (`panelBottom − tileTop ≤ viewportHeight − headerHeight`), gilt zusätzlich `panelBottom − delta ≤ viewportHeight`; passt er nicht, gilt `tileTop − delta == headerHeight`; ist der Bereich bereits sichtbar, ist `delta == 0`. *Validates: Req 10.12*

### Property 26: Spaltenzählung ist robust
*For any* Liste von `offsetTop`-Werten: `countColumns(tops) ≥ 1`; bei leerer Liste ist das Ergebnis 1; für `k` gleiche Werte gefolgt von einem größeren Wert ist das Ergebnis `k`; das Ergebnis ist höchstens `tops.length`. *Validates: Req 14.34, 14.40*

### Property 27: Overlay der aktiven Kachel ist unterdrückt
*For any* Kombination aus `active`, `showInfos` und `localOverlay` gilt `overlayVisible == (!active && (showInfos || localOverlay))`; bei `active == true` ist das Overlay nie sichtbar, und nach `active → false` hängt es wieder nur von `showInfos` und `localOverlay` ab. *Validates: Req 14.50, 14.51, 14.75*

### Property 28: Panel-Inhalt zeigt genau die gesetzten Felder
*For any* Wein mit beliebigen gesetzten und leeren (null, `''`, Leerzeichen, `[]`) bekannten Feldern und beliebigen Zusatzfeldern: Jedes gesetzte Feld erscheint im DOM, kein leeres Feld und keine zugehörige Beschriftung erscheint, eine Gruppe ohne gesetztes Feld erscheint nicht (auch nicht ihre Überschrift), Zusatzfelder erscheinen nach der letzten Gruppe in der Reihenfolge ihres Auftretens. *Validates: Req 14.18 bis 14.21*

## Error Handling

| Szenario | Verhalten |
|---|---|
| `wines.json` nicht erreichbar | `loadState = 'error'`, Fehlermeldung im Hauptbereich |
| Wein ohne `image` | PlaceholderIcon in WineTileCover |
| Leere Filterergebnisse | Hinweis „Keine Weine gefunden" in Grid/List; `←`/`→` tun nichts, kein Fehler (Req 10.17); ein offener Wein schließt per Filterregel |
| Unbekannte Felder | durchgereicht (`[key: string]: unknown`), im Panel als Zusatzfelder |
| ColumnCount nicht messbar oder < 1 (`tops` leer, jsdom ohne Layout, Grid noch nicht gerendert, kein `ResizeObserver`) | `countColumns` liefert 1; Panel steht direkt nach der gewählten Kachel (Req 14.40) |
| Letzte Reihe unvollständig | `Math.min(lastInRow, count - 1)`, Panel nach der letzten Kachel (Req 14.33) |
| Zurück-Button vorhanden | `cellOffset = 1`, Zelle zählt in Reihe 0 (Req 14.36) |
| Resize / Rotation bei offenem Panel | ResizeObserver → neue `columnCount` → Panel wandert, OpenWine bleibt (Req 14.35) |
| Filter/Sortierung ändert die Menge | OpenWine fehlt: Panel schließt; sonst bleibt es und folgt der neuen Position (Req 14.65, 14.66) |
| Ansichtswechsel Grid ↔ Liste | OpenWine bleibt im Service, Panel in neuer Ansicht (Req 10.15) |
| Doppelnamen | Identität über Objekt und `idOf`; getrennte Panels (Req 14.8) |
| Panel höher als Viewport | Kachel unter den Header, Rest per Seitenscroll erreichbar |
| Bild nicht ladbar | Bildbereich entfällt, Rest unverändert (Req 14.25) |
| Wein ohne jegliche Zusatzdaten | Gruppen und Beschriftungen entfallen (Req 14.19, 14.20); Name im Kopf bleibt immer |
| Audio/Video läuft beim Wechsel/Schließen | Panel-Destroy ruft `pause()` (Req 14.76, 14.77) |
| Wiederholter Klick während Öffnungsanimation | Instanz wird entfernt/ersetzt, kein Zwischenzustand (Req 14.72) |
| Auslöser beim Schließen nicht mehr im DOM | Fokus-Fallback `focusTrigger(null)` (Req 14.61) |
| `Escape` mit Fokus in Audio/Video | schließt das Panel; `←`/`→` werden dort nicht abgefangen |

## Testing Strategy

vitest + jsdom + fast-check (`ng test`). Die Weinliste wird isoliert gebaut und getestet, ohne Änderung an shared (Req 15.17); ein fehlgeschlagener Test beendet die Suite mit Exit-Code ungleich 0 (Req 15.18).

Property-Tests: fast-check, jede Property durch genau einen Test mit mindestens 100 Durchläufen (`numRuns: 100`) und Tag `// Feature: weinliste, Property N: <Titel>`.

| Property | Datei | Ziel |
|---|---|---|
| 10, 11, 14 | shared-nahe Filtertests | `applyFiltersAndSort` |
| 12, 13, 27 | `components/wine-tile/wine-tile.spec.ts` | TestBed |
| 15 | `components/wine-tile/wine-tile-overlay/wine-tile-overlay.spec.ts` | TestBed |
| 16, 28 | `components/wine-detail-panel/wine-detail-panel.spec.ts` | TestBed |
| 20, 21, 26 | `util/panel-position.spec.ts` | reine Funktionen, kein DOM |
| 24, 25 | `util/wine-nav.spec.ts` | reine Funktionen |
| 22, 23 | `services/open-wine.service.spec.ts` | Service mit `FilterService`-Mock (Signal `filteredWines`) |

Property-Based Testing greift nur für reine Funktionen, Zustandsübergänge und Inhaltsregeln. Layout, Animation und ReducedMotion (Req 14.26, 14.28, 14.62, 14.69 bis 14.73) sind in jsdom nicht messbar und werden nur auf Klassen und Attribute geprüft (z. B. `opening`); die visuelle Wirkung gehört in die manuelle Browserprüfung (siehe „Geprüft und ungeprüft").

### Komponententests (Req 15.15, 15.16)

Jeweils mindestens ein Testfall:

- WineDataService (HTTP-States, paralleles Laden), Nav (Logo-Klick), ControlsRow (Katalog, Mehr-Filter, removeFilter), FilterField, SortButton (5 Optionen), WineTile (Overlay-Toggle, Play-Button), WineGrid/WineList (alle Weine, Zurück-Button), Cookie-Initialisierung.
- ARIA: `aria-expanded` true/false, `aria-controls` zeigt auf die `id` des Panels (nur bei offenem Panel, sonst Attribut fehlt), `role="region"`, `aria-labelledby` verweist auf ein vorhandenes Element (Grid, Liste).
- Toggle: Öffnen, erneuter Klick schließt, anderer Klick ersetzt, genau ein Panel im DOM; Play-Button öffnet, lässt offen, ersetzt (Req 14.9 bis 14.11).
- Escape und ✕: Panel weg, `document.activeElement` ist der Auslöser (`[data-wine-id]`); Fallback-Fokus, wenn der Auslöser nicht mehr existiert.
- ActiveMark: Klasse `tile--active` / `list-item--active` genau einmal, Overlay der aktiven Kachel ausgeblendet.
- Tastatur-Toggle Kachel: `keydown` Enter auf `.tile` emittiert `toggleDetail` genau einmal; ein zweites Enter bei bleibendem Fokus (mit `active = true`) emittiert erneut genau einmal. Leertaste (`key: ' '`) emittiert genau einmal und `defaultPrevented === true`. Enter/Leertaste auf `.play-btn` emittieren kein `toggleDetail`; ein `click` auf `.play-btn` emittiert nur `playDetail`. `repeat: true` emittiert nichts.
- Tastatur-Toggle Listen-Button: Ein `click` auf `button.list-item` emittiert `toggleDetail` genau einmal. jsdom erzeugt bei Enter/Leertaste kein `click`; geprüft werden der Klick-Pfad und die Struktur (Element ist ein `<button>`, `debugElement.listeners` enthält keinen `keydown`-Handler). Echtes Enter/Leertaste gehört in die manuelle Browserprüfung.
- Tab-Reihenfolge im DOM: Im Grid steht das Panel direkt nach der letzten Kachel der Reihe, in der Liste ist es `nextElementSibling` des Auslöser-Items; der ✕-Button ist ein fokussierbarer `button`, kein Element im Panel trägt negatives `tabindex`. Tab selbst wird in jsdom nicht simuliert.
- Fokusindikator: `.tile` und `.list-item` tragen kein `outline: none`; Computed-Style-Tests sind in jsdom nicht belastbar, die Sichtbarkeit des Rings wird manuell geprüft.
- App-Ebene (`app.spec.ts`): Kürzel `i`/`l` (auch bei offenem Panel; `l` behält den OpenWine), `←`/`→` mit Modulo-Wrap, geschlossen → erster/letzter Wein, leere Weinfolge ohne Fehler, `Escape` schließt und fokussiert den Auslöser, Guards (editierbares Ziel, Modifier, Audio/Video-Ziel).
- Resize: `ResizeObserver` per `vi.stubGlobal` gestubbt, `offsetTop` der `[data-cell]`-Elemente per `Object.defineProperty` gesetzt, Callback auslösen → Panel in der erwarteten Zeile, OpenWine unverändert.
- Instanzidentität: `app-wine-tile`-Elemente und Zahl der `<img>` bleiben beim Öffnen, Schließen und Anker-Wechsel identisch (`toBe`).
- Filteränderung: ohne OpenWine bleibt alles geschlossen, mit OpenWine bleibt es offen bzw. schließt, wenn der Wein fehlt.
- Medien: `HTMLMediaElement.prototype.pause` gestubbt (jsdom implementiert es nicht), Panel zerstören bzw. Wein wechseln → `pause` aufgerufen.
- Listenansicht: Panel ist unmittelbar folgendes Geschwister des `app-wine-list-item`, Reihenfolge und Anzahl der Items unverändert, Zurück-Button bleibt erstes Element, genau eine ActiveMark.
- Doppelnamen: zwei Weine gleichen Namens, nur der gewählte ist aktiv.
- Scroll: `window.scrollBy` gestubbt; nach Pfeiltaste wird mit dem Ergebnis von `scrollDelta` aufgerufen, `behavior: 'auto'` bei gemocktem `matchMedia('(prefers-reduced-motion: reduce)')`.
- Contract-Fixture: `frontend/projects/weinliste/src/app/services/contract-fixture.spec.ts` (`fixtures/export/wines.json`).

Komponenten-Specs für die Detailanzeige: `wine-detail-panel.spec.ts` (close-Output, `extraEntries`, Property 16, `role="region"`, `aria-labelledby`, fokussierbares ✕), `wine-grid.spec.ts`, `wine-list.spec.ts`, `wine-list-item.spec.ts`, `wine-tile.spec.ts`, `app.spec.ts` und `services/open-wine.service.spec.ts`. Optionale, noch nicht umgesetzte Tests sind in „Geprüft und ungeprüft" vermerkt.
