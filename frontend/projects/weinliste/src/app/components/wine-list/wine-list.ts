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
import { WineDetailPanelComponent } from '../wine-detail-panel/wine-detail-panel';
import { WineListItemComponent } from './wine-list-item/wine-list-item';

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

  closePanel(w: Wine): void {
    this.open.close();
    afterNextRender(() => this.open.focusTrigger(w), { injector: this.injector });
  }

  goBack(): void {
    this.fs.clearAllFilters();
    this.router.navigate(['/']);
  }
}
