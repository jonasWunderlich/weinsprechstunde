import { Injectable, inject } from '@angular/core';
import { ApiKeyStore } from '../api-key-store';
import { Candidate } from '../assist.model';
import { fromWineApiCandidate, fromWineApiDetails } from '../field-mapping';
import { ProviderError, fetchJson } from '../provider-error';
import { WineApiUsage } from '../wineapi-usage';

export const WINEAPI_BASE_URL = 'https://api.wineapi.io';

type Raw = Record<string, unknown>;

/** Ergebnis von `/identify/*`: `wine` an Position 1, danach `suggestions`. */
export interface IdentifyResult {
  candidates: Candidate[];
  /** Nur Bildsuche: was die WineAPI selbst vom Etikett gelesen hat. */
  visionDetails: Raw | null;
}

/**
 * Client der WineAPI (Spec wineapi-search, verifizierte API-Fakten). Jede Anfrage zählt
 * in {@link WineApiUsage} (Req 16.1). Der Schlüssel geht nur in den Header `X-API-Key`.
 */
@Injectable({ providedIn: 'root' })
export class WineApiProvider {
  private readonly keys = inject(ApiKeyStore);
  private readonly usage = inject(WineApiUsage);

  /** Sitzungs-Cache der Detailantworten (Req 3.3/16.5). */
  private readonly detailCache = new Map<string, Promise<Candidate>>();

  get available(): boolean {
    return this.keys.has('wineapi');
  }

  private headers(json: boolean): HeadersInit {
    const key = this.keys.get('wineapi');
    if (!key) throw new ProviderError('wineapi', 'auth');
    const h: Record<string, string> = { 'X-API-Key': key, Accept: 'application/json' };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  }

  private async request(path: string, init: RequestInit, signal?: AbortSignal): Promise<unknown> {
    void this.usage.increment();
    const { body } = await fetchJson('wineapi', `${WINEAPI_BASE_URL}${path}`, init, signal);
    return body;
  }

  /** Textsuche über `POST /identify/text` (Req 2.3). */
  async searchText(query: string, signal?: AbortSignal): Promise<Candidate[]> {
    const body = await this.request(
      '/identify/text',
      { method: 'POST', headers: this.headers(true), body: JSON.stringify({ query }) },
      signal,
    );
    return parseIdentify(body).candidates;
  }

  /** Bildsuche über `POST /identify/image` (multipart, Feld `image`). */
  async identifyImage(image: Blob, signal?: AbortSignal): Promise<IdentifyResult> {
    const form = new FormData();
    form.append('image', image, 'label.jpg');
    const body = await this.request(
      '/identify/image',
      { method: 'POST', headers: this.headers(false), body: form },
      signal,
    );
    return parseIdentify(body);
  }

  /** Detailabruf `GET /wines/{id}`, je Sitzung zwischengespeichert. */
  details(candidate: Candidate, signal?: AbortSignal): Promise<Candidate> {
    const id = candidate.providerId;
    if (!id) return Promise.resolve(candidate);
    let cached = this.detailCache.get(id);
    if (!cached) {
      cached = this.request(
        `/wines/${encodeURIComponent(id)}`,
        { method: 'GET', headers: this.headers(false) },
        signal,
      ).then((body) => {
        if (!isObject(body)) throw new ProviderError('wineapi', 'format');
        const n = fromWineApiDetails(body);
        return {
          provider: 'wineapi' as const,
          providerId: id,
          fields: { ...candidate.fields, ...n.fields },
          untranslated: n.untranslated,
          imageUrl: typeof body['imageUrl'] === 'string' ? body['imageUrl'] : null,
          detailed: true,
        };
      });
      cached.catch(() => this.detailCache.delete(id));
      this.detailCache.set(id, cached);
    }
    return cached;
  }
}

function isObject(v: unknown): v is Raw {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Prüft und normalisiert eine `/identify/*`-Antwort (Req 7.5 der alten Fassung). */
export function parseIdentify(body: unknown): IdentifyResult {
  if (!isObject(body)) throw new ProviderError('wineapi', 'format');
  const suggestions = body['suggestions'] ?? [];
  if (!Array.isArray(suggestions)) throw new ProviderError('wineapi', 'format');
  const raw: Raw[] = [];
  if (isObject(body['wine'])) raw.push(body['wine']);
  for (const s of suggestions) if (isObject(s)) raw.push(s);
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  for (const r of raw) {
    const id = typeof r['id'] === 'string' || typeof r['id'] === 'number' ? String(r['id']) : null;
    if (!id) throw new ProviderError('wineapi', 'format');
    if (seen.has(id)) continue;
    seen.add(id);
    const n = fromWineApiCandidate(r);
    candidates.push({
      provider: 'wineapi',
      providerId: id,
      fields: n.fields,
      untranslated: n.untranslated,
      imageUrl: null,
      detailed: false,
    });
  }
  return { candidates, visionDetails: isObject(body['visionDetails']) ? body['visionDetails'] : null };
}
