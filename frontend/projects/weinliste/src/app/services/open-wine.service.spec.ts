import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FilterService, Wine } from '@weinsprechstunde/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { OpenWineService } from './open-wine.service';

/** Wein-Objekte; `nameCount` < n erzeugt Weine gleichen Namens (verschiedene Objekte). */
export function makeWines(n: number, nameCount = n): Wine[] {
  return Array.from({ length: n }, (_, i) => ({ name: 'W' + (i % Math.max(1, nameCount)) }) as Wine);
}

/** Gemeinsames Setup (auch für Property 23): FilterService-Mock mit Signal `filteredWines`. */
export function setupService(wines: Wine[]): {
  service: OpenWineService;
  filtered: WritableSignal<Wine[]>;
} {
  const filtered = signal<Wine[]>(wines);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [{ provide: FilterService, useValue: { filteredWines: filtered } }],
  });
  return { service: TestBed.inject(OpenWineService), filtered };
}

type Action = { kind: 'toggle' | 'open'; index: number } | { kind: 'close' };

describe('OpenWineService', () => {
  // Feature: weinliste, Property 22: Höchstens ein offenes Panel und höchstens eine ActiveMark
  // **Validates: Requirements 14.1 bis 14.3, 14.5, 14.8, 14.43, 14.44, 14.48, 14.52**
  it('Property 22: höchstens ein offenes Panel und höchstens eine ActiveMark', () => {
    const actionArb: fc.Arbitrary<Action> = fc.oneof(
      fc.record({ kind: fc.constantFrom<'toggle' | 'open'>('toggle', 'open'), index: fc.nat(11) }),
      fc.constant<Action>({ kind: 'close' }),
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 12 }),
        fc.array(actionArb, { maxLength: 40 }),
        (n, nameCount, actions) => {
          const wines = makeWines(n, nameCount);
          const { service } = setupService(wines);

          for (const a of actions) {
            const before = service.wine();
            if (a.kind === 'close') {
              service.close();
              expect(service.wine()).toBeNull();
            } else {
              const w = wines[a.index % n];
              if (a.kind === 'toggle') {
                service.toggle(w);
                expect(service.wine()).toBe(before === w ? null : w);
              } else {
                service.open(w);
                expect(service.wine()).toBe(w);
              }
            }

            // höchstens ein OpenWine; aktiv markiert genau das OpenWine-Objekt (Identität, nicht Name)
            const open = service.wine();
            const active = wines.filter((x) => service.isOpen(x));
            expect(active.length).toBe(open ? 1 : 0);
            if (open) expect(active[0]).toBe(open);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: weinliste, Property 23: Filter-Schließregel
  // **Validates: Requirements 14.46, 14.65, 14.66, 14.68**
  it('Property 23: Filter-Schließregel', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 15 }),
        fc.integer({ min: 1, max: 15 }),
        fc.option(fc.nat(14), { nil: undefined }),
        fc.array(fc.nat(14), { maxLength: 20 }),
        fc.array(fc.nat(14), { maxLength: 15 }),
        (n, nameCount, openIdx, beforeIdx, afterIdx) => {
          const pool = makeWines(n, nameCount);
          // Folgen aus dem Pool ohne Duplikate (Reihenfolge = Sortierung)
          const pick = (idx: number[]) => [...new Set(idx.map((i) => i % n))].map((i) => pool[i]);
          const before = pick(beforeIdx);
          const after = pick(afterIdx);
          const { service, filtered } = setupService(before);
          TestBed.flushEffects();

          const opened = openIdx !== undefined && before.length > 0 ? before[openIdx % before.length] : null;
          if (opened) service.open(opened);
          TestBed.flushEffects();
          expect(service.wine()).toBe(opened);

          filtered.set(after);
          TestBed.flushEffects();

          if (opened && after.includes(opened)) {
            expect(service.wine()).toBe(opened);
            expect(after.indexOf(opened)).toBeGreaterThanOrEqual(0);
          } else {
            expect(service.wine()).toBeNull();
          }
          expect(pool.filter((w) => service.isOpen(w)).length).toBe(service.wine() ? 1 : 0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('step blättert mit Umbruch durch die gefilterte Weinfolge', () => {
    const wines = makeWines(3);
    const { service } = setupService(wines);
    expect(service.step(1)).toBe(true);
    expect(service.wine()).toBe(wines[0]);
    service.step(-1);
    expect(service.wine()).toBe(wines[2]);
    service.step(1);
    expect(service.wine()).toBe(wines[0]);
    const empty = setupService([]);
    expect(empty.service.step(1)).toBe(false);
    expect(empty.service.wine()).toBeNull();
  });
});
