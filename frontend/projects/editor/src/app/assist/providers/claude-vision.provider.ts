import { Injectable, inject } from '@angular/core';
import type Anthropic from '@anthropic-ai/sdk';

type Sdk = typeof import('@anthropic-ai/sdk');

/** Das SDK wird erst beim ersten Lesen geladen (hält das Start-Bundle klein). */
let sdkPromise: Promise<Sdk> | null = null;
function loadSdk(): Promise<Sdk> {
  sdkPromise ??= import('@anthropic-ai/sdk');
  return sdkPromise;
}
import { ApiKeyStore } from '../api-key-store';
import { MappedWine } from '../assist.model';
import { parseVintage } from '../field-mapping';
import { ProviderError, REQUEST_TIMEOUT_MS } from '../provider-error';
import { translateValue } from '../translations';

/** Vom Etikett gelesene Felder samt den als sicher gemeldeten Feldnamen. */
export interface LabelRead {
  fields: Partial<MappedWine>;
  sure: string[];
}

const LABEL_FIELDS = ['name', 'year', 'producer', 'country', 'origin', 'grape', 'type', 'quality', 'alcohol'] as const;

const nullable = (type: string) => ({ type: [type, 'null'] });

/** JSON-Schema der strukturierten Ausgabe (Req 7.2). */
export const LABEL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: nullable('string'),
    year: nullable('integer'),
    producer: nullable('string'),
    country: nullable('string'),
    origin: nullable('string'),
    grape: { type: 'array', items: { type: 'string' } },
    type: nullable('string'),
    quality: nullable('string'),
    alcohol: nullable('number'),
    sure_fields: { type: 'array', items: { type: 'string', enum: [...LABEL_FIELDS] } },
  },
  required: [...LABEL_FIELDS, 'sure_fields'],
};

/**
 * Regeln aus dem früheren Skript `import_wines_by_wineapi.py`, auf Deutsch und um das
 * `sure_fields`-Flag ergänzt.
 */
export const LABEL_PROMPT = `Du liest das Etikett einer Weinflasche auf dem Foto.

Gib nur zurück, was auf dem Etikett tatsächlich zu lesen ist:
- name: Produzent + Weinname + Lage, so wie auf dem Etikett geschrieben, ohne Jahrgang. Beispiel: "Keller Riesling Trocken".
- year: Jahrgang. Nie raten. Abfülljahr oder Gründungsjahr ist kein Jahrgang.
- producer: Weingut in Originalschreibweise.
- country: Land auf Deutsch (z. B. Deutschland, Frankreich, Italien).
- origin: Anbaugebiet oder Lage (z. B. Rheinhessen, Mosel, Barolo).
- grape: Rebsorten als Liste, leer wenn nicht genannt.
- type: einer von Rotwein, Weißwein, Rosé, Schaumwein, Süßwein, Likörwein; nur wenn erkennbar.
- quality: Qualitätsstufe (z. B. Spätlese, Großes Gewächs, DOCG).
- alcohol: Alkohol in % vol als Zahl.
- sure_fields: die Felder, die du klar und eindeutig lesen konntest.

Erfinde nichts. Was nicht lesbar ist, ist null. Leite nichts aus dem Aussehen der Flasche ab.
Wenn kein Weinetikett zu sehen ist, sind alle Felder null.`;

/** Liest ein Etikett mit einem Claude-Vision-Modell direkt aus dem Browser. */
@Injectable({ providedIn: 'root' })
export class ClaudeVisionProvider {
  private readonly keys = inject(ApiKeyStore);

  get available(): boolean {
    return this.keys.has('anthropic');
  }

  /** Erzeugt den SDK-Client; in Tests überschreibbar. */
  async createClient(apiKey: string): Promise<Pick<Anthropic, 'messages'>> {
    const { default: AnthropicClient } = await loadSdk();
    return new AnthropicClient({
      apiKey,
      dangerouslyAllowBrowser: true,
      maxRetries: 1,
      timeout: REQUEST_TIMEOUT_MS * 2,
    });
  }

  async read(image: Blob, model: string, signal?: AbortSignal): Promise<LabelRead> {
    const key = this.keys.get('anthropic');
    if (!key) throw new ProviderError('anthropic', 'auth');
    const data = await blobToBase64(image);
    let response: Anthropic.Message;
    try {
      const client = await this.createClient(key);
      response = await client.messages.create(
        {
          model,
          max_tokens: 4000,
          output_config: { effort: 'low', format: { type: 'json_schema', schema: LABEL_SCHEMA } },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
                { type: 'text', text: LABEL_PROMPT },
              ],
            },
          ],
        },
        { signal },
      );
    } catch (err) {
      throw mapSdkError(err, await loadSdk().catch(() => null), signal);
    }
    if (response.stop_reason === 'refusal') throw new ProviderError('anthropic', 'format');
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');
    try {
      return parseLabel(JSON.parse(text));
    } catch {
      throw new ProviderError('anthropic', 'format');
    }
  }
}

/** Normalisiert die strukturierte Ausgabe auf die Wein-Felder. */
export function parseLabel(raw: unknown): LabelRead {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('kein Objekt');
  const r = raw as Record<string, unknown>;
  const s = (k: string) => (typeof r[k] === 'string' && (r[k] as string).trim() !== '' ? (r[k] as string).trim() : undefined);
  const fields: Partial<MappedWine> = {};
  const name = s('name');
  if (name) fields.name = name;
  const year = parseVintage(r['year']);
  if (year !== undefined) fields.year = year;
  const producer = s('producer');
  if (producer) fields.producer = producer;
  const country = s('country');
  if (country) fields.country = translateValue('country', country);
  const origin = s('origin');
  if (origin) fields.origin = origin;
  if (Array.isArray(r['grape'])) {
    const grapes = r['grape'].filter((g): g is string => typeof g === 'string' && g.trim() !== '').map((g) => g.trim());
    if (grapes.length) fields.grape = [...new Set(grapes)];
  }
  const type = s('type');
  if (type) fields.type = translateValue('type', type);
  const quality = s('quality');
  if (quality) fields.quality = quality;
  if (typeof r['alcohol'] === 'number' && Number.isFinite(r['alcohol']) && r['alcohol'] > 0 && r['alcohol'] < 25) {
    fields.alcohol = r['alcohol'];
  }
  const sure = Array.isArray(r['sure_fields'])
    ? r['sure_fields'].filter((f): f is string => typeof f === 'string' && f in fields)
    : [];
  return { fields, sure };
}

export function mapSdkError(err: unknown, sdk: Sdk | null, signal?: AbortSignal): ProviderError {
  if (signal?.aborted) return new ProviderError('anthropic', 'aborted');
  if (err instanceof ProviderError) return err;
  if (!sdk) return new ProviderError('anthropic', 'network');
  const Anthropic = sdk.default;
  if (err instanceof Anthropic.APIConnectionTimeoutError) return new ProviderError('anthropic', 'timeout');
  if (err instanceof Anthropic.APIConnectionError) return new ProviderError('anthropic', 'network');
  if (err instanceof Anthropic.APIError) {
    const status = err.status ?? null;
    if (status === 401 || status === 403) return new ProviderError('anthropic', 'auth', status);
    if (status === 429) {
      const ra = err.headers?.get?.('retry-after');
      return new ProviderError('anthropic', 'rate', 429, ra ? Number(ra) || null : null);
    }
    if (status === 413) return new ProviderError('anthropic', 'too-large', 413);
    return new ProviderError('anthropic', 'status', status);
  }
  return new ProviderError('anthropic', 'network');
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}
