/**
 * Erzeugt das Arbeitsbild für die Erkennung (Spec wineapi-search Req 6.3): EXIF-Ausrichtung
 * (über `createImageBitmap`), Benutzer-Drehung, optional Etikett-Ausschnitt, längste
 * Kante höchstens 1600 px, JPEG. Die Originaldatei bleibt unverändert.
 */

export type Rotation = 0 | 90 | 180 | 270;

/** Ausschnitt relativ zum gedrehten Bild, Werte 0..1. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const WORK_IMAGE_MAX_EDGE = 1600;

export function nextRotation(r: Rotation): Rotation {
  return (((r + 90) % 360) as Rotation);
}

/** Begrenzt einen Ausschnitt auf das Bild; zu kleine Ausschnitte (< 5 %) ergeben `null`. */
export function clampCrop(c: CropRect | null): CropRect | null {
  if (!c) return null;
  const x = Math.min(Math.max(c.x, 0), 1);
  const y = Math.min(Math.max(c.y, 0), 1);
  const w = Math.min(Math.max(c.w, 0), 1 - x);
  const h = Math.min(Math.max(c.h, 0), 1 - y);
  if (w < 0.05 || h < 0.05) return null;
  return { x, y, w, h };
}

/** Zielgröße: Seitenverhältnis erhalten, längste Kante ≤ `maxEdge`, nie vergrößern. */
export function targetSize(w: number, h: number, maxEdge = WORK_IMAGE_MAX_EDGE): { w: number; h: number } {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

export async function makeWorkImage(
  source: Blob,
  rotation: Rotation = 0,
  crop: CropRect | null = null,
  maxEdge = WORK_IMAGE_MAX_EDGE,
): Promise<Blob> {
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  try {
    const swap = rotation === 90 || rotation === 270;
    const rw = swap ? bitmap.height : bitmap.width;
    const rh = swap ? bitmap.width : bitmap.height;
    const c = clampCrop(crop) ?? { x: 0, y: 0, w: 1, h: 1 };
    const sx = c.x * rw;
    const sy = c.y * rh;
    const sw = c.w * rw;
    const sh = c.h * rh;
    const size = targetSize(sw, sh, maxEdge);
    const scale = size.w / sw;

    const canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas nicht verfügbar');
    ctx.scale(scale, scale);
    ctx.translate(-sx, -sy);
    // Gedrehtes Vollbild in Koordinaten des gedrehten Bildes zeichnen.
    ctx.translate(rw / 2, rh / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);

    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht erzeugt werden'))), 'image/jpeg', 0.88),
    );
  } finally {
    bitmap.close?.();
  }
}
