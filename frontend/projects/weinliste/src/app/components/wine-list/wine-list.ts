import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { FilterService, Wine } from '@weinsprechstunde/shared';
import { OpenWineService } from '../../services/open-wine.service';
import { WineDetailPanelComponent, collapsePanel } from '../wine-detail-panel/wine-detail-panel';
import { WineListItemComponent } from './wine-list-item/wine-list-item';

type ListRow = { kind: 'item' | 'panel'; wine: Wine };

@Component({
  selector: 'app-wine-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WineListItemComponent, WineDetailPanelComponent],
  templateUrl: './wine-list.html',
  styleUrl: './wine-list.scss',
})
export class WineListComponent {
  private readonly router = inject(Router);
  readonly fs = inject(FilterService);
  readonly open = inject(OpenWineService);
  private readonly injector = inject(Injector);

  // Alle Daten sind bereits vollständig geladen – keine Paginierung nötig.
  readonly visibleWines = this.fs.filteredWines;
  readonly showBackButton = this.fs.hasActiveFilter;
  readonly isEmpty = computed(() => this.visibleWines().length === 0);

  /** Einträge mit dem Panel direkt nach dem geöffneten Wein. */
  readonly rows = computed<ListRow[]>(() => {
    const open = this.open.wine();
    return this.visibleWines().flatMap((wine): ListRow[] =>
      wine === open ? [{ kind: 'item', wine }, { kind: 'panel', wine }] : [{ kind: 'item', wine }],
    );
  });
  /** Fester Schlüssel für das Panel: beim Weiterschalten bleibt es dieselbe Instanz. */
  rowKey = (r: ListRow): Wine | string => (r.kind === 'item' ? r.wine : 'panel');
  readonly collapsePanel = collapsePanel;

  closePanel(w: Wine): void {
    this.open.close();
    afterNextRender(() => this.open.focusTrigger(w), { injector: this.injector });
  }

  goBack(): void {
    this.fs.clearAllFilters();
    this.router.navigate(['/']);
  }
}
