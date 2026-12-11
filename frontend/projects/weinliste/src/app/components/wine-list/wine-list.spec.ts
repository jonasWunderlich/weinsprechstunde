import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FilterService, Wine } from '@weinsprechstunde/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenWineService } from '../../services/open-wine.service';
import { WineListComponent } from './wine-list';

function makeWines(n: number): Wine[] {
  return Array.from({ length: n }, (_, i) => ({ name: 'W' + (i % 2), year: 2000 + i }) as Wine);
}

describe('WineListComponent', () => {
  let fixture: ComponentFixture<WineListComponent>;
  let filtered: WritableSignal<Wine[]>;
  let hasFilter: WritableSignal<boolean>;
  let open: OpenWineService;
  let wines: Wine[];

  function setup(filter = false): void {
    wines = makeWines(4); // Doppelnamen bewusst enthalten
    filtered = signal(wines);
    hasFilter = signal(filter);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: FilterService,
          useValue: { filteredWines: filtered, hasActiveFilter: hasFilter, clearAllFilters: vi.fn() },
        },
      ],
    });
    open = TestBed.inject(OpenWineService);
    fixture = TestBed.createComponent(WineListComponent);
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement;
  const items = (): HTMLElement[] => Array.from(el().querySelectorAll('app-wine-list-item'));
  const panels = (): HTMLElement[] => Array.from(el().querySelectorAll('app-wine-detail-panel'));
  const trigger = (i: number): HTMLButtonElement =>
    items()[i].querySelector('button.list-item') as HTMLButtonElement;
  const names = (): string[] =>
    items().map((i) => i.querySelector('[data-field="name"]')!.textContent! + i.textContent);
  const flush = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    setup();
  });

  it('Panel ist direkt folgendes Geschwister des Auslöser-Items', async () => {
    trigger(1).click();
    await flush();
    expect(panels().length).toBe(1);
    expect(items()[1].nextElementSibling).toBe(panels()[0]);
    expect(panels()[0].previousElementSibling).toBe(items()[1]);
  });

  it('Weiterschalten verschiebt dieselbe Panel-Instanz unter den neuen Eintrag', async () => {
    trigger(1).click();
    await flush();
    const [first] = panels();
    trigger(3).click();
    await flush();
    expect(panels()).toEqual([first]);
    expect(items()[3].nextElementSibling).toBe(first);
  });

  it('Reihenfolge und Anzahl der Items bleiben beim Öffnen und Schließen gleich', async () => {
    const before = names();
    const refs = items();
    trigger(2).click();
    await flush();
    expect(items().length).toBe(4);
    expect(names()).toEqual(before);
    expect(items()).toEqual(refs);
    trigger(2).click();
    await flush();
    expect(panels().length).toBe(0);
    expect(names()).toEqual(before);
    expect(items()).toEqual(refs);
  });

  it('genau eine ActiveMark, nur beim OpenWine (auch bei Doppelnamen)', async () => {
    trigger(0).click();
    await flush();
    expect(el().querySelectorAll('.list-item--active').length).toBe(1);
    expect(trigger(0).classList.contains('list-item--active')).toBe(true);
    trigger(2).click(); // gleicher Name wie Wein 0
    await flush();
    expect(el().querySelectorAll('.list-item--active').length).toBe(1);
    expect(trigger(2).classList.contains('list-item--active')).toBe(true);
    expect(panels().length).toBe(1);
    open.close();
    await flush();
    expect(el().querySelectorAll('.list-item--active').length).toBe(0);
  });

  it('aria-controls nur bei offenem Panel und zeigt auf dessen id', async () => {
    expect(trigger(1).getAttribute('aria-expanded')).toBe('false');
    expect(trigger(1).getAttribute('aria-controls')).toBeNull();
    trigger(1).click();
    await flush();
    expect(trigger(1).getAttribute('aria-expanded')).toBe('true');
    const id = trigger(1).getAttribute('aria-controls');
    expect(id).toBeTruthy();
    expect(el().querySelector('section.panel')!.id).toBe(id);
  });

  it('Zurück-Button bleibt bei aktivem Filter erstes Element, auch mit offenem Panel', async () => {
    setup(true);
    const first = (): Element => el().querySelector('.wine-list')!.firstElementChild!;
    expect(first().classList.contains('back-item')).toBe(true);
    trigger(1).click();
    await flush();
    expect(panels().length).toBe(1);
    expect(first().classList.contains('back-item')).toBe(true);
    expect(first().nextElementSibling).toBe(items()[0]);
  });

  it('Filteränderung ohne OpenWine in der Folge entfernt Panel und ActiveMark', async () => {
    trigger(1).click();
    await flush();
    filtered.set([wines[0], wines[2]]);
    await flush();
    expect(panels().length).toBe(0);
    expect(el().querySelectorAll('.list-item--active').length).toBe(0);
    expect(open.wine()).toBeNull();
  });

  it('Filteränderung mit OpenWine in der Folge lässt Panel unter dem Wein offen', async () => {
    trigger(2).click();
    await flush();
    filtered.set([wines[2], wines[0]]);
    await flush();
    expect(panels().length).toBe(1);
    expect(items()[0].nextElementSibling).toBe(panels()[0]);
  });

  it('Tab-Reihenfolge im DOM: ✕ ist ein button ohne negatives tabindex, Panel folgt dem Auslöser', async () => {
    trigger(1).click();
    await flush();
    const close = panels()[0].querySelector('button.panel-close') as HTMLButtonElement;
    expect(close.tagName).toBe('BUTTON');
    for (const n of Array.from(panels()[0].querySelectorAll('[tabindex]'))) {
      expect(Number(n.getAttribute('tabindex'))).toBeGreaterThanOrEqual(0);
    }
    const order = Array.from(el().querySelectorAll('button.list-item, button.panel-close'));
    expect(order.indexOf(trigger(1))).toBeLessThan(order.indexOf(close));
    expect(order.indexOf(close)).toBeLessThan(order.indexOf(trigger(2)));
  });

  it('✕ schließt das Panel und gibt den Fokus an den Auslöser zurück', async () => {
    document.body.appendChild(el());
    trigger(1).click();
    await flush();
    (panels()[0].querySelector('button.panel-close') as HTMLButtonElement).click();
    await flush();
    expect(panels().length).toBe(0);
    expect(document.activeElement).toBe(trigger(1));
    el().remove();
  });
});
