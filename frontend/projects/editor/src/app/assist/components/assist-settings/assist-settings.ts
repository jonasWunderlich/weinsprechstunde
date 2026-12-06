import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ApiKeyName, ApiKeyStore } from '../../api-key-store';
import { AssistUiService } from '../../assist-ui.service';
import { SearchProviderId } from '../../assist.model';
import { DEFAULT_FALLBACK_MODEL, DEFAULT_VISION_MODEL, ProviderSettings } from '../../provider-settings';
import { WineApiUsage } from '../../wineapi-usage';

/**
 * Dialog „API-Einstellungen“ (Spec wineapi-search Req 1, 16.1): Schlüssel eintragen und
 * entfernen (nur maskiert angezeigt), aktive Such-APIs, Modell-IDs, WineAPI im Wizard
 * und Monatszähler der WineAPI-Anfragen.
 */
@Component({
  selector: 'app-assist-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './assist-settings.html',
  styleUrl: './assist-settings.scss',
})
export class AssistSettingsComponent {
  readonly ui = inject(AssistUiService);
  readonly keys = inject(ApiKeyStore);
  readonly settings = inject(ProviderSettings);
  readonly usage = inject(WineApiUsage);

  readonly keyRows: { id: ApiKeyName; label: string }[] = [
    { id: 'wineapi', label: 'WineAPI (wineapi.io)' },
    { id: 'anthropic', label: 'Claude (Etikett lesen)' },
  ];
  readonly defaultVision = DEFAULT_VISION_MODEL;
  readonly defaultFallback = DEFAULT_FALLBACK_MODEL;

  /** Eingabe je Schlüssel (wird nach dem Speichern geleert). */
  readonly drafts = signal<Record<ApiKeyName, string>>({ wineapi: '', anthropic: '' });
  readonly messages = signal<Record<ApiKeyName, string | null>>({ wineapi: null, anthropic: null });

  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');

  constructor() {
    void this.keys.load();
    void this.usage.load();
    effect(() => {
      if (this.ui.settingsOpen()) this.dialog()?.nativeElement.focus();
    });
  }

  setDraft(name: ApiKeyName, value: string): void {
    this.drafts.update((d) => ({ ...d, [name]: value }));
  }

  async saveKey(name: ApiKeyName): Promise<void> {
    try {
      await this.keys.save(name, this.drafts()[name]);
      this.drafts.update((d) => ({ ...d, [name]: '' }));
      this.messages.update((m) => ({ ...m, [name]: 'Gespeichert.' }));
    } catch (err) {
      this.messages.update((m) => ({ ...m, [name]: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.' }));
    }
  }

  async clearKey(name: ApiKeyName): Promise<void> {
    await this.keys.clear(name);
    this.messages.update((m) => ({ ...m, [name]: 'Entfernt.' }));
  }

  toggleProvider(id: SearchProviderId, on: boolean): void {
    this.settings.toggleProvider(id, on);
  }

  setModel(which: 'visionModel' | 'fallbackModel', value: string): void {
    const v = value.trim();
    this.settings.update({
      [which]: v === '' ? (which === 'visionModel' ? DEFAULT_VISION_MODEL : DEFAULT_FALLBACK_MODEL) : v,
    });
  }

  setFlag(which: 'wizardUseWineApi' | 'wizardWineApiImage', on: boolean): void {
    this.settings.update({ [which]: on });
  }

  close(): void {
    this.ui.closeSettings();
  }
}
