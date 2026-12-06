import { describe, expect, it, vi } from 'vitest';
import { Candidate } from './assist.model';
import { RecognitionDeps, recognize } from './recognition';
import { LabelRead } from './providers/claude-vision.provider';
import { ProviderError } from './provider-error';

const img = new Blob(['x'], { type: 'image/jpeg' });
const cand = (name: string, provider: Candidate['provider'] = 'wineapi'): Candidate => ({
  provider,
  providerId: name,
  fields: { name },
  imageUrl: null,
  detailed: false,
});

function deps(reads: Record<string, LabelRead | Error>, over: Partial<RecognitionDeps> = {}) {
  const readLabel = vi.fn(async (_: Blob, model: string) => {
    const r = reads[model];
    if (r instanceof Error) throw r;
    return r;
  });
  const wineApi = vi.fn(async (name: string) => [cand(name)]);
  const vinofyi = vi.fn(async () => [] as Candidate[]);
  const identify = vi.fn(async () => [cand('Bildtreffer')]);
  const d: RecognitionDeps = {
    models: ['haiku', 'sonnet'],
    readLabel,
    searchVinofyi: vinofyi,
    searchWineApi: () => wineApi,
    identifyImage: () => null,
    ...over,
  };
  return { d, readLabel, wineApi, vinofyi, identify };
}

describe('recognize (Req 7.1)', () => {
  it('bricht nach „wahrscheinlich“ in der ersten Stufe ab', async () => {
    const { d, readLabel, wineApi } = deps({ haiku: { fields: { name: 'Keller Riesling' }, sure: ['name'] } });
    const r = await recognize(img, d);
    expect(r.verdict).toBe('wahrscheinlich');
    expect(readLabel).toHaveBeenCalledTimes(1);
    expect(wineApi).toHaveBeenCalledTimes(1);
    expect(r.matched?.providerId).toBe('Keller Riesling');
    expect(r.stages).toEqual(['haiku']);
  });

  it('nutzt das stärkere Modell, wenn die erste Stufe unsicher ist', async () => {
    const { d, readLabel } = deps(
      { haiku: { fields: { name: 'Kel' }, sure: [] }, sonnet: { fields: { name: 'Keller Riesling' }, sure: ['name'] } },
      { searchWineApi: () => async (n: string) => (n === 'Keller Riesling' ? [cand(n)] : []) },
    );
    const r = await recognize(img, d);
    expect(readLabel).toHaveBeenCalledTimes(2);
    expect(r.verdict).toBe('wahrscheinlich');
    expect(r.label.name).toBe('Keller Riesling');
  });

  it('WineAPI-Bildsuche nur, wenn kein Name gelesen wurde', async () => {
    const { d, identify } = deps({ haiku: { fields: {}, sure: [] }, sonnet: { fields: {}, sure: [] } });
    d.identifyImage = () => identify;
    const r = await recognize(img, d);
    expect(identify).toHaveBeenCalledTimes(1);
    expect(r.verdict).toBe('unsicher');
    expect(r.stages).toContain('wineapi-bild');

    const named = deps({ haiku: { fields: { name: 'X' }, sure: [] }, sonnet: { fields: { name: 'X' }, sure: [] } }, { searchWineApi: () => null });
    named.d.identifyImage = () => named.identify;
    await recognize(img, named.d);
    expect(named.identify).not.toHaveBeenCalled();
  });

  it('Teilausfall eines Katalogs ist kein Abbruch, tödliche Fehler schon', async () => {
    const { d } = deps(
      { haiku: { fields: { name: 'X' }, sure: [] }, sonnet: { fields: { name: 'X' }, sure: [] } },
      { searchVinofyi: async () => { throw new ProviderError('vinofyi', 'network'); } },
    );
    const r = await recognize(img, d);
    expect(r.notes.length).toBeGreaterThan(0);

    const fatal = deps({ haiku: new ProviderError('anthropic', 'auth'), sonnet: { fields: {}, sure: [] } });
    await expect(recognize(img, fatal.d, (e) => e instanceof ProviderError && e.kind === 'auth')).rejects.toThrow(ProviderError);
  });
});
