import { Injectable, inject, signal } from '@angular/core';
import { AssistStorage } from './assist-storage';

/** Monatsschlüssel `JJJJ-MM`. */
export function monthKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Zählt WineAPI-Anfragen je Kalendermonat im Browser (Req 16.1), damit der freie
 * Schlüssel nicht unbemerkt aufgebraucht wird.
 */
@Injectable({ providedIn: 'root' })
export class WineApiUsage {
  private readonly storage = inject(AssistStorage);
  private readonly _count = signal(0);
  readonly count = this._count.asReadonly();
  private month = monthKey();
  private loaded: Promise<void> | null = null;

  load(): Promise<void> {
    this.loaded ??= this.storage.get<number>(`usage:${this.month}`).then((n) => this._count.set(n ?? 0));
    return this.loaded;
  }

  async increment(now: Date = new Date()): Promise<void> {
    await this.load();
    const m = monthKey(now);
    if (m !== this.month) {
      this.month = m;
      this._count.set(0);
    }
    this._count.update((n) => n + 1);
    await this.storage.set(`usage:${this.month}`, this._count());
  }
}
