/**
 * Reine Navigationshelfer für das WineDetailPanel (ohne DOM, ohne Angular).
 */

/**
 * Nächster bzw. vorheriger Eintrag mit Modulo-Umbruch.
 * - leere Liste → null
 * - `current` null oder nicht in der Liste → dir=1: erster, dir=-1: letzter Eintrag
 */
export function nextWine<T>(list: readonly T[], current: T | null, dir: 1 | -1): T | null {
  const n = list.length;
  if (n === 0) return null;
  const i = current === null ? -1 : list.indexOf(current);
  if (i < 0) return dir === 1 ? list[0] : list[n - 1];
  return list[(i + dir + n) % n];
}

/**
 * Scroll-Delta in Viewport-Pixeln (positiv = nach unten scrollen), damit die
 * Oberkante des Panels mit `gap` Abstand direkt unter dem StickyHeader liegt.
 */
export function panelTopDelta(panelTop: number, headerHeight: number, gap = 0): number {
  return Math.round(panelTop - headerHeight - gap);
}
