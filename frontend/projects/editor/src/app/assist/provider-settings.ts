import { Injectable, signal } from '@angular/core';
import { SearchProviderId } from './assist.model';

const COOKIE_NAME = 'ws_assist';

export const DEFAULT_VISION_MODEL = 'claude-haiku-5-5';
export const DEFAULT_FALLBACK_MODEL = 'claude-sonnet-5-5';

export interface AssistSettings {
  /** Aktive Such-Provider am Namensfeld (Req 1.4, beide standardmäßig an). */
  activeProviders: SearchProviderId[];
  visionModel: string;
  fallbackModel: string;
  /** WineAPI im Wizard nutzen (Req 16.2, Standard an). */
  wizardUseWineApi: boolean;
  /** WineAPI-Bildsuche als letzte Stufe (Req 16.2, Standard aus). */
  wizardWineApiImage: boolean;
}

export const DEFAULT_SETTINGS: AssistSettings = {
  activeProviders: ['wineapi', 'vinofyi'],
  visionModel: DEFAULT_VISION_MODEL,
  fallbackModel: DEFAULT_FALLBACK_MODEL,
  wizardUseWineApi: true,
  wizardWineApiImage: false,
};

/** Liest ein JSON-Cookie robust; ungültige Werte ergeben die Defaults. */
export function parseSettings(raw: string | null): AssistSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<AssistSettings>;
    const providers = Array.isArray(parsed.activeProviders)
      ? parsed.activeProviders.filter((p): p is SearchProviderId => p === 'wineapi' || p === 'vinofyi')
      : DEFAULT_SETTINGS.activeProviders;
    return {
      activeProviders: providers,
      visionModel: typeof parsed.visionModel === 'string' && parsed.visionModel ? parsed.visionModel : DEFAULT_VISION_MODEL,
      fallbackModel:
        typeof parsed.fallbackModel === 'string' && parsed.fallbackModel ? parsed.fallbackModel : DEFAULT_FALLBACK_MODEL,
      wizardUseWineApi: typeof parsed.wizardUseWineApi === 'boolean' ? parsed.wizardUseWineApi : true,
      wizardWineApiImage: typeof parsed.wizardWineApiImage === 'boolean' ? parsed.wizardWineApiImage : false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Provider-Auswahl und Modell-IDs (Req 1.4), im Cookie `ws_assist` wie die übrigen
 * Benutzereinstellungen. Enthält nie Schlüssel.
 */
@Injectable({ providedIn: 'root' })
export class ProviderSettings {
  private readonly _settings = signal<AssistSettings>(parseSettings(readCookie(COOKIE_NAME)));
  readonly settings = this._settings.asReadonly();

  update(patch: Partial<AssistSettings>): void {
    const next = { ...this._settings(), ...patch };
    this._settings.set(next);
    if (typeof document !== 'undefined') {
      const value = encodeURIComponent(JSON.stringify(next));
      document.cookie = `${COOKIE_NAME}=${value}; path=/; max-age=31536000; SameSite=Strict`;
    }
  }

  toggleProvider(id: SearchProviderId, on: boolean): void {
    const current = this._settings().activeProviders.filter((p) => p !== id);
    this.update({ activeProviders: on ? [...current, id] : current });
  }

  isActive(id: SearchProviderId): boolean {
    return this._settings().activeProviders.includes(id);
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? match[1] : null;
}
