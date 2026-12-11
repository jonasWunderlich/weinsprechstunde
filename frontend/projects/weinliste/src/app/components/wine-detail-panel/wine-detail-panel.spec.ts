import { ComponentFixture, TestBed } from '@angular/core/testing';
import fc from 'fast-check';
import { WineDetailPanelComponent, collapsePanel, wineTone } from './wine-detail-panel';
import { isPresent, Wine } from '@weinsprechstunde/shared';
import { arbitraryWine } from '@weinsprechstunde/shared/testing';

const PANEL_ID = 'wine-panel-1';
const TITLE_ID = 'wine-panel-1-title';

function render(wine: Wine): ComponentFixture<WineDetailPanelComponent> {
  const fixture = TestBed.createComponent(WineDetailPanelComponent);
  fixture.componentRef.setInput('wine', wine);
  fixture.componentRef.setInput('panelId', PANEL_ID);
  fixture.componentRef.setInput('titleId', TITLE_ID);
  fixture.detectChanges();
  return fixture;
}

describe('WineDetailPanelComponent', () => {
  beforeEach(() => {
    // jsdom implementiert pause() nicht; das Panel ruft es beim Zerstören auf.
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ imports: [WineDetailPanelComponent] });
  });
  afterEach(() => vi.restoreAllMocks());

  describe('Scrollen beim Öffnen', () => {
    function rectTop(el: Element, top: number, height = 0): void {
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ top, height } as DOMRect);
    }

    it('scrollt die Panel-Oberkante unter die sticky Navbar', async () => {
      const nav = document.createElement('app-nav');
      const bar = document.createElement('div');
      bar.className = 'navbar';
      nav.appendChild(bar);
      document.body.appendChild(nav);
      rectTop(bar, 0, 60);
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        top: 500,
        height: 60,
      } as DOMRect);
      const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
      try {
        const f = render({ name: 'A' });
        await f.whenStable();
        expect(scrollBy).toHaveBeenCalledWith({ top: 500 - 60 - 12, behavior: 'smooth' });
      } finally {
        nav.remove();
      }
    });

    it('scrollt ohne Animation bei prefers-reduced-motion', async () => {
      const original = window.matchMedia;
      window.matchMedia = ((q: string) => ({ matches: q.includes('reduce') })) as never;
      const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
      try {
        const f = render({ name: 'A' });
        await f.whenStable();
        expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'auto' }));
      } finally {
        window.matchMedia = original;
      }
    });

    it('justiert nach der Öffnungsanimation nur bei Abweichung nach', async () => {
      const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
      const f = render({ name: 'A' });
      await f.whenStable();
      scrollBy.mockClear();
      const host = f.nativeElement as HTMLElement;
      const section = host.querySelector('section.panel')!;
      const end = (): void => {
        const ev = new Event('animationend');
        section.dispatchEvent(ev);
      };
      rectTop(host, 12); // liegt bereits korrekt (kein Header im DOM, Abstand 12)
      end();
      expect(scrollBy).not.toHaveBeenCalled();
      vi.restoreAllMocks();
      const scrollBy2 = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
      rectTop(host, 212);
      end();
      expect(scrollBy2).toHaveBeenCalledWith(expect.objectContaining({ top: 200 }));
    });
  });

  it('close-Output bei Schließen-Button', () => {
    const f = render({ name: 'A' });
    let closed = 0;
    f.componentInstance.close.subscribe(() => closed++);
    (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.panel-close')!.click();
    expect(closed).toBe(1);
  });

  it('extraEntries enthält genau die unbekannten, gesetzten Felder', () => {
    const f = render({ name: 'A', taste_eye: 'gelb', percentage: '', country: 'DE' } as Wine);
    const keys = f.componentInstance.extraEntries().map((e) => e.key);
    expect(keys).toContain('taste_eye');
    expect(keys).not.toContain('percentage'); // leerer String
    expect(keys).not.toContain('country'); // bekanntes Feld
  });

  it('zeigt die API-Zusatzfelder mit deutschen Beschriftungen statt als Zusatzfelder', () => {
    const f = render({
      name: 'A',
      alcohol: 12.5,
      body: 'leicht',
      acidity: 'hoch',
      market_price: '12–18 EUR',
      pairings: ['Fisch', 'Spargel'],
    } as Wine);
    const el = f.nativeElement as HTMLElement;
    const text = (field: string) => el.querySelector(`[data-field="${field}"]`)?.textContent ?? '';
    expect(text('alcohol')).toContain('12,5 % vol');
    expect(text('body')).toContain('Körper');
    expect(text('acidity')).toContain('Säure');
    expect(text('market_price')).toContain('Marktpreis');
    expect(text('pairings')).toContain('Fisch, Spargel');
    expect(f.componentInstance.extraEntries()).toEqual([]);
  });

  it('Panel ist eine region mit der übergebenen id', () => {
    const el = render({ name: 'A' }).nativeElement as HTMLElement;
    const section = el.querySelector('section.panel')!;
    expect(section.getAttribute('role')).toBe('region');
    expect(section.id).toBe(PANEL_ID);
  });

  it('aria-labelledby verweist auf ein vorhandenes Element mit dem Weinnamen', () => {
    const el = render({ name: 'Riesling X' }).nativeElement as HTMLElement;
    const ref = el.querySelector('section.panel')!.getAttribute('aria-labelledby')!;
    const target = el.querySelector(`[id="${ref}"]`);
    expect(target).not.toBeNull();
    expect(target!.tagName).toBe('H2');
    expect(target!.textContent).toContain('Riesling X');
  });

  it('✕-Button ist ein fokussierbarer button ohne negatives tabindex', () => {
    const el = render({ name: 'A' }).nativeElement as HTMLElement;
    const btn = el.querySelector<HTMLButtonElement>('.panel-close')!;
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.type).toBe('button');
    expect(btn.getAttribute('aria-label')).toBe('Schließen');
    expect(btn.tabIndex).toBeGreaterThanOrEqual(0);
    expect(el.querySelector('[tabindex^="-"]')).toBeNull();
    btn.focus();
    expect(document.activeElement).toBe(btn);
  });

  // Feature: weinliste, Property 16: Feldvollständigkeit — jedes im Objekt gesetzte Feld
  // (bekannt + unbekannt) ist über seinen data-field-Anker im DOM nachweisbar.
  it('Property 16: jedes gesetzte Feld ist im DOM nachweisbar', () => {
    fc.assert(
      fc.property(arbitraryWine(), (wine) => {
        const f = render(wine);
        const el = f.nativeElement as HTMLElement;
        for (const [key, value] of Object.entries(wine)) {
          if (!isPresent(value)) continue;
          const node = el.querySelector(`[data-field="${key.replace(/"/g, '\\"')}"]`);
          expect(node, `Feld ${key} fehlt im DOM`).not.toBeNull();
        }
        f.destroy();
      }),
      { numRuns: 100 },
    );
  });

  describe('Medienleiste und Beschreibung', () => {
    it('wineTone ordnet gängige Weintypen einem Farbton zu', () => {
      expect(wineTone('Rotwein')).toBe('red');
      expect(wineTone('Weißwein')).toBe('white');
      expect(wineTone('Rosé')).toBe('rose');
      expect(wineTone('Schaumwein')).toBe('sparkling');
      expect(wineTone('Süßwein')).toBe('sweet');
      expect(wineTone('Likörwein')).toBe('sweet');
      expect(wineTone('red wine')).toBe('red');
      expect(wineTone('Orange')).toBe('neutral');
      expect(wineTone(null)).toBe('neutral');
      expect(wineTone('  ')).toBe('neutral');
    });

    it('setzt data-tone am Panel und has-media nur mit Medien', () => {
      const el = render({ name: 'A', type: 'Rotwein', image: 'a.jpg' }).nativeElement as HTMLElement;
      const section = el.querySelector('section.panel')!;
      expect(section.getAttribute('data-tone')).toBe('red');
      expect(section.classList).toContain('has-media');
      const el2 = render({ name: 'B' }).nativeElement as HTMLElement;
      expect(el2.querySelector('section.panel')!.classList).not.toContain('has-media');
      expect(el2.querySelector('.col-media')).toBeNull();
    });

    it('zeigt die Beschreibung als Zitat ohne leere Verkostungsgruppe', () => {
      const el = render({ name: 'A', description: 'Pfeffrig.' }).nativeElement as HTMLElement;
      const quote = el.querySelector('blockquote[data-field="description"]');
      expect(quote?.textContent).toContain('Pfeffrig.');
      const titles = Array.from(el.querySelectorAll('.group-title')).map((h) => h.textContent);
      expect(titles).not.toContain('Verkostung');
    });
  });

  it('Blätter-Buttons lösen prev und next aus', () => {
    const f = render({ name: 'A' });
    const calls: string[] = [];
    f.componentInstance.prev.subscribe(() => calls.push('prev'));
    f.componentInstance.next.subscribe(() => calls.push('next'));
    const el = f.nativeElement as HTMLElement;
    const prev = el.querySelector<HTMLButtonElement>('.nav-prev')!;
    const next = el.querySelector<HTMLButtonElement>('.nav-next')!;
    expect(prev.type).toBe('button');
    expect(prev.getAttribute('aria-label')).toBe('Vorheriger Wein');
    expect(next.getAttribute('aria-label')).toBe('Nächster Wein');
    prev.click();
    next.click();
    expect(calls).toEqual(['prev', 'next']);
  });

  describe('Video', () => {
    it('zeigt das Video nicht inline, sondern einen Play-Button auf dem Bild', () => {
      const el = render({ name: 'A', image: 'a.jpg', video: 'v.mp4' }).nativeElement as HTMLElement;
      const btn = el.querySelector<HTMLButtonElement>('.d-figure .play-video[data-field="video"]');
      expect(btn).not.toBeNull();
      expect(btn!.getAttribute('aria-label')).toBe('Video abspielen');
      expect(el.querySelector('video.d-video')).toBeNull();
    });

    it('ohne Foto dient das Video selbst als Vorschau mit Play-Button', () => {
      const el = render({ name: 'A', video: 'v.mp4' }).nativeElement as HTMLElement;
      expect(el.querySelector('video.d-video-thumb')).not.toBeNull();
      expect(el.querySelector('.play-video')).not.toBeNull();
    });

    it('Play öffnet das Overlay mit Video, Esc schließt nur das Overlay', () => {
      const f = render({ name: 'A', image: 'a.jpg', video: 'v.mp4' });
      const el = f.nativeElement as HTMLElement;
      el.querySelector<HTMLButtonElement>('.play-video')!.click();
      f.detectChanges();
      const dialog = el.querySelector<HTMLDialogElement>('dialog.video-overlay')!;
      expect(dialog.hasAttribute('open')).toBe(true);
      expect(dialog.querySelector('video.d-video')?.getAttribute('src')).toContain('v.mp4');

      const onDoc = vi.fn();
      document.addEventListener('keydown', onDoc);
      try {
        dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      } finally {
        document.removeEventListener('keydown', onDoc);
      }
      f.detectChanges();
      expect(onDoc).not.toHaveBeenCalled();
      expect(dialog.hasAttribute('open')).toBe(false);
      expect(dialog.querySelector('video')).toBeNull();
    });
  });

  describe('Weiterschalten und Schließen', () => {
    it('neuer Wein in derselben Instanz: altes Bild liegt zum Überblenden darüber', async () => {
      const f = render({ name: 'A', image: 'a.jpg' });
      f.componentInstance.imageFailed.set(true);
      f.componentRef.setInput('wine', { name: 'B', image: 'b.jpg' });
      f.detectChanges();
      await f.whenStable();
      const el = f.nativeElement as HTMLElement;
      expect(el.querySelector('.d-name')!.textContent).toContain('B');
      expect(f.componentInstance.imageFailed()).toBe(false);
      expect(f.componentInstance.prevImage()).toContain('a.jpg');
      const prev = el.querySelector('img.d-image-prev');
      expect(prev?.getAttribute('src')).toContain('a.jpg');
      expect(prev?.getAttribute('aria-hidden')).toBe('true');
      f.componentInstance.onImageLoad();
      f.detectChanges();
      expect(prev?.classList).toContain('fading');
      f.componentInstance.onPrevFaded();
      f.detectChanges();
      expect(el.querySelector('img.d-image-prev')).toBeNull();
    });

    it('collapsePanel schließt ohne Web Animations API sofort ab', () => {
      const done = vi.fn();
      const target = document.createElement('div');
      (target as { animate?: unknown }).animate = undefined;
      collapsePanel({ target, animationComplete: done });
      expect(done).toHaveBeenCalledTimes(1);
    });
  });
});
