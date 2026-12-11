import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { FilterService, Wine } from '@weinsprechstunde/shared';
import { OpenWineService } from '../../services/open-wine.service';
import {
  CellOffset,
  GridCell,
  buildGridCells,
  countColumns,
  panelAnchorIndex,
} from '../../util/panel-position';
import { WineDetailPanelComponent, collapsePanel } from '../wine-detail-panel/wine-detail-panel';
import { WineTileComponent } from '../wine-tile/wine-tile';

@Component({
  selector: 'app-wine-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WineTileComponent, WineDetailPanelComponent],
  templateUrl: './wine-grid.html',
  styleUrl: './wine-grid.scss',
})
export class WineGridComponent {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  readonly fs = inject(FilterService);
  readonly open = inject(OpenWineService);

  // Alle Daten sind bereits vollständig geladen – keine Paginierung nötig.
  readonly visibleWines = this.fs.filteredWines;
  readonly showBackButton = this.fs.hasActiveFilter;
  readonly isEmpty = computed(() => this.visibleWines().length === 0);

  /** Zellen vor der ersten Kachel (Zurück-Button zählt als Rasterzelle). */
  readonly cellOffset = computed<CellOffset>(() => (this.showBackButton() ? 1 : 0));
  /** Gemessene Spaltenzahl; Fallback 1. */
  readonly columnCount = signal(1);

  readonly openIndex = computed(() => {
    const w = this.open.wine();
    return w ? this.visibleWines().indexOf(w) : -1;
  });
  readonly anchorIndex = computed(() => {
    const i = this.openIndex();
    return i < 0
      ? -1
      : panelAnchorIndex(i, this.columnCount(), this.cellOffset(), this.visibleWines().length);
  });
  readonly cells = computed(() =>
    buildGridCells(this.visibleWines(), this.anchorIndex(), this.open.wine()),
  );

  private readonly gridEl = viewChild<ElementRef<HTMLElement>>('grid');

  constructor() {
    // ResizeObserver am Raster (Cleanup beim Wechsel/Zerstören).
    effect((onCleanup) => {
      const el = this.gridEl()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(() => this.measure());
      ro.observe(el);
      onCleanup(() => ro.disconnect());
    });

    // Neu messen, wenn sich Weinanzahl oder Zellversatz ändern.
    effect(() => {
      this.visibleWines().length;
      this.cellOffset();
      this.gridEl();
      afterNextRender(() => this.measure(), { injector: this.injector });
    });
  }

  /**
   * Das Panel hat einen festen Schlüssel: Beim Weiterschalten bleibt es dieselbe Instanz
   * (nur verschoben), sodass nur der Höhenunterschied animiert wird.
   */
  cellKey = (c: GridCell): Wine | string => (c.kind === 'tile' ? c.wine : 'panel');
  readonly collapsePanel = collapsePanel;

  /** Spalten aus dem tatsächlichen Layout: Zellen (ohne Panel) mit gleichem Versatz wie die erste. */
  measure(): void {
    const el = this.gridEl()?.nativeElement;
    if (!el) return;
    const tops = Array.from(el.children)
      .filter((c) => c.hasAttribute('data-cell'))
      .map((c) => (c as HTMLElement).offsetTop);
    const n = countColumns(tops);
    if (n !== this.columnCount()) this.columnCount.set(n);
  }

  closePanel(w: Wine): void {
    this.open.close();
    afterNextRender(() => this.open.focusTrigger(w), { injector: this.injector });
  }

  goBack(): void {
    this.fs.clearAllFilters();
    this.router.navigate(['/']);
  }
}
