import { Injectable, signal } from '@angular/core';

/** Öffnungszustand der Assistenten-Dialoge (Einstellungen). */
@Injectable({ providedIn: 'root' })
export class AssistUiService {
  readonly settingsOpen = signal(false);

  openSettings(): void {
    this.settingsOpen.set(true);
  }

  closeSettings(): void {
    this.settingsOpen.set(false);
  }
}
