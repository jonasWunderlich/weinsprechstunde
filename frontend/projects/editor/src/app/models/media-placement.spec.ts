import { describe, expect, it } from 'vitest';
import { archivedName, fileExtension, fileStem, mediaTargetName } from './media-placement';

describe('media-placement', () => {
  it('Basisname und Endung', () => {
    expect(fileStem('2025-01-09-riesling.json')).toBe('2025-01-09-riesling');
    expect(fileStem('ohne')).toBe('ohne');
    expect(fileExtension('Aufnahme.M4A')).toBe('.m4a');
    expect(fileExtension('ohne')).toBe('');
  });

  it('Zielname = JSON-Basisname + Endung der Quelle', () => {
    expect(mediaTargetName('2025-01-09-riesling.json', 'Wein Sprechstunde, Bürklin.m4a')).toBe(
      '2025-01-09-riesling.m4a',
    );
    expect(mediaTargetName('a.json', 'IMG_1.MOV')).toBe('a.mov');
  });

  it('Archivname mit Zeitstempel', () => {
    expect(archivedName('a.m4a', new Date(2026, 11, 11, 13, 5, 9))).toBe('a-20261211-130509.m4a');
  });
});
