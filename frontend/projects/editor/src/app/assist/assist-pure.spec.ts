import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Wine } from '@weinsprechstunde/shared';
import { MAPPED_FIELDS, MappedWine } from './assist.model';
import { applyCandidate, isEmptyValue, mergeEmptyFields, fromWineApiDetails, fromVinofyi } from './field-mapping';
import { translate, TranslationKind } from './translations';
import { classify, nameSimilarity, normalizeName, candidateMatches } from './classify';
import { parseLabel } from './providers/claude-vision.provider';
import { parseVinofyi } from './providers/vinofyi.provider';
import { parseIdentify } from './providers/wine-api.provider';
import { validateApiKey } from './api-key-store';
import { DEFAULT_SETTINGS, parseSettings } from './provider-settings';
import { clampCrop, nextRotation, targetSize } from './work-image';
import { ProviderError } from './provider-error';

const valueArb = fc.oneof(
  fc.constant(undefined),
  fc.constant(null),
  fc.constant(''),
  fc.constant('  '),
  fc.constant([] as string[]),
  fc.string({ minLength: 1, maxLength: 8 }),
  fc.integer({ min: 1900, max: 2030 }),
  fc.array(fc.string({ minLength: 1, maxLength: 5 }), { minLength: 1, maxLength: 3 }),
);

const wineArb = fc.dictionary(fc.constantFrom(...MAPPED_FIELDS, 'rating', 'note', 'image'), valueArb);
const layerArb = fc.record({
  fields: fc.dictionary(fc.constantFrom(...MAPPED_FIELDS), valueArb) as fc.Arbitrary<Partial<MappedWine>>,
  source: fc.constantFrom('label' as const, 'wineapi' as const, 'vinofyi' as const),
  id: fc.option(fc.string({ minLength: 1, maxLength: 6 }), { nil: null }),
});

describe('mergeEmptyFields (Req 4.2/4.8, 13.2)', () => {
  it('lässt nicht leere Felder unverändert und füllt nur leere (Property)', () => {
    fc.assert(
      fc.property(wineArb, fc.array(layerArb, { maxLength: 3 }), (wine, layers) => {
        const before = structuredClone(wine);
        const { wine: out, filled } = mergeEmptyFields(wine as Wine, layers, '2026-12-06');
        // Eingabe unverändert
        expect(wine).toEqual(before);
        for (const [k, v] of Object.entries(wine)) {
          if (!isEmptyValue(v)) expect(out[k]).toEqual(v);
        }
        for (const f of filled) {
          expect(isEmptyValue(wine[f])).toBe(true);
          expect(isEmptyValue(out[f])).toBe(false);
          expect((out['field_sources'] as Record<string, unknown>)[f]).toBeDefined();
        }
        // Felder außerhalb des Mappings bleiben gleich
        for (const k of ['rating', 'note', 'image']) expect(out[k]).toEqual(wine[k]);
      }),
      { numRuns: 200 },
    );
  });

  it('nimmt die erste Quelle mit Wert und setzt wineapi_id nur aus beitragender WineAPI-Quelle', () => {
    const { wine, filled } = mergeEmptyFields(
      { name: 'Riesling', year: 2020 } as Wine,
      [
        { fields: { name: 'Anders', producer: 'Keller' }, source: 'label' },
        { fields: { producer: 'X', country: 'Deutschland' }, source: 'wineapi', id: 'abc' },
      ],
      '2026-12-06',
    );
    expect(wine.name).toBe('Riesling');
    expect(wine['producer']).toBe('Keller');
    expect(wine['country']).toBe('Deutschland');
    expect(filled).toEqual(['producer', 'country']);
    expect(wine['wineapi_id']).toBe('abc');
    expect((wine['field_sources'] as Record<string, unknown>)['country']).toEqual({
      source: 'wineapi',
      date: '2026-12-06',
      id: 'abc',
    });
  });

  it('ohne gefüllte Felder kein field_sources', () => {
    const { wine, filled } = mergeEmptyFields({ name: 'A' } as Wine, [{ fields: { name: 'B' }, source: 'label' }], 'd');
    expect(filled).toEqual([]);
    expect(wine['field_sources']).toBeUndefined();
  });
});

describe('Übersetzung (Req 15)', () => {
  it('übersetzt bekannte Werte und ist idempotent (Property)', () => {
    const kinds: TranslationKind[] = ['type', 'country', 'body', 'acidity', 'pairing'];
    fc.assert(
      fc.property(fc.constantFrom(...kinds), fc.string({ maxLength: 20 }), (kind, raw) => {
        const once = translate(kind, raw).value;
        expect(translate(kind, once).value).toBe(once);
      }),
      { numRuns: 200 },
    );
    expect(translate('type', 'Red').value).toBe('Rotwein');
    expect(translate('country', 'germany').value).toBe('Deutschland');
    expect(translate('country', 'Atlantis')).toEqual({ value: 'Atlantis', known: false });
    expect(translate('type', 'constructor')).toEqual({ value: 'constructor', known: false });
  });
});

describe('Einstufung (Req 7.4)', () => {
  it('normalisiert Namen und vergleicht unscharf', () => {
    expect(normalizeName('  Château  Margaux ')).toBe(normalizeName('chateau margaux'));
    expect(nameSimilarity('Riesling trocken', 'Riesling trocken')).toBe(1);
    expect(nameSimilarity('Riesling', 'Merlot')).toBeLessThan(0.5);
  });

  it('wahrscheinlich nur mit Namen und Treffer oder genug sicheren Feldern', () => {
    const cand = { provider: 'wineapi' as const, providerId: '1', fields: { name: 'Keller Riesling', year: 2020 }, imageUrl: null, detailed: false };
    expect(classify({}, [], null)).toBe('nicht erkannt');
    expect(classify({ name: 'Keller Riesling' }, ['name'], null)).toBe('unsicher');
    expect(classify({ name: 'Keller Riesling' }, [], cand)).toBe('wahrscheinlich');
    expect(classify({ name: 'X', year: 2020, producer: 'Y' }, ['name', 'year', 'producer'], null)).toBe('wahrscheinlich');
    expect(candidateMatches({ name: 'Keller Riesling', year: 2019 }, cand)).toBe(false);
    expect(candidateMatches({ name: 'Keller Riesling' }, cand)).toBe(true);
  });
});

describe('Antworten der Provider parsen', () => {
  it('parseLabel normalisiert und verwirft Unsinn', () => {
    const r = parseLabel({
      name: ' Riesling ',
      year: '2019',
      country: 'Germany',
      grape: ['Riesling', 'Riesling', ''],
      alcohol: 99,
      sure_fields: ['name', 'alcohol', 'foo'],
    });
    expect(r.fields).toEqual({ name: 'Riesling', year: 2019, country: 'Deutschland', grape: ['Riesling'] });
    expect(r.sure).toEqual(['name']);
    expect(() => parseLabel([])).toThrow();
  });

  it('parseVinofyi begrenzt auf 10 und übersetzt', () => {
    const results = Array.from({ length: 12 }, (_, i) => ({
      id: i,
      name: 'Wein ' + i,
      winery_name: 'Gut',
      wine_type: 'red',
      country_name: 'Italy',
      abv: 13.5,
    }));
    const c = parseVinofyi({ results });
    expect(c).toHaveLength(10);
    expect(c[0].fields.type).toBe('Rotwein');
    expect(c[0].fields.country).toBe('Italien');
    expect(() => parseVinofyi({})).toThrow(ProviderError);
  });

  it('parseIdentify dedupliziert und verlangt IDs', () => {
    const r = parseIdentify({ wine: { id: 'a', name: 'X' }, suggestions: [{ id: 'a', name: 'X' }, { id: 'b', name: 'Y' }] });
    expect(r.candidates.map((c) => c.providerId)).toEqual(['a', 'b']);
    expect(() => parseIdentify({ suggestions: [{ name: 'ohne id' }] })).toThrow(ProviderError);
  });

  it('fromWineApiDetails und fromVinofyi liefern übersetzte Felder', () => {
    const d = fromWineApiDetails({
      name: 'Riesling',
      winery: { name: 'Keller' },
      region: { name: 'Rheinhessen', country: 'Germany' },
      grapes: ['Riesling'],
      alcoholContent: 12.5,
      body: 'Light',
      pairings: [{ food: 'Fish' }],
    });
    expect(d.fields.country).toBe('Deutschland');
    expect(d.fields.producer).toBe('Keller');
    expect(d.fields.alcohol).toBe(12.5);
    const v = fromVinofyi({ name: 'A', winery_name: 'B' });
    expect(v.fields.producer).toBe('B');
  });
});

describe('Schlüssel und Einstellungen (Req 1)', () => {
  it('validateApiKey', () => {
    expect(validateApiKey('  abc ')).toEqual({ ok: true, key: 'abc' });
    expect(validateApiKey('   ').ok).toBe(false);
    expect(validateApiKey('x'.repeat(257)).ok).toBe(false);
  });

  it('parseSettings fällt bei Unsinn auf Standardwerte zurück', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('%%%')).toEqual(DEFAULT_SETTINGS);
    const s = parseSettings(encodeURIComponent(JSON.stringify({ activeProviders: ['vinofyi', 'evil'], wizardWineApiImage: true })));
    expect(s.activeProviders).toEqual(['vinofyi']);
    expect(s.wizardWineApiImage).toBe(true);
  });
});

describe('Arbeitsbild (Req 6)', () => {
  it('dreht, begrenzt Ausschnitt und Größe', () => {
    expect(nextRotation(270)).toBe(0);
    expect(clampCrop({ x: -1, y: 0.5, w: 3, h: 0.01 })).toBeNull();
    expect(clampCrop({ x: 0.9, y: 0.9, w: 1, h: 1 })).toEqual({ x: 0.9, y: 0.9, w: 0.09999999999999998, h: 0.09999999999999998 });
    expect(targetSize(4000, 3000)).toEqual({ w: 1600, h: 1200 });
    expect(targetSize(800, 600)).toEqual({ w: 800, h: 600 });
  });
});

describe('applyCandidate (Req 4.2: Name immer übernehmen)', () => {
  const cand = {
    provider: 'wineapi' as const,
    providerId: 'w1',
    fields: { name: 'Weingut Keller Riesling', year: 2020, producer: 'Keller' },
    imageUrl: null,
    detailed: true,
  };

  it('ersetzt den Namen, füllt sonst nur leere Felder', () => {
    const r = applyCandidate({ name: 'Keller Ries', year: 2019, rating: 9 } as Wine, cand, '2026-12-06');
    expect(r.wine.name).toBe('Weingut Keller Riesling');
    expect(r.wine.year).toBe(2019);
    expect(r.wine['producer']).toBe('Keller');
    expect(r.wine['rating']).toBe(9);
    expect(r.filled).toEqual(['name', 'producer']);
    expect(r.nameChange).toEqual({ from: 'Keller Ries', to: 'Weingut Keller Riesling' });
    expect(r.wine['wineapi_id']).toBe('w1');
  });

  it('ohne Namen im Treffer bleibt der eigene Name', () => {
    const r = applyCandidate({ name: 'Mein Wein' } as Wine, { ...cand, fields: { year: 2020 } }, 'd');
    expect(r.wine.name).toBe('Mein Wein');
    expect(r.nameChange).toBeNull();
  });
});
