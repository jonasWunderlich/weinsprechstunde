import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Wine } from '@weinsprechstunde/shared';
import { WineListItemComponent } from './wine-list-item';

const W: Wine = { name: 'Test' };

function create(inputs: Record<string, unknown> = {}): ComponentFixture<WineListItemComponent> {
  const fixture = TestBed.createComponent(WineListItemComponent);
  fixture.componentRef.setInput('wine', W);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return fixture;
}

function button(f: ComponentFixture<WineListItemComponent>): HTMLButtonElement {
  return f.nativeElement.querySelector('button.list-item');
}

describe('WineListItemComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [WineListItemComponent] }));

  it('Klick schaltet genau einmal um', () => {
    const f = create();
    const emitted: Wine[] = [];
    f.componentInstance.toggleDetail.subscribe((w) => emitted.push(w));
    button(f).click();
    expect(emitted).toEqual([W]);
    expect(emitted[0]).toBe(W);
  });

  // jsdom erzeugt bei Enter/Leertaste auf einem Button kein `click` (das macht nur der echte
  // Browser). Der native Enter-Pfad wird daher als simuliertes `click` plus Strukturprüfung
  // abgesichert (nativer <button>, kein keydown-Listener), siehe Test darunter.
  it('Enter schaltet genau einmal um (nativer Pfad: click, kein eigener keydown-Handler)', () => {
    const f = create();
    const spy = vi.fn();
    f.componentInstance.toggleDetail.subscribe(spy);
    const el = button(f);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(spy).not.toHaveBeenCalled(); // keydown allein löst nichts aus
    el.click(); // vom Browser synthetisiertes click
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('ist ein nativer <button> ohne keydown-Listener', () => {
    const f = create();
    const de = f.debugElement.query(By.css('button.list-item'));
    expect(de.nativeElement.tagName).toBe('BUTTON');
    expect(de.nativeElement.hasAttribute('tabindex')).toBe(false);
    expect(de.nativeElement.hasAttribute('role')).toBe(false);
    expect(de.listeners.filter((l) => l.name.startsWith('keydown') || l.name.startsWith('keyup'))).toEqual([]);
  });

  it('geschlossen: aria-expanded="false", kein aria-controls, keine Aktiv-Klasse', () => {
    const f = create({ panelId: 'wine-panel-1', wineId: 1 });
    const el = button(f);
    expect(el.getAttribute('aria-expanded')).toBe('false');
    expect(el.getAttribute('aria-controls')).toBeNull();
    expect(el.classList.contains('list-item--active')).toBe(false);
    expect(el.getAttribute('data-wine-id')).toBe('1');
  });

  it('offen: aria-expanded="true", aria-controls auf Panel-ID, Aktiv-Klasse', () => {
    const f = create({ active: true, panelId: 'wine-panel-1', wineId: 1 });
    const el = button(f);
    expect(el.getAttribute('aria-expanded')).toBe('true');
    expect(el.getAttribute('aria-controls')).toBe('wine-panel-1');
    expect(el.classList.contains('list-item--active')).toBe(true);
  });

  it('Wechsel active true → false entfernt aria-controls und Aktiv-Klasse', () => {
    const f = create({ active: true, panelId: 'wine-panel-1' });
    f.componentRef.setInput('active', false);
    f.detectChanges();
    const el = button(f);
    expect(el.getAttribute('aria-expanded')).toBe('false');
    expect(el.getAttribute('aria-controls')).toBeNull();
    expect(el.classList.contains('list-item--active')).toBe(false);
  });
});
