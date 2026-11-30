import fc from 'fast-check';
import type { Wine } from '@weinsprechstunde/shared';
import { buildGridCells, CellOffset, panelAnchorIndex } from './panel-position';

describe('panelAnchorIndex', () => {
  // Feature: weinliste, Property 20: panelAnchorIndex liegt in der Reihe der gewählten Kachel
  // **Validates: Requirements 14.30 bis 14.33, 15.13**
  it('Property 20: liegt in der Reihe der gewählten Kachel', () => {
    fc.assert(
      fc.property(
        fc
          .record({
            count: fc.integer({ min: 1, max: 500 }),
            columnCount: fc.integer({ min: 1, max: 12 }),
            cellOffset: fc.constantFrom<CellOffset>(0, 1),
          })
          .chain((p) =>
            fc.integer({ min: 0, max: p.count - 1 }).map((index) => ({ ...p, index })),
          ),
        ({ count, columnCount, cellOffset, index }) => {
          const a = panelAnchorIndex(index, columnCount, cellOffset, count);
          expect(Number.isInteger(a)).toBe(true);
          expect(a).toBeGreaterThanOrEqual(index);
          expect(a).toBeLessThanOrEqual(count - 1);
          expect(Math.floor((a + cellOffset) / columnCount)).toBe(
            Math.floor((index + cellOffset) / columnCount),
          );
          const lastInRow = (a + cellOffset + 1) % columnCount === 0;
          expect(lastInRow || a === count - 1).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('buildGridCells', () => {
  // Feature: weinliste, Property 21: Das Einfügen des Panels erhält die Kachelreihenfolge
  // **Validates: Requirements 14.30, 14.37, 14.39, 14.74, 15.12, 15.14**
  it('Property 21: erhält die Kachelreihenfolge und fügt genau ein Panel nach dem Anker ein', () => {
    // Jedes Wein-Objekt ist eindeutig (auch bei gleichem Namen).
    const winesArb = fc
      .array(fc.string({ maxLength: 5 }), { maxLength: 500 })
      .map((names): Wine[] => names.map((name) => ({ name })));

    fc.assert(
      fc.property(
        winesArb,
        fc.integer({ min: -1, max: 499 }),
        fc.boolean(),
        fc.nat({ max: 499 }),
        (wines, rawAnchor, hasOpen, openPick) => {
          const anchorIndex = wines.length === 0 ? -1 : Math.min(rawAnchor, wines.length - 1);
          const open = hasOpen && wines.length > 0 ? wines[openPick % wines.length] : null;
          const snapshot = [...wines];

          const cells = buildGridCells(wines, anchorIndex, open);

          // Kacheln: genau die Eingabeweine, in Reihenfolge, je einmal.
          const tiles = cells.filter((c) => c.kind === 'tile').map((c) => c.wine);
          expect(tiles.length).toBe(wines.length);
          tiles.forEach((w, i) => expect(w).toBe(wines[i]));

          // Panel: genau eines, wenn anchorIndex >= 0 und open gesetzt; sonst keines.
          const panelPositions = cells.flatMap((c, i) => (c.kind === 'panel' ? [i] : []));
          if (anchorIndex >= 0 && open !== null) {
            expect(panelPositions).toEqual([anchorIndex + 1]);
            const panel = cells[anchorIndex + 1];
            expect(panel.wine).toBe(open);
            // unmittelbar nach der Kachel mit Index anchorIndex
            expect(cells[anchorIndex]).toEqual({ kind: 'tile', wine: wines[anchorIndex] });
            expect(cells[anchorIndex].wine).toBe(wines[anchorIndex]);
          } else {
            expect(panelPositions.length).toBe(0);
          }

          // Eingabe unverändert, Ausgabe deterministisch.
          expect(wines.length).toBe(snapshot.length);
          wines.forEach((w, i) => expect(w).toBe(snapshot[i]));
          expect(buildGridCells(wines, anchorIndex, open)).toEqual(cells);
        },
      ),
      { numRuns: 100 },
    );
  });
});
