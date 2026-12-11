/**
 * Ablage zugeordneter Medien (Bild, Audio, Video) neben der JSON.
 *
 * Regel: Jede zugeordnete Mediendatei liegt im selben Ordner wie die JSON des
 * Weins und trägt deren Basisnamen, nur mit eigener Endung
 * (`2025-01-09-riesling.json` → `2025-01-09-riesling.m4a`). Die Pipeline
 * erwartet Medien nur dort; `prepare` benennt die Gruppe gemeinsam um.
 */

/** Basisname einer Datei ohne letzte Endung (`a.b.json` → `a.b`). */
export function fileStem(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Endung inkl. Punkt, klein geschrieben (`X.M4A` → `.m4a`); leer ohne Endung. */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '';
}

/** Zielname einer zugeordneten Mediendatei: Basisname der JSON + Endung der Quelle. */
export function mediaTargetName(jsonName: string, sourceName: string): string {
  return fileStem(jsonName) + fileExtension(sourceName);
}

/** Zeitstempel-Suffix für eine verdrängte Datei im Archiv (`a.m4a` → `a-20261211-1305.m4a`). */
export function archivedName(name: string, now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${fileStem(name)}-${stamp}${fileExtension(name)}`;
}
