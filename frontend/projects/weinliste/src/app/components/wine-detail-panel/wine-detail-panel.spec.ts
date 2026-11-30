import { ComponentFixture, TestBed } from '@angular/core/testing';
import fc from 'fast-check';
import { WineDetailPanelComponent } from './wine-detail-panel';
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
});
