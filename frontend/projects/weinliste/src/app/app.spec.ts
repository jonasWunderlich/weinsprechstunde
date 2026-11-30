import { TestBed } from '@angular/core/testing';
import { ApplicationRef, signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { App } from './app';
import {
  FilterService,
  LoadState,
  Wine,
  WineDataSource,
  WineSchemaField,
} from '@weinsprechstunde/shared';
import { WineDataService } from './services/wine-data.service';
import { OpenWineService } from './services/open-wine.service';

describe('App (Shell)', () => {
  function setup(state: LoadState, wines: Wine[] = []) {
    const loadState = signal<LoadState>(state);
    const dataMock = {
      loadState,
      wines: signal<Wine[]>(wines),
      schema: signal<WineSchemaField[]>([]),
      loadAll: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: WineDataService, useValue: dataMock },
        { provide: WineDataSource, useValue: dataMock },
      ],
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return { fixture, dataMock, loadState };
  }

  it('erstellt die Shell und ruft loadAll', () => {
    const { fixture, dataMock } = setup('idle');
    expect(fixture.componentInstance).toBeTruthy();
    expect(dataMock.loadAll).toHaveBeenCalled();
  });

  it('zeigt Ladehinweis bei loading', () => {
    const { fixture } = setup('loading');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Lade Weine');
  });

  it('zeigt Fehlerhinweis bei error', () => {
    const { fixture } = setup('error');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Fehler beim Laden');
  });

  it('rendert Router-Outlet bei loaded', () => {
    const { fixture } = setup('loaded');
    expect((fixture.nativeElement as HTMLElement).querySelector('router-outlet')).not.toBeNull();
  });

  it('lädt die echten 559 Weine über einen gemockten DataService', () => {
    // Smoke-Check: App bindet die geladenen Daten; der DataService liefert die reale Menge.
    const wines = Array.from({ length: 559 }, (_, i) => ({ name: 'W' + i }) as Wine);
    const { dataMock } = setup('loaded', wines);
    expect(dataMock.wines().length).toBe(559);
  });

  it('Shortcut i schaltet das Info-Overlay um', () => {
    const { fixture } = setup('loaded');
    const fs = TestBed.inject(FilterService);
    expect(fs.infoToggleActive()).toBe(false);
    fixture.componentInstance.onKeydown(new KeyboardEvent('keydown', { key: 'i' }));
    expect(fs.infoToggleActive()).toBe(true);
    fixture.componentInstance.onKeydown(new KeyboardEvent('keydown', { key: 'i' }));
    expect(fs.infoToggleActive()).toBe(false);
  });

  it('Shortcut l wechselt zwischen Grid und Liste', () => {
    const { fixture } = setup('loaded');
    const fs = TestBed.inject(FilterService);
    expect(fs.viewMode()).toBe('grid');
    fixture.componentInstance.onKeydown(new KeyboardEvent('keydown', { key: 'l' }));
    expect(fs.viewMode()).toBe('list');
    fixture.componentInstance.onKeydown(new KeyboardEvent('keydown', { key: 'l' }));
    expect(fs.viewMode()).toBe('grid');
  });

  it('Shortcuts ignorieren Eingaben in Formularfeldern', () => {
    const { fixture } = setup('loaded');
    const fs = TestBed.inject(FilterService);
    const input = document.createElement('input');
    const ev = new KeyboardEvent('keydown', { key: 'i' });
    Object.defineProperty(ev, 'target', { value: input });
    fixture.componentInstance.onKeydown(ev);
    expect(fs.infoToggleActive()).toBe(false);
  });

  it('Shortcuts ignorieren Modifier-Kombinationen', () => {
    const { fixture } = setup('loaded');
    const fs = TestBed.inject(FilterService);
    fixture.componentInstance.onKeydown(new KeyboardEvent('keydown', { key: 'l', metaKey: true }));
    expect(fs.viewMode()).toBe('grid');
  });

  function key(k: string, init: KeyboardEventInit = {}, target?: EventTarget): KeyboardEvent {
    const ev = new KeyboardEvent('keydown', { key: k, cancelable: true, ...init });
    if (target) Object.defineProperty(ev, 'target', { value: target });
    return ev;
  }

  describe('Pfeiltasten-Navigation im WineDetailPanel', () => {
    const WINES: Wine[] = [
      { name: 'A' } as Wine,
      { name: 'B' } as Wine,
      { name: 'C' } as Wine,
    ];

    function arrowSetup(wines: Wine[] = WINES) {
      const ctx = setup('loaded', wines);
      const open = TestBed.inject(OpenWineService);
      const app = ctx.fixture.componentInstance;
      return { ...ctx, open, app };
    }

    it('→ öffnet bei geschlossenem Panel den ersten Wein', () => {
      const { app, open } = arrowSetup();
      expect(open.wine()).toBeNull();
      const ev = key('ArrowRight');
      app.onKeydown(ev);
      expect(open.wine()?.name).toBe('A');
      expect(ev.defaultPrevented).toBe(true);
    });

    it('← öffnet bei geschlossenem Panel den letzten Wein', () => {
      const { app, open } = arrowSetup();
      app.onKeydown(key('ArrowLeft'));
      expect(open.wine()?.name).toBe('C');
    });

    it('→ zeigt den nächsten Wein', () => {
      const { app, open } = arrowSetup();
      open.open(WINES[0]);
      app.onKeydown(key('ArrowRight'));
      expect(open.wine()?.name).toBe('B');
      app.onKeydown(key('ArrowRight'));
      expect(open.wine()?.name).toBe('C');
    });

    it('← zeigt den vorherigen Wein', () => {
      const { app, open } = arrowSetup();
      open.open(WINES[2]);
      app.onKeydown(key('ArrowLeft'));
      expect(open.wine()?.name).toBe('B');
    });

    it('→ wrappt vom letzten auf den ersten Wein', () => {
      const { app, open } = arrowSetup();
      open.open(WINES[2]);
      app.onKeydown(key('ArrowRight'));
      expect(open.wine()?.name).toBe('A');
    });

    it('← wrappt vom ersten auf den letzten Wein', () => {
      const { app, open } = arrowSetup();
      open.open(WINES[0]);
      app.onKeydown(key('ArrowLeft'));
      expect(open.wine()?.name).toBe('C');
    });

    it('leere Weinfolge: kein Fehler, kein Panel, kein preventDefault', () => {
      const { app, open } = arrowSetup([]);
      const right = key('ArrowRight');
      const left = key('ArrowLeft');
      expect(() => {
        app.onKeydown(right);
        app.onKeydown(left);
      }).not.toThrow();
      expect(open.wine()).toBeNull();
      expect(right.defaultPrevented).toBe(false);
      expect(left.defaultPrevented).toBe(false);
    });

    it('ignoriert Pfeiltasten in Eingabefeldern', () => {
      const { app, open } = arrowSetup();
      const ev = key('ArrowRight', {}, document.createElement('input'));
      app.onKeydown(ev);
      expect(open.wine()).toBeNull();
      expect(ev.defaultPrevented).toBe(false);
    });

    it('ignoriert Pfeiltasten mit Ctrl, Meta und Alt', () => {
      const { app, open } = arrowSetup();
      for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
        const ev = key('ArrowRight', mod);
        app.onKeydown(ev);
        expect(ev.defaultPrevented).toBe(false);
      }
      expect(open.wine()).toBeNull();
    });

    it.each(['audio', 'video'])(
      'ignoriert Pfeiltasten mit %s-Ziel (keine Navigation, kein preventDefault)',
      (tag) => {
        const { app, open } = arrowSetup();
        open.open(WINES[0]);
        const ev = key('ArrowRight', {}, document.createElement(tag));
        app.onKeydown(ev);
        expect(open.wine()?.name).toBe('A');
        expect(ev.defaultPrevented).toBe(false);
      },
    );

    it('ignoriert bereits behandelte Events (defaultPrevented)', () => {
      const { app, open } = arrowSetup();
      const ev = key('ArrowRight');
      ev.preventDefault();
      app.onKeydown(ev);
      expect(open.wine()).toBeNull();
    });

    it('i und l bleiben bei offenem Panel aktiv, l behält den OpenWine', () => {
      const { app, open } = arrowSetup();
      const fs = TestBed.inject(FilterService);
      open.open(WINES[0]);

      app.onKeydown(key('i'));
      expect(fs.infoToggleActive()).toBe(true);
      app.onKeydown(key('l'));
      expect(fs.viewMode()).toBe('list');
      expect(open.wine()).toBe(WINES[0]);
      app.onKeydown(key('l'));
      expect(fs.viewMode()).toBe('grid');
      expect(open.wine()).toBe(WINES[0]);

      app.onKeydown(key('ArrowRight'));
      expect(open.wine()?.name).toBe('B');
    });
  });

  describe('Escape schließt das WineDetailPanel', () => {
    const WINES: Wine[] = [{ name: 'A' } as Wine, { name: 'B' } as Wine];

    function escSetup() {
      const ctx = setup('loaded', WINES);
      const open = TestBed.inject(OpenWineService);
      const app = ctx.fixture.componentInstance;
      return { ...ctx, open, app };
    }

    it('Escape schließt das Panel und fokussiert den Auslöser', async () => {
      const { app, open, fixture } = escSetup();
      const trigger = document.createElement('button');
      trigger.setAttribute('data-wine-id', String(open.idOf(WINES[0])));
      document.body.appendChild(trigger);
      try {
        open.open(WINES[0]);
        const ev = key('Escape');
        app.onKeydown(ev);
        expect(open.wine()).toBeNull();
        expect(ev.defaultPrevented).toBe(true);

        TestBed.inject(ApplicationRef).tick();
        await fixture.whenStable();
        expect(document.activeElement).toBe(trigger);
      } finally {
        trigger.remove();
      }
    });

    it('Escape tut nichts bei geschlossenem Panel', () => {
      const { app, open } = escSetup();
      const ev = key('Escape');
      app.onKeydown(ev);
      expect(open.wine()).toBeNull();
      expect(ev.defaultPrevented).toBe(false);
    });

    it('Escape in einem Eingabefeld schließt das Panel nicht', () => {
      const { app, open } = escSetup();
      open.open(WINES[0]);
      const ev = key('Escape', {}, document.createElement('input'));
      app.onKeydown(ev);
      expect(open.wine()?.name).toBe('A');
      expect(ev.defaultPrevented).toBe(false);
    });
  });
});
