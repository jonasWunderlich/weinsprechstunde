import { Injectable } from '@angular/core';

const DB_NAME = 'weinsprechstunde-assist';
const STORE_NAME = 'kv';

/**
 * Schlüssel-Wert-Speicher des Assistenten im Browser (IndexedDB, eigene Datenbank neben
 * dem Ordner-Handle). Hält API-Schlüssel und den WineAPI-Zähler dauerhaft auf dem Gerät.
 * Ohne IndexedDB (Tests/jsdom) fällt er auf einen In-Memory-Speicher zurück.
 */
@Injectable({ providedIn: 'root' })
export class AssistStorage {
  private readonly memory = new Map<string, unknown>();
  private db: Promise<IDBDatabase> | null = null;

  private get persistent(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  private openDb(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) req.result.createObjectStore(STORE_NAME);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  }

  private async tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.openDb();
    return new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.persistent) return (this.memory.get(key) as T | undefined) ?? null;
    const v = await this.tx<unknown>('readonly', (s) => s.get(key) as IDBRequest<unknown>);
    return (v as T | undefined) ?? null;
  }

  async set(key: string, value: unknown): Promise<void> {
    if (!this.persistent) {
      this.memory.set(key, value);
      return;
    }
    await this.tx('readwrite', (s) => s.put(value, key));
  }

  async delete(key: string): Promise<void> {
    if (!this.persistent) {
      this.memory.delete(key);
      return;
    }
    await this.tx('readwrite', (s) => s.delete(key));
  }
}
