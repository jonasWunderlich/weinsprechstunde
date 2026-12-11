import { Injectable, Injector, afterNextRender, effect, inject, signal, untracked } from '@angular/core';
import { FilterService, Wine } from '@weinsprechstunde/shared';
import { nextWine } from '../util/wine-nav';

/**
 * Hält den OpenWine (UI-Transientzustand) per Objektidentität.
 * Die Weinfolge kommt ausschließlich aus dem FilterService; hier liegt kein Filterzustand.
 */
@Injectable({ providedIn: 'root' })
export class OpenWineService {
  private readonly fs = inject(FilterService);
  private readonly injector = inject(Injector);

  readonly wine = signal<Wine | null>(null);

  private readonly ids = new WeakMap<Wine, number>();
  private nextId = 1;

  constructor() {
    // Filter-Schließregel: schließt, wenn der OpenWine nicht mehr in der Weinfolge ist.
    // Bei geschlossenem Panel passiert nichts; Position folgt sonst per computed in den Ansichten.
    effect(() => {
      const open = this.wine();
      const list = this.fs.filteredWines();
      if (!open || list.includes(open)) return;
      untracked(() => {
        this.close();
        afterNextRender(
          () => {
            const active = document.activeElement;
            if (!active || active === document.body) this.focusTrigger(null);
          },
          { injector: this.injector },
        );
      });
    });
  }

  isOpen(w: Wine): boolean {
    return this.wine() === w;
  }

  open(w: Wine): void {
    this.wine.set(w);
  }

  toggle(w: Wine): void {
    if (this.isOpen(w)) this.close();
    else this.open(w);
  }

  close(): void {
    this.wine.set(null);
  }

  /**
   * Öffnet den nächsten (1) bzw. vorherigen (-1) Wein der gefilterten Weinfolge, mit Umbruch.
   * Geschlossen: erster bzw. letzter Wein. Liefert false bei leerer Weinfolge.
   */
  step(dir: 1 | -1): boolean {
    const next = nextWine(this.fs.filteredWines(), this.wine(), dir);
    if (!next) return false;
    this.open(next);
    return true;
  }

  /** Stabile ID je Wein-Objekt; Weine gleichen Namens erhalten verschiedene IDs. */
  idOf(w: Wine): number {
    let id = this.ids.get(w);
    if (id === undefined) {
      id = this.nextId++;
      this.ids.set(w, id);
    }
    return id;
  }

  panelId(w: Wine): string {
    return `wine-panel-${this.idOf(w)}`;
  }

  titleId(w: Wine): string {
    return `${this.panelId(w)}-title`;
  }

  /** Fokussiert den Auslöser von `w`; Fallback: erstes Listenelement, sonst `main.app-main`. */
  focusTrigger(w: Wine | null): void {
    let el: HTMLElement | null = null;
    if (w) el = document.querySelector<HTMLElement>(`[data-wine-id="${this.idOf(w)}"]`);
    el ??= document.querySelector<HTMLElement>('.back-tile, .back-item, [data-wine-id]');
    if (!el) {
      el = document.querySelector<HTMLElement>('main.app-main');
      if (el && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    }
    el?.focus();
  }
}
