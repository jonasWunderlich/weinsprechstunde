import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiKeyStore } from './api-key-store';
import { Candidate, ProviderResult, SearchProviderId } from './assist.model';
import { ProviderSettings } from './provider-settings';
import { ProviderError } from './provider-error';
import { VinofyiProvider } from './providers/vinofyi.provider';
import { WineApiProvider } from './providers/wine-api.provider';

export const MIN_QUERY = 2;
export const MAX_QUERY = 200;

/** Zustand eines Providers für die Anzeige am Namensfeld (Req 1.5). */
export interface ProviderStatus {
  id: SearchProviderId;
  label: string;
  active: boolean;
  /** `false`, wenn ein nötiger Schlüssel fehlt. */
  usable: boolean;
}

/**
 * Suche über das Namensfeld (Spec wineapi-search Req 2/3). Je WineEditor eine Instanz:
 * hält die Trefferliste des gerade geöffneten Weins. Anfragen gehen nur auf
 * ausdrückliche Auslösung raus; eine neue Suche oder {@link reset} verwirft die
 * Antworten der vorherigen (latest-wins).
 */
@Injectable()
export class AssistService {
  private readonly settings = inject(ProviderSettings);
  private readonly keys = inject(ApiKeyStore);
  private readonly wineApi = inject(WineApiProvider);
  private readonly vinofyi = inject(VinofyiProvider);

  private token = 0;
  private ctrl: AbortController | null = null;

  readonly running = signal(false);
  readonly results = signal<ProviderResult[] | null>(null);
  readonly query = signal<string>('');

  readonly providers = computed<ProviderStatus[]>(() => {
    const active = this.settings.settings().activeProviders;
    return [
      { id: 'wineapi', label: 'WineAPI', active: active.includes('wineapi'), usable: this.keys.hasWineApiKey() },
      { id: 'vinofyi', label: 'vinofyi', active: active.includes('vinofyi'), usable: true },
    ];
  });

  /** Mindestens ein aktiver Provider ist nutzbar (Req 2.2). */
  readonly anyUsable = computed(() => this.providers().some((p) => p.active && p.usable));

  /** Alle Kandidaten der letzten Suche, WineAPI zuerst. */
  readonly candidates = computed<Candidate[]>(() => (this.results() ?? []).flatMap((r) => r.candidates));

  canSearch(text: string): boolean {
    const t = text.trim();
    return t.length >= MIN_QUERY && t.length <= MAX_QUERY && this.anyUsable() && !this.running();
  }

  async search(text: string): Promise<void> {
    if (!this.canSearch(text)) return;
    const query = text.trim();
    this.ctrl?.abort();
    const ctrl = new AbortController();
    this.ctrl = ctrl;
    const token = ++this.token;
    this.running.set(true);
    this.query.set(query);
    const active = this.providers().filter((p) => p.active && p.usable);
    const results = await Promise.all(
      active.map(async (p): Promise<ProviderResult> => {
        try {
          const candidates =
            p.id === 'wineapi'
              ? await this.wineApi.searchText(query, ctrl.signal)
              : await this.vinofyi.search(query, ctrl.signal);
          return { provider: p.id, candidates, error: null };
        } catch (err) {
          return { provider: p.id, candidates: [], error: errorText(err) };
        }
      }),
    );
    if (token !== this.token) return; // Wein gewechselt oder neue Suche (Req 2.7)
    this.results.set(results);
    this.running.set(false);
  }

  /** Lädt die Details eines WineAPI-Kandidaten (Bild, Zusatzfelder) und ersetzt ihn. */
  async loadDetails(candidate: Candidate): Promise<Candidate> {
    if (candidate.provider !== 'wineapi' || candidate.detailed) return candidate;
    const token = this.token;
    const detailed = await this.wineApi.details(candidate);
    if (token === this.token) {
      this.results.update((rs) =>
        (rs ?? []).map((r) => ({
          ...r,
          candidates: r.candidates.map((c) => (c === candidate ? detailed : c)),
        })),
      );
    }
    return detailed;
  }

  /** Verwirft laufende und angezeigte Suchen (Weinwechsel, Req 2.7/5.10). */
  reset(): void {
    this.token++;
    this.ctrl?.abort();
    this.ctrl = null;
    this.running.set(false);
    this.results.set(null);
    this.query.set('');
  }
}

export function errorText(err: unknown): string {
  if (err instanceof ProviderError) return err.message;
  return 'Unbekannter Fehler bei der Anfrage.';
}
