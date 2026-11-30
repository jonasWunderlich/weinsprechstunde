import { ComponentFixture, TestBed } from '@angular/core/testing';
import fc from 'fast-check';
import { WineTileComponent } from './wine-tile';
import { Wine } from '@weinsprechstunde/shared';

function create(wine: Wine): ComponentFixture<WineTileComponent> {
  const fixture = TestBed.createComponent(WineTileComponent);
  fixture.componentRef.setInput('wine', wine);
  fixture.detectChanges();
  return fixture;
}

const W: Wine = { name: 'Test' };

describe('WineTileComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [WineTileComponent] }));

  it('Hover zeigt/versteckt Overlay, wenn InfoToggle aus', () => {
    const f = create(W);
    const c = f.componentInstance;
    expect(c.overlayVisible()).toBe(false);
    c.onMouseEnter();
    expect(c.overlayVisible()).toBe(true);
    c.onMouseLeave();
    expect(c.overlayVisible()).toBe(false);
  });

  it('Play-Button nur bei Medien', () => {
    expect(create(W).componentInstance.hasMedia()).toBe(false);
    expect(create({ name: 'A', audio: 'a.mp3' }).componentInstance.hasMedia()).toBe(true);
    expect(create({ name: 'A', video: 'v.mp4' }).componentInstance.hasMedia()).toBe(true);
  });

  it('Klick bei sichtbarem Overlay emittiert toggleDetail', () => {
    const f = create(W);
    const c = f.componentInstance;
    let emitted: Wine | undefined;
    c.toggleDetail.subscribe((w) => (emitted = w));
    c.onMouseEnter(); // overlay sichtbar
    c.onTileClick();
    expect(emitted).toBe(W);
  });

  it('Play emittiert playDetail und stoppt Propagation', () => {
    const f = create({ name: 'A', audio: 'a.mp3' });
    const c = f.componentInstance;
    let emitted: Wine | undefined;
    c.playDetail.subscribe((w) => (emitted = w));
    const e = { stopPropagation: vi.fn() } as unknown as Event;
    c.onPlay(e);
    expect(e.stopPropagation).toHaveBeenCalled();
    expect(emitted?.name).toBe('A');
  });

  it('Klick bei unsichtbarem Overlay zeigt nur das Overlay (Erst-Tipp), kein toggleDetail', () => {
    const f = create(W);
    const c = f.componentInstance;
    const spy = vi.fn();
    c.toggleDetail.subscribe(spy);
    c.onTileClick();
    expect(spy).not.toHaveBeenCalled();
    expect(c.overlayVisible()).toBe(true);
  });

  it('active: Klasse tile--active, Overlay ausgeblendet, Klick schließt direkt', () => {
    const f = create(W);
    f.componentRef.setInput('showInfos', true);
    f.componentRef.setInput('active', true);
    f.detectChanges();
    const tile = f.nativeElement.querySelector('.tile') as HTMLElement;
    expect(tile.classList.contains('tile--active')).toBe(true);
    expect(f.nativeElement.querySelector('app-wine-tile-overlay')).toBeNull();
    const spy = vi.fn();
    f.componentInstance.toggleDetail.subscribe(spy);
    tile.click();
    expect(spy).toHaveBeenCalledTimes(1);
    f.componentRef.setInput('active', false);
    f.detectChanges();
    expect(tile.classList.contains('tile--active')).toBe(false);
    expect(f.nativeElement.querySelector('app-wine-tile-overlay')).not.toBeNull();
  });

  describe('Tastatur', () => {
    const key = (el: HTMLElement, k: string, init: KeyboardEventInit = {}): KeyboardEvent => {
      const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
      el.dispatchEvent(ev);
      return ev;
    };

    it('Enter schaltet genau einmal um, erneutes Enter bei active erneut genau einmal', () => {
      const f = create(W);
      const tile = f.nativeElement.querySelector('.tile') as HTMLElement;
      const spy = vi.fn();
      f.componentInstance.toggleDetail.subscribe(spy);
      key(tile, 'Enter');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(W);
      f.componentRef.setInput('active', true);
      f.detectChanges();
      key(tile, 'Enter');
      expect(spy).toHaveBeenCalledTimes(2);
    });

    it('Enter öffnet ohne Erst-Tipp-Schritt (Overlay unsichtbar)', () => {
      const f = create(W);
      const spy = vi.fn();
      f.componentInstance.toggleDetail.subscribe(spy);
      key(f.nativeElement.querySelector('.tile'), 'Enter');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(f.componentInstance.overlayVisible()).toBe(false);
    });

    it('Leertaste emittiert genau einmal und verhindert Scrollen', () => {
      const f = create(W);
      const spy = vi.fn();
      f.componentInstance.toggleDetail.subscribe(spy);
      const ev = key(f.nativeElement.querySelector('.tile'), ' ');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(ev.defaultPrevented).toBe(true);
    });

    it('repeat: true emittiert nichts', () => {
      const f = create(W);
      const spy = vi.fn();
      f.componentInstance.toggleDetail.subscribe(spy);
      key(f.nativeElement.querySelector('.tile'), 'Enter', { repeat: true });
      key(f.nativeElement.querySelector('.tile'), ' ', { repeat: true });
      expect(spy).not.toHaveBeenCalled();
    });

    it('Enter/Leertaste auf .play-btn emittieren kein toggleDetail', () => {
      const f = create({ name: 'A', audio: 'a.mp3' });
      const btn = f.nativeElement.querySelector('.play-btn') as HTMLElement;
      const toggle = vi.fn();
      const play = vi.fn();
      f.componentInstance.toggleDetail.subscribe(toggle);
      f.componentInstance.playDetail.subscribe(play);
      key(btn, 'Enter');
      key(btn, ' ');
      expect(toggle).not.toHaveBeenCalled();
      expect(play).not.toHaveBeenCalled();
    });

    it('click auf .play-btn emittiert nur playDetail', () => {
      const f = create({ name: 'A', audio: 'a.mp3' });
      const toggle = vi.fn();
      const play = vi.fn();
      f.componentInstance.toggleDetail.subscribe(toggle);
      f.componentInstance.playDetail.subscribe(play);
      (f.nativeElement.querySelector('.play-btn') as HTMLElement).click();
      expect(play).toHaveBeenCalledTimes(1);
      expect(toggle).not.toHaveBeenCalled();
    });
  });

  it('ARIA: aria-expanded immer gesetzt, aria-controls nur bei active', () => {
    const f = create(W);
    f.componentRef.setInput('panelId', 'wine-panel-3');
    f.detectChanges();
    const tile = f.nativeElement.querySelector('.tile') as HTMLElement;
    expect(tile.getAttribute('aria-expanded')).toBe('false');
    expect(tile.getAttribute('aria-controls')).toBeNull();
    f.componentRef.setInput('active', true);
    f.detectChanges();
    expect(tile.getAttribute('aria-expanded')).toBe('true');
    expect(tile.getAttribute('aria-controls')).toBe('wine-panel-3');
  });

  // Feature: weinliste, Property 12: InfoToggle wirkt auf alle Kacheln — bei showInfos=true ist
  // overlayVisible immer true, unabhängig vom lokalen Hover/Tap-Zustand.
  it('Property 12: showInfos=true erzwingt overlayVisible', () => {
    fc.assert(
      fc.property(fc.boolean(), (hovered) => {
        const f = create(W);
        const c = f.componentInstance;
        f.componentRef.setInput('showInfos', true);
        if (hovered) c.onMouseEnter();
        f.detectChanges();
        expect(c.overlayVisible()).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: weinliste, Property 13: InfoToggle-Roundtrip — nach true→false bestimmt allein der
  // lokale Zustand die Sichtbarkeit (overlayVisible === localOverlay).
  it('Property 13: Roundtrip true→false stellt lokalen Zustand wieder her', () => {
    fc.assert(
      fc.property(fc.boolean(), (hovered) => {
        const f = create(W);
        const c = f.componentInstance;
        // lokalen Zustand setzen bei ausgeschaltetem InfoToggle
        if (hovered) c.onMouseEnter();
        const localBefore = c.overlayVisible();
        f.componentRef.setInput('showInfos', true);
        f.detectChanges();
        f.componentRef.setInput('showInfos', false);
        f.detectChanges();
        expect(c.overlayVisible()).toBe(localBefore);
      }),
      { numRuns: 100 },
    );
  });
});
