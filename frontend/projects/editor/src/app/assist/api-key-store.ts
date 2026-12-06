import { Injectable, computed, inject, signal } from '@angular/core';
import { AssistStorage } from './assist-storage';

export type ApiKeyName = 'wineapi' | 'anthropic';

export const MAX_KEY_LENGTH = 256;

/** Prüft einen einzugebenden Schlüssel (Req 1.2): nach `trim` 1–256 Zeichen. */
export function validateApiKey(raw: string): { ok: true; key: string } | { ok: false; error: string } {
  const key = raw.trim();
  if (key === '') return { ok: false, error: 'Bitte einen Schlüssel eingeben.' };
  if (key.length > MAX_KEY_LENGTH) {
    return { ok: false, error: `Der Schlüssel ist zu lang (höchstens ${MAX_KEY_LENGTH} Zeichen).` };
  }
  return { ok: true, key };
}

/**
 * Hält die API-Schlüssel dauerhaft im Browser des Geräts (Req 1). Die Schlüssel werden
 * nur hier und im Auth-Header der jeweiligen Anfrage verwendet, nie in Dateien oder
 * Meldungen (Req 1.6).
 */
@Injectable({ providedIn: 'root' })
export class ApiKeyStore {
  private readonly storage = inject(AssistStorage);
  private readonly keys = signal<Record<ApiKeyName, string | null>>({ wineapi: null, anthropic: null });
  private loaded: Promise<void> | null = null;

  readonly hasWineApiKey = computed(() => this.keys().wineapi !== null);
  readonly hasAnthropicKey = computed(() => this.keys().anthropic !== null);

  /** Lädt die Schlüssel einmalig aus dem Speicher. */
  load(): Promise<void> {
    this.loaded ??= (async () => {
      const [wineapi, anthropic] = await Promise.all([
        this.storage.get<string>('key:wineapi'),
        this.storage.get<string>('key:anthropic'),
      ]);
      this.keys.set({ wineapi, anthropic });
    })();
    return this.loaded;
  }

  has(name: ApiKeyName): boolean {
    return this.keys()[name] !== null;
  }

  /** Liefert den Schlüssel für den Auth-Header oder `null`. */
  get(name: ApiKeyName): string | null {
    return this.keys()[name];
  }

  /** Speichert einen gültigen Schlüssel; wirft bei ungültiger Eingabe, ohne zu ändern. */
  async save(name: ApiKeyName, raw: string): Promise<void> {
    const v = validateApiKey(raw);
    if ('error' in v) throw new Error(v.error);
    await this.storage.set(`key:${name}`, v.key);
    this.keys.update((k) => ({ ...k, [name]: v.key }));
  }

  async clear(name: ApiKeyName): Promise<void> {
    await this.storage.delete(`key:${name}`);
    this.keys.update((k) => ({ ...k, [name]: null }));
  }
}
