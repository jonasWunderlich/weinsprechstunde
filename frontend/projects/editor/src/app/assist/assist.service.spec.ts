import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AssistService } from './assist.service';
import { ApiKeyStore } from './api-key-store';
import { ProviderSettings } from './provider-settings';
import { WINEAPI_BASE_URL } from './providers/wine-api.provider';
import { VINOFYI_BASE_URL } from './providers/vinofyi.provider';

const SECRET = 'geheim-schluessel-123';

type Handler = (url: string, init: RequestInit) => Promise<Response>;

/** fetch-Mock: unbekannte URLs lassen den Test scheitern (Req 13.1). */
function mockFetch(handlers: Record<string, Handler>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const key = Object.keys(handlers).find((k) => url.startsWith(k));
    if (!key) throw new Error(`Ungemockter Aufruf: ${url}`);
    return handlers[key](url, init);
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

describe('AssistService (Req 2, 11, 13)', () => {
  let service: AssistService;
  let keys: ApiKeyStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [AssistService] });
    service = TestBed.inject(AssistService);
    keys = TestBed.inject(ApiKeyStore);
    TestBed.inject(ProviderSettings).update({ activeProviders: ['wineapi', 'vinofyi'] });
    await keys.load();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('Mehrfachklick ergibt eine Anfrage je Provider; Schlüssel nur im Header', async () => {
    await keys.save('wineapi', SECRET);
    const calls = mockFetch({
      [`${WINEAPI_BASE_URL}/identify/text`]: () => json({ wine: { id: 'w1', name: 'Riesling', vintage: 2020 } }),
      [VINOFYI_BASE_URL]: () => json({ results: [{ id: 7, name: 'Riesling', winery_name: 'Keller' }] }),
    });
    const a = service.search('Riesling');
    const b = service.search('Riesling');
    await Promise.all([a, b]);
    expect(calls).toHaveLength(2);
    const wine = calls.find((c) => c.url.startsWith(WINEAPI_BASE_URL))!;
    expect((wine.init.headers as Record<string, string>)['X-API-Key']).toBe(SECRET);
    expect(String(wine.init.body)).not.toContain(SECRET);
    expect(service.candidates().map((c) => c.provider)).toEqual(['wineapi', 'vinofyi']);
  });

  it('ohne WineAPI-Schlüssel wird nur vinofyi gefragt', async () => {
    const calls = mockFetch({ [VINOFYI_BASE_URL]: () => json({ results: [] }) });
    await service.search('Riesling');
    expect(calls.map((c) => c.url.startsWith(VINOFYI_BASE_URL))).toEqual([true]);
    expect(service.providers().find((p) => p.id === 'wineapi')?.usable).toBe(false);
  });

  it('Teilausfall: Fehler eines Providers, Treffer des anderen; Meldung ohne Schlüssel', async () => {
    await keys.save('wineapi', SECRET);
    mockFetch({
      [`${WINEAPI_BASE_URL}/identify/text`]: () => json({ error: SECRET }, 401),
      [VINOFYI_BASE_URL]: () => json({ results: [{ id: 1, name: 'A' }] }),
    });
    await service.search('Riesling');
    const results = service.results()!;
    const wine = results.find((r) => r.provider === 'wineapi')!;
    expect(wine.error).toBeTruthy();
    expect(wine.error).not.toContain(SECRET);
    expect(results.find((r) => r.provider === 'vinofyi')!.candidates).toHaveLength(1);
  });

  it('Weinwechsel während laufender Suche verwirft die Antwort', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    mockFetch({
      [VINOFYI_BASE_URL]: async () => {
        await gate;
        return json({ results: [{ id: 1, name: 'A' }] });
      },
    });
    const p = service.search('Riesling');
    service.reset();
    release();
    await p;
    expect(service.results()).toBeNull();
    expect(service.running()).toBe(false);
  });

  it('zu kurze oder zu lange Eingaben lösen nichts aus', async () => {
    const calls = mockFetch({});
    await service.search('a');
    await service.search('x'.repeat(201));
    expect(calls).toHaveLength(0);
  });
});
