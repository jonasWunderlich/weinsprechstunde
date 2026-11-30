import type { Wine } from '@weinsprechstunde/shared';

export type GridCell =
  | { kind: 'tile'; wine: Wine }
  | { kind: 'panel'; wine: Wine };

/** Anzahl der Rasterzellen vor der ersten Kachel (1 mit Zurück-Button, sonst 0). */
export type CellOffset = 0 | 1;

/**
 * Index der letzten Kachel der Rasterreihe von `index`.
 * Reihe = floor((index + cellOffset) / columnCount).
 */
export function panelAnchorIndex(
  index: number,
  columnCount: number,
  cellOffset: CellOffset,
  count: number,
): number {
  const cols = Number.isFinite(columnCount) && columnCount >= 1 ? Math.floor(columnCount) : 1;
  const row = Math.floor((index + cellOffset) / cols);
  const lastInRow = (row + 1) * cols - 1 - cellOffset;
  return Math.min(lastInRow, count - 1);
}

/**
 * Kacheln in Eingabereihenfolge; genau ein Panel direkt nach `anchorIndex`,
 * wenn `anchorIndex >= 0` und `open` gesetzt ist.
 */
export function buildGridCells(
  wines: readonly Wine[],
  anchorIndex: number,
  open: Wine | null,
): GridCell[] {
  const cells: GridCell[] = [];
  const withPanel = open !== null && anchorIndex >= 0 && anchorIndex < wines.length;
  wines.forEach((wine, i) => {
    cells.push({ kind: 'tile', wine });
    if (withPanel && i === anchorIndex) {
      cells.push({ kind: 'panel', wine: open });
    }
  });
  return cells;
}

/**
 * Spalten = Anzahl der Zellen ab Position 0 mit demselben `top` wie die erste.
 * Leer oder nicht bestimmbar → 1.
 */
export function countColumns(tops: readonly number[]): number {
  if (tops.length === 0 || !Number.isFinite(tops[0])) return 1;
  let n = 0;
  while (n < tops.length && tops[n] === tops[0]) n++;
  return Math.max(1, n);
}
