import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { WineGridComponent } from './wine-grid';
import { FilterService, Wine } from '@weinsprechstunde/shared';
import { By } from '@angular/platform-browser';
import { OpenWineService } from '../../services/open-wine.service';
import { WineTileComponent } from '../wine-tile/wine-tile';

function makeWines(n: number): Wine[] {
  return Array.from({ length: n }, (_, i) => ({ name: 'W' + i }) as Wine);
}

describe('WineGridComponent', () => {
  // jsdom implementiert pause() nicht; Panel-Destroy ruft sie auf allen Medien auf.
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  /** Echter OpenWineService, FilterService als Mock (Signale). */
  function setup(wines: Wine[], hasActive = false) {
    const filtered = signal(wines);
    const hasActiveFilter = signal(hasActive);
    const fsMock = {
      filteredWines: filtered,
      hasActiveFilter,
      infoToggleActive: signal(false),
      clearAllFilters: vi.fn(),
    };
    const router = { navigate: vi.fn() };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [WineGridComponent],
      providers: [
        { provide: FilterService, useValue: fsMock },
        { provide: Router, useValue: router },
      ],
    });
    const fixture = TestBed.createComponent(WineGridComponent);
    // Für Fokus-Prüfungen muss das DOM im Dokument hängen.
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const open = TestBed.inject(OpenWineService);
    return { fixture, c: fixture.componentInstance, fsMock, open, router, filtered, hasActiveFilter };
  }

  type Fixture = ReturnType<typeof setup>['fixture'];

  const root = (f: Fixture): HTMLElement => f.nativeElement;
  const tiles = (f: Fixture): HTMLElement[] =>
    Array.from(root(f).querySelectorAll<HTMLElement>('app-wine-tile'));
  const panels = (f: Fixture): HTMLElement[] =>
    Array.from(root(f).querySelectorAll<HTMLElement>('app-wine-detail-panel'));
  const trigger = (f: Fixture, i: number): HTMLElement => tiles(f)[i].querySelector<HTMLElement>('.tile')!;

  /** Enter auf der Kachel: schaltet direkt um (ohne Erst-Tipp-Schritt). */
  function pressEnter(f: Fixture, i: number): void {
    trigger(f, i).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    f.detectChanges();
  }

  async function settle(f: Fixture): Promise<void> {
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
  }

  /** Spaltenzahl fest vorgeben (jsdom hat kein Layout). */
  function setColumns(s: ReturnType<typeof setup>, n: number): void {
    s.c.columnCount.set(n);
    s.fixture.detectChanges();
  }

  afterEach(() => {
    document.querySelectorAll('app-wine-grid').forEach((e) => e.remove());
  });

  it('visibleWines zeigt alle gefilterten Weine ohne Paginierung', () => {
    const { c } = setup(makeWines(100));
    expect(c.visibleWines().length).toBe(100);
    expect(c.visibleWines().map((w) => w.name)).toEqual(makeWines(100).map((w) => w.name));
  });

  it('visibleWines folgt Filteränderungen vollständig', () => {
    const { c, filtered, fixture } = setup(makeWines(100));
    expect(c.visibleWines().length).toBe(100);
    filtered.set(makeWines(30));
    fixture.detectChanges();
    expect(c.visibleWines().length).toBe(30);
  });

  it('Back-Button-Sichtbarkeit folgt hasActiveFilter', () => {
    expect(setup(makeWines(5), false).c.showBackButton()).toBe(false);
    expect(setup(makeWines(5), true).c.showBackButton()).toBe(true);
  });

  it('isEmpty bei leerer Liste', () => {
    expect(setup([]).c.isEmpty()).toBe(true);
  });

  it('Kachel-Toggle öffnet den Wein im OpenWineService und schließt ihn erneut', () => {
    const { fixture, open, filtered } = setup(makeWines(3));
    const tile = fixture.debugElement.query(By.directive(WineTileComponent));
    tile.componentInstance.toggleDetail.emit(filtered()[0]);
    expect(open.wine()).toBe(filtered()[0]);
    tile.componentInstance.toggleDetail.emit(filtered()[0]);
    expect(open.wine()).toBeNull();
  });

  it('Play-Button-Event (playDetail) öffnet und lässt das Panel offen', () => {
    const { fixture, open, filtered } = setup(makeWines(3));
    const tile = fixture.debugElement.query(By.directive(WineTileComponent));
    tile.componentInstance.playDetail.emit(filtered()[0]);
    tile.componentInstance.playDetail.emit(filtered()[0]);
    fixture.detectChanges();
    expect(open.wine()).toBe(filtered()[0]);
    expect(panels(fixture).length).toBe(1);
  });

  it('goBack ruft clearAllFilters und navigiert auf /', () => {
    const { c, fsMock, router } = setup(makeWines(3), true);
    c.goBack();
    expect(fsMock.clearAllFilters).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/']);
  });

  describe('Panel-Position und Anzahl', () => {
    it('ohne OpenWine gibt es kein Panel', () => {
      const s = setup(makeWines(5));
      expect(panels(s.fixture).length).toBe(0);
      expect(tiles(s.fixture).length).toBe(5);
    });

    it('Panel steht direkt nach der Anker-Kachel (letzte Kachel der Reihe)', () => {
      const s = setup(makeWines(7));
      setColumns(s, 3);
      pressEnter(s.fixture, 1); // Reihe 0 → Anker Index 2
      const [panel] = panels(s.fixture);
      expect(panels(s.fixture).length).toBe(1);
      expect(panel.previousElementSibling).toBe(tiles(s.fixture)[2]);
      expect(panel.nextElementSibling).toBe(tiles(s.fixture)[3]);
    });

    it('Weiterschalten behält dieselbe Panel-Instanz, auch über Reihen hinweg', () => {
      const s = setup(makeWines(7));
      setColumns(s, 3);
      pressEnter(s.fixture, 1);
      const [first] = panels(s.fixture);
      pressEnter(s.fixture, 4); // andere Reihe
      expect(panels(s.fixture)).toEqual([first]);
      expect(first.previousElementSibling).toBe(tiles(s.fixture)[5]);
    });

    it('letzte unvollständige Reihe: Panel nach der letzten Kachel', () => {
      const s = setup(makeWines(7));
      setColumns(s, 3);
      pressEnter(s.fixture, 6);
      const [panel] = panels(s.fixture);
      expect(panel.previousElementSibling).toBe(tiles(s.fixture)[6]);
      expect(panel.nextElementSibling).toBeNull();
    });

    it('alle Kacheln bleiben in Reihenfolge, Panel ist zusätzlich (Req 14.37, 14.39)', () => {
      const s = setup(makeWines(7));
      setColumns(s, 3);
      pressEnter(s.fixture, 4);
      const cells = Array.from(root(s.fixture).querySelector('.wine-grid')!.children);
      expect(cells.filter((c) => c.tagName === 'APP-WINE-TILE').length).toBe(7);
      expect(cells.length).toBe(8);
    });

    it('mit Zurück-Button zählt dieser als Rasterzelle (cellOffset = 1)', () => {
      const s = setup(makeWines(5), true);
      expect(s.c.cellOffset()).toBe(1);
      setColumns(s, 3);
      // Zellen Reihe 0: Zurück, W0, W1 → Anker für W0 ist W1
      pressEnter(s.fixture, 0);
      const [panel] = panels(s.fixture);
      expect(panel.previousElementSibling).toBe(tiles(s.fixture)[1]);
      const first = root(s.fixture).querySelector('.wine-grid')!.firstElementChild!;
      expect(first.classList.contains('back-tile')).toBe(true);
    });

    it('ohne Zurück-Button gilt cellOffset 0', () => {
      const s = setup(makeWines(5), false);
      expect(s.c.cellOffset()).toBe(0);
      setColumns(s, 3);
      pressEnter(s.fixture, 0);
      expect(panels(s.fixture)[0].previousElementSibling).toBe(tiles(s.fixture)[2]);
    });

    it('Panel wird nie zwischen zwei Kacheln derselben Reihe eingefügt (Req 14.38)', () => {
      const cols = 4;
      for (let i = 0; i < 9; i++) {
        const s = setup(makeWines(9));
        setColumns(s, cols);
        pressEnter(s.fixture, i);
        const cells = Array.from(root(s.fixture).querySelector('.wine-grid')!.children);
        const p = cells.findIndex((c) => c.tagName === 'APP-WINE-DETAIL-PANEL');
        // Zellen vor dem Panel füllen volle Reihen oder enden mit der letzten Kachel
        expect(p % cols === 0 || p === 9).toBe(true);
      }
    });
  });

  describe('Toggle und Ersetzen', () => {
    it('Enter öffnet, erneutes Enter schließt', () => {
      const s = setup(makeWines(4));
      pressEnter(s.fixture, 1);
      expect(s.open.wine()).toBe(s.filtered()[1]);
      expect(panels(s.fixture).length).toBe(1);
      pressEnter(s.fixture, 1);
      expect(s.open.wine()).toBeNull();
      expect(panels(s.fixture).length).toBe(0);
    });

    it('Klick auf eine andere Kachel ersetzt das Panel: genau ein Panel', () => {
      const s = setup(makeWines(4));
      setColumns(s, 2);
      pressEnter(s.fixture, 0);
      pressEnter(s.fixture, 3);
      expect(s.open.wine()).toBe(s.filtered()[3]);
      expect(panels(s.fixture).length).toBe(1);
      expect(panels(s.fixture)[0].previousElementSibling).toBe(tiles(s.fixture)[3]);
    });

    it('Weine gleichen Namens: nur der gewählte ist aktiv', () => {
      const a = { name: 'Gleich' } as Wine;
      const b = { name: 'Gleich' } as Wine;
      const s = setup([a, b]);
      pressEnter(s.fixture, 1);
      expect(trigger(s.fixture, 0).getAttribute('aria-expanded')).toBe('false');
      expect(trigger(s.fixture, 1).getAttribute('aria-expanded')).toBe('true');
    });
  });

  describe('ARIA', () => {
    it('geschlossen: aria-expanded=false, kein aria-controls', () => {
      const s = setup(makeWines(3));
      for (let i = 0; i < 3; i++) {
        expect(trigger(s.fixture, i).getAttribute('aria-expanded')).toBe('false');
        expect(trigger(s.fixture, i).getAttribute('aria-controls')).toBeNull();
      }
    });

    it('offen: aria-controls zeigt auf die id des Panels, nur an der aktiven Kachel', () => {
      const s = setup(makeWines(3));
      pressEnter(s.fixture, 1);
      const t = trigger(s.fixture, 1);
      expect(t.getAttribute('aria-expanded')).toBe('true');
      const id = t.getAttribute('aria-controls')!;
      expect(id).toBe(s.open.panelId(s.filtered()[1]));
      const panelEl = root(s.fixture).querySelector(`#${id}`)!;
      expect(panelEl).toBeTruthy();
      expect(panelEl.getAttribute('role')).toBe('region');
      expect(panelEl.closest('app-wine-detail-panel')).toBe(panels(s.fixture)[0]);
      expect(root(s.fixture).querySelectorAll(`[id="${id}"]`).length).toBe(1);
      for (const i of [0, 2]) {
        expect(trigger(s.fixture, i).getAttribute('aria-expanded')).toBe('false');
        expect(trigger(s.fixture, i).getAttribute('aria-controls')).toBeNull();
      }
    });

    it('aria-labelledby verweist auf ein vorhandenes Element mit dem Weinnamen', () => {
      const s = setup(makeWines(3));
      pressEnter(s.fixture, 2);
      const region = root(s.fixture).querySelector('[role="region"]')!;
      const labelId = region.getAttribute('aria-labelledby')!;
      const label = root(s.fixture).querySelector(`#${labelId}`);
      expect(label).toBeTruthy();
      expect(label!.textContent).toContain('W2');
    });

    it('nach dem Schließen zeigt kein aria-controls mehr auf eine nicht vorhandene ID', () => {
      const s = setup(makeWines(3));
      pressEnter(s.fixture, 0);
      pressEnter(s.fixture, 0);
      expect(root(s.fixture).querySelectorAll('[aria-controls]').length).toBe(0);
    });
  });

  describe('Schließen und Fokus', () => {
    it('✕ schließt das Panel und gibt den Fokus an den Auslöser zurück', async () => {
      const s = setup(makeWines(4));
      pressEnter(s.fixture, 2);
      const close = panels(s.fixture)[0].querySelector<HTMLButtonElement>('.panel-close')!;
      expect(close.getAttribute('aria-label')).toBe('Schließen');
      close.focus();
      close.click();
      await settle(s.fixture);
      expect(s.open.wine()).toBeNull();
      expect(panels(s.fixture).length).toBe(0);
      const t = trigger(s.fixture, 2);
      expect(t.getAttribute('data-wine-id')).toBe(String(s.open.idOf(s.filtered()[2])));
      expect(document.activeElement).toBe(t);
    });

    it('✕-Button ist per Tab erreichbar (kein negatives tabindex im Panel)', () => {
      const s = setup(makeWines(3));
      pressEnter(s.fixture, 0);
      const panel = panels(s.fixture)[0];
      expect(panel.querySelector('.panel-close')!.tagName).toBe('BUTTON');
      expect(panel.querySelectorAll('[tabindex^="-"]').length).toBe(0);
    });

    it('Fokus bleibt beim Öffnen auf dem Auslöser (Req 14.58)', () => {
      const s = setup(makeWines(3));
      trigger(s.fixture, 1).focus();
      pressEnter(s.fixture, 1);
      expect(document.activeElement).toBe(trigger(s.fixture, 1));
    });

    it('Filteränderung ohne den OpenWine schließt das Panel; mit ihm bleibt es offen', async () => {
      const s = setup(makeWines(4));
      const all = s.filtered();
      pressEnter(s.fixture, 1);
      s.filtered.set([all[0], all[1]]);
      await settle(s.fixture);
      expect(s.open.wine()).toBe(all[1]);
      expect(panels(s.fixture).length).toBe(1);
      s.filtered.set([all[2], all[3]]);
      await settle(s.fixture);
      expect(s.open.wine()).toBeNull();
      expect(panels(s.fixture).length).toBe(0);
    });
  });
});
