import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnInit,
  afterNextRender,
  inject,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FilterService, Wine } from '@weinsprechstunde/shared';
import { WineDataService } from './services/wine-data.service';
import { OpenWineService } from './services/open-wine.service';
import { NavComponent } from './components/nav/nav';
import { nextWine, scrollDelta } from './util/wine-nav';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NavComponent, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
})
export class App implements OnInit {
  readonly dataService = inject(WineDataService);
  readonly open = inject(OpenWineService);
  private readonly fs = inject(FilterService);
  private readonly injector = inject(Injector);

  ngOnInit(): void {
    this.dataService.loadAll();
  }

  /**
   * Globale Tastaturkürzel:
   *   i → Info-Overlay auf allen Kacheln umschalten
   *   l → zwischen Kachel- und Listenansicht wechseln (OpenWine bleibt)
   *   → → Panel des nächsten Weins öffnen (geschlossen: erster Wein)
   *   ← → Panel des vorherigen Weins öffnen (geschlossen: letzter Wein)
   *   Esc → geöffnetes WineDetailPanel schließen, Fokus zurück auf den Auslöser
   * Ignoriert Eingaben in Formularfeldern sowie Modifier-Kombinationen
   * (z. B. Cmd+L für die Adresszeile). ←/→ werden zusätzlich nicht abgefangen,
   * wenn das Ziel ein audio- oder video-Element ist (Spulen).
   */
  onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.isEditableTarget(event.target)) return;

    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowLeft': {
        if (this.isMediaTarget(event.target)) return;
        const next = nextWine(
          this.fs.filteredWines(),
          this.open.wine(),
          event.key === 'ArrowRight' ? 1 : -1,
        );
        if (next) {
          this.open.open(next);
          event.preventDefault();
          afterNextRender(() => this.scrollToWine(next), { injector: this.injector });
        }
        return;
      }
      case 'Escape': {
        const w = this.open.wine();
        if (w) {
          this.open.close();
          afterNextRender(() => this.open.focusTrigger(w), { injector: this.injector });
          event.preventDefault();
        }
        return;
      }
    }

    switch (event.key.toLowerCase()) {
      case 'i':
        this.fs.infoToggleActive.update((v) => !v);
        event.preventDefault();
        break;
      case 'l':
        this.fs.setViewMode(this.fs.viewMode() === 'grid' ? 'list' : 'grid');
        event.preventDefault();
        break;
    }
  }

  /**
   * Scrollt Kachel/Eintrag und Panel unter die sticky Navbar bzw. in den Viewport.
   * Panel-Unterkante = Oberkante + scrollHeight des Inneren (Zielhöhe, unabhängig
   * von der laufenden Öffnungsanimation). Ohne Panel im DOM zählt nur die Kachel.
   */
  private scrollToWine(wine: Wine): void {
    if (typeof document === 'undefined') return;
    const trigger = document.querySelector<HTMLElement>(
      `[data-wine-id="${this.open.idOf(wine)}"]`,
    );
    if (!trigger) return;

    const navbar = document.querySelector<HTMLElement>('app-nav .navbar');
    const headerHeight = navbar?.getBoundingClientRect().height ?? 0;
    const tileRect = trigger.getBoundingClientRect();

    let panelBottom = tileRect.bottom;
    const panel = document.getElementById(this.open.panelId(wine));
    if (panel) {
      const inner = panel.querySelector<HTMLElement>('.panel-inner') ?? panel;
      panelBottom = panel.getBoundingClientRect().top + inner.scrollHeight;
    }

    const viewportHeight = window.innerHeight;
    const delta = scrollDelta(tileRect.top, panelBottom, viewportHeight, headerHeight);
    if (delta === 0) return;

    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({ top: delta, behavior: reduced ? 'auto' : 'smooth' });
  }

  private isMediaTarget(target: EventTarget | null): boolean {
    const tag = (target as HTMLElement | null)?.tagName;
    return tag === 'AUDIO' || tag === 'VIDEO';
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    if (!el) return false;
    const tag = el.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      el.isContentEditable === true
    );
  }
}
