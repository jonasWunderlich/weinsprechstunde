import { Injectable } from '@angular/core';
import { Candidate } from '../assist.model';
import { fromVinofyi } from '../field-mapping';
import { ProviderError, fetchJson } from '../provider-error';

export const VINOFYI_BASE_URL = 'https://vinofyi.com/api/v1';
export const VINOFYI_MAX_RESULTS = 10;

/**
 * Client von vinofyi (kostenlos, ohne Schlüssel; im Browser getestet am 06.12.2026).
 * Liefert konkrete Weine ohne Jahrgang, Rebsorten und Bild.
 */
@Injectable({ providedIn: 'root' })
export class VinofyiProvider {
  readonly available = true;

  async search(query: string, signal?: AbortSignal): Promise<Candidate[]> {
    const url = `${VINOFYI_BASE_URL}/wines/?search=${encodeURIComponent(query)}`;
    const { body } = await fetchJson('vinofyi', url, { method: 'GET', headers: { Accept: 'application/json' } }, signal);
    return parseVinofyi(body);
  }
}

export function parseVinofyi(body: unknown): Candidate[] {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ProviderError('vinofyi', 'format');
  const results = (body as Record<string, unknown>)['results'];
  if (!Array.isArray(results)) throw new ProviderError('vinofyi', 'format');
  return results
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r))
    .slice(0, VINOFYI_MAX_RESULTS)
    .map((r) => {
      const n = fromVinofyi(r);
      return {
        provider: 'vinofyi' as const,
        providerId: r['id'] === undefined || r['id'] === null ? null : String(r['id']),
        fields: n.fields,
        untranslated: n.untranslated,
        imageUrl: null,
        detailed: true,
      };
    });
}
