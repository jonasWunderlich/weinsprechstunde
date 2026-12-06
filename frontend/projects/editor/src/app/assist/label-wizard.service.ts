import { Injectable, computed, inject, signal } from '@angular/core';
import { Wine, isPresent } from '@weinsprechstunde/shared';
import { ArchiveService } from '../services/archive.service';
import { EditorStateService } from '../services/editor-state.service';
import {
  ConflictError,
  FileSystemAccessService,
  ImageEntry,
  WineEntry,
} from '../services/file-system-access.service';
import { FromImageService } from '../services/from-image.service';
import { ApiKeyStore } from './api-key-store';
import { Candidate, MAPPED_FIELDS, MappedField, MappedWine } from './assist.model';
import { mergeEmptyFields, SourceLayer, today } from './field-mapping';
import { ProviderError } from './provider-error';
import { ProviderSettings } from './provider-settings';
import { ClaudeVisionProvider } from './providers/claude-vision.provider';
import { VinofyiProvider } from './providers/vinofyi.provider';
import { WineApiProvider } from './providers/wine-api.provider';
import { RecognitionDeps, RecognitionResult, recognize } from './recognition';
import { CropRect, Rotation, makeWorkImage } from './work-image';

/** Ein Bild im Wizard: Bild ohne JSON oder angelegter Wein mit Bild, aber ohne Namen. */
export interface WizardItem {
  id: string;
  image: ImageEntry;
  /** Gesetzt bei angelegten Weinen ohne Namen. */
  entry: WineEntry | null;
  rotation: Rotation;
  crop: CropRect | null;
}

export interface WizardResult {
  item: WizardItem;
  status: 'wartet' | 'läuft' | 'fertig' | 'fehler';
  recognition: RecognitionResult | null;
  error: string | null;
  /** Vom Benutzer gewählter Katalogtreffer (Req 8.3); Standard: zugeordneter Treffer. */
  chosen: Candidate | null;
  /** Vom Benutzer geänderte Felder, haben Vorrang. */
  edits: Partial<MappedWine>;
  checked: boolean;
  /** Object-URL des Arbeitsbildes (gedreht/zugeschnitten) für die große Ansicht. */
  preview?: string | null;
}

export type WizardStep = 'auswahl' | 'vorbereitung' | 'erkennung' | 'ergebnis' | 'fertig';

export interface ApplySummary {
  created: number;
  completed: number;
  skipped: string[];
  errors: string[];
}

/** Höchstens so viele Bilder gleichzeitig (Req 7.5). */
export const MAX_PARALLEL = 2;
/** Mindestabstand zwischen WineAPI-Anfragen (Req 16.3). */
export const WINEAPI_GAP_MS = 1000;
/** Wartezeit bei 429 ohne `Retry-After`. */
export const DEFAULT_RATE_WAIT_S = 30;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Kandidaten des Wizards aus dem Scan (Req 5.1). */
export function wizardCandidates(entries: WineEntry[], images: ImageEntry[]): WizardItem[] {
  const byPath = new Map(images.map((i) => [i.path, i]));
  const items: WizardItem[] = images
    .filter((i) => !i.assigned)
    .map((image) => ({ id: image.path, image, entry: null, rotation: 0, crop: null }));
  for (const entry of entries) {
    if (entry.broken || !entry.wine || isPresent(entry.wine.name) || !isPresent(entry.wine.image)) continue;
    const image = byPath.get([...entry.dirSegments, String(entry.wine.image)].join('/'));
    if (image) items.push({ id: entry.path, image, entry, rotation: 0, crop: null });
  }
  return items.sort((a, b) => b.image.date - a.image.date);
}

/** Endgültige Felder eines Ergebnisses: Änderungen > Etikett > Katalogtreffer (Req 8.5). */
export function resultLayers(r: WizardResult): SourceLayer[] {
  const layers: SourceLayer[] = [];
  if (Object.keys(r.edits).length) layers.push({ fields: r.edits, source: 'manual' });
  if (r.recognition) layers.push({ fields: r.recognition.label, source: 'label' });
  if (r.chosen) {
    layers.push({
      fields: r.chosen.fields,
      source: r.chosen.provider === 'label' ? 'label' : r.chosen.provider,
      id: r.chosen.providerId,
    });
  }
  return layers;
}

/** Vorschau der Werte, die ein Ergebnis eintragen würde. */
export function previewFields(r: WizardResult): Partial<Record<MappedField, unknown>> {
  const merged = mergeEmptyFields({} as Wine, resultLayers(r), today()).wine as Record<string, unknown>;
  const out: Partial<Record<MappedField, unknown>> = {};
  for (const f of MAPPED_FIELDS) if (merged[f] !== undefined) out[f] = merged[f];
  return out;
}

/**
 * Etiketten-Wizard (Spec wineapi-search Req 5–8, 16): Auswahl, Vorbereitung, gestufte
 * Erkennung mit Drosselung und Ergebnisliste. Geschrieben wird erst beim Übernehmen.
 */
@Injectable({ providedIn: 'root' })
export class LabelWizardService {
  private readonly state = inject(EditorStateService);
  private readonly fsa = inject(FileSystemAccessService);
  private readonly fromImage = inject(FromImageService);
  private readonly archive = inject(ArchiveService);
  private readonly keys = inject(ApiKeyStore);
  private readonly settings = inject(ProviderSettings);
  private readonly vision = inject(ClaudeVisionProvider);
  private readonly wineApi = inject(WineApiProvider);
  private readonly vinofyi = inject(VinofyiProvider);

  readonly isOpen = signal(false);
  readonly single = signal(false);
  readonly step = signal<WizardStep>('auswahl');
  readonly items = signal<WizardItem[]>([]);
  readonly selected = signal<Set<string>>(new Set());
  readonly results = signal<WizardResult[]>([]);
  readonly notice = signal<string | null>(null);
  readonly pausedUntil = signal<number | null>(null);
  readonly summary = signal<ApplySummary | null>(null);
  readonly busy = signal(false);
  /** Drittanbieter-Hinweis in dieser Sitzung bestätigt (Req 5.6). */
  readonly privacyAccepted = signal(false);

  private abort: AbortController | null = null;
  private wineApiDisabled = false;
  private wineApiQueue: Promise<void> = Promise.resolve();

  readonly selectedItems = computed(() => this.items().filter((i) => this.selected().has(i.id)));
  readonly done = computed(() => this.results().filter((r) => r.status === 'fertig' || r.status === 'fehler').length);
  readonly checkedCount = computed(() => this.results().filter((r) => r.checked).length);

  /** Höchstzahl an Anfragen je Lauf für die Anzeige vor dem Start (Req 5.5/16.2). */
  readonly estimate = computed(() => {
    const n = this.selectedItems().length;
    const s = this.settings.settings();
    const claude = this.keys.hasAnthropicKey() ? 2 * n : 0;
    const wineApi =
      this.keys.hasWineApiKey() && s.wizardUseWineApi
        ? (this.keys.hasAnthropicKey() ? 2 * n : 0) + (s.wizardWineApiImage ? n : 0)
        : 0;
    // Richtwert ungünstigster Fall: Haiku ≈ 0,0002 $, Sonnet ≈ 0,004 $ je Bild.
    const dollars = this.keys.hasAnthropicKey() ? n * (0.0002 + 0.004) : 0;
    return { images: n, claude, wineApi, dollars };
  });

  /** Öffnet den Wizard mit allen Bildern ohne Daten; nichts ist vorausgewählt (Req 5.1). */
  openAll(): void {
    const items = wizardCandidates(this.state.entries(), this.state.images());
    this.reset(items, false);
    this.selected.set(new Set());
  }

  /** Öffnet den Wizard für einen einzelnen Wein, ohne Auswahlstufe (Req 5.2). */
  openSingle(image: ImageEntry, entry: WineEntry | null): void {
    const item: WizardItem = { id: entry?.path ?? image.path, image, entry, rotation: 0, crop: null };
    this.reset([item], true);
    this.selected.set(new Set([item.id]));
    this.step.set('vorbereitung');
  }

  private reset(items: WizardItem[], single: boolean): void {
    this.abort?.abort();
    this.revokePreviews(this.results());
    this.items.set(items);
    this.single.set(single);
    this.results.set([]);
    this.summary.set(null);
    this.notice.set(null);
    this.pausedUntil.set(null);
    this.step.set('auswahl');
    this.isOpen.set(true);
  }

  close(): void {
    this.abort?.abort();
    this.isOpen.set(false);
    this.revokePreviews(this.results());
    this.results.set([]);
  }

  private revokePreviews(results: WizardResult[]): void {
    for (const r of results) if (r.preview) URL.revokeObjectURL(r.preview);
  }

  // ── Auswahl ────────────────────────────────────────────────────────────────

  toggle(id: string, on?: boolean): void {
    this.selected.update((s) => {
      const next = new Set(s);
      const want = on ?? !next.has(id);
      if (want) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /** Umschalt-Klick: Bereich zwischen zwei Kacheln setzen. */
  selectRange(fromId: string, toId: string, on: boolean): void {
    const ids = this.items().map((i) => i.id);
    const a = ids.indexOf(fromId);
    const b = ids.indexOf(toId);
    if (a < 0 || b < 0) return;
    const [lo, hi] = a < b ? [a, b] : [b, a];
    this.selected.update((s) => {
      const next = new Set(s);
      for (const id of ids.slice(lo, hi + 1)) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  /** Setzt die Auswahl (Rechteck-Auswahl); unbekannte IDs werden ignoriert. */
  setSelection(ids: Iterable<string>): void {
    const known = new Set(this.items().map((i) => i.id));
    this.selected.set(new Set([...ids].filter((id) => known.has(id))));
  }

  selectAll(on: boolean): void {
    this.selected.set(on ? new Set(this.items().map((i) => i.id)) : new Set());
  }

  /** Archiviert die Auswahl über den bestehenden Archivpfad (Req 5.4). */
  async archiveSelected(): Promise<void> {
    const targets = this.selectedItems();
    if (targets.length === 0) return;
    this.busy.set(true);
    const failed: string[] = [];
    const archived = new Set<string>();
    for (const item of targets) {
      try {
        if (item.entry) await this.archive.archiveEntry(item.entry);
        else await this.archive.archiveImage(item.image);
        archived.add(item.id);
      } catch (err) {
        failed.push(`${item.image.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    this.items.update((list) => list.filter((i) => !archived.has(i.id)));
    this.selected.update((s) => new Set([...s].filter((id) => !archived.has(id))));
    this.notice.set(
      failed.length
        ? `${archived.size} archiviert, ${failed.length} fehlgeschlagen: ${failed.join('; ')}`
        : `${archived.size} archiviert.`,
    );
    this.busy.set(false);
    await this.state.refresh();
  }

  // ── Vorbereitung ───────────────────────────────────────────────────────────

  updateItem(id: string, patch: Partial<Pick<WizardItem, 'rotation' | 'crop'>>): void {
    this.items.update((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  // ── Erkennung ──────────────────────────────────────────────────────────────

  /** Startet die Erkennung für die Auswahl (oder nur die übergebenen IDs). */
  async run(onlyIds?: string[]): Promise<void> {
    const targets = onlyIds
      ? this.items().filter((i) => onlyIds.includes(i.id))
      : this.selectedItems();
    if (targets.length === 0) return;
    this.abort?.abort();
    const abort = new AbortController();
    this.abort = abort;
    this.wineApiDisabled = false;
    this.notice.set(null);
    await Promise.all([this.keys.load()]);

    // Ergebnisse anlegen bzw. bei Wiederholung ersetzen.
    const fresh = (item: WizardItem): WizardResult => ({
      item,
      status: 'wartet',
      recognition: null,
      error: null,
      chosen: null,
      edits: {},
      checked: false,
    });
    if (onlyIds) {
      this.revokePreviews(this.results().filter((r) => onlyIds.includes(r.item.id)));
      this.results.update((rs) =>
        rs.map((r) => {
          const item = targets.find((t) => t.id === r.item.id);
          return item ? fresh(item) : r;
        }),
      );
    } else {
      this.revokePreviews(this.results());
      this.results.set(targets.map(fresh));
    }
    this.step.set('erkennung');

    const deps = this.deps(abort.signal);
    const queue = [...targets];
    const worker = async () => {
      while (queue.length > 0 && !abort.signal.aborted) {
        const item = queue.shift()!;
        await this.recognizeItem(item, deps, abort.signal);
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, targets.length) }, worker));
    } finally {
      this.pausedUntil.set(null);
      if (!abort.signal.aborted || this.results().some((r) => r.status === 'fertig')) {
        this.step.set('ergebnis');
      }
    }
  }

  /** Bricht die Erkennung ab; fertige Ergebnisse bleiben erhalten (Req 7.5). */
  cancel(): void {
    this.abort?.abort();
    this.results.update((rs) =>
      rs.map((r) => (r.status === 'wartet' || r.status === 'läuft' ? { ...r, status: 'fehler', error: 'Abgebrochen.' } : r)),
    );
    this.step.set('ergebnis');
  }

  private setResult(id: string, patch: Partial<WizardResult>): void {
    this.results.update((rs) => rs.map((r) => (r.item.id === id ? { ...r, ...patch } : r)));
  }

  private async recognizeItem(item: WizardItem, deps: RecognitionDeps, signal: AbortSignal): Promise<void> {
    this.setResult(item.id, { status: 'läuft' });
    try {
      const file = await this.fsa.readFile(item.image.path);
      const work = await makeWorkImage(file, item.rotation, item.crop);
      const preview = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(work) : null;
      this.setResult(item.id, { preview });
      const recognition = await recognize(work, deps, (err) => isFatal(err));
      if (signal.aborted) return;
      this.setResult(item.id, {
        status: 'fertig',
        recognition,
        chosen: recognition.matched,
        checked: recognition.verdict === 'wahrscheinlich',
        error: recognition.verdict === 'nicht erkannt' && recognition.notes.length ? recognition.notes.join(' ') : null,
      });
    } catch (err) {
      if (signal.aborted) return;
      const msg = err instanceof Error ? err.message : String(err);
      this.setResult(item.id, { status: 'fehler', error: msg });
      if (err instanceof ProviderError && err.provider === 'anthropic' && err.kind === 'auth') {
        this.notice.set(`${msg} Bitte den Claude-Schlüssel in den Einstellungen prüfen.`);
        this.abort?.abort();
      }
    }
  }

  /** Provider-Funktionen für einen Lauf, mit Drosselung und 429-Behandlung. */
  private deps(signal: AbortSignal): RecognitionDeps {
    const s = this.settings.settings();
    const models = this.vision.available ? [s.visionModel, s.fallbackModel].filter((m, i, a) => a.indexOf(m) === i) : [];
    if (!this.vision.available) {
      this.notice.set('Kein Claude-Schlüssel hinterlegt: Etiketten werden nicht gelesen.');
    }
    const wineApiOk = () => this.wineApi.available && s.wizardUseWineApi && !this.wineApiDisabled;
    return {
      models,
      readLabel: (image, model) => this.withRateRetry(() => this.vision.read(image, model, signal), signal),
      searchVinofyi: s.activeProviders.includes('vinofyi')
        ? (name) => this.vinofyi.search(name, signal)
        : null,
      searchWineApi: () =>
        wineApiOk() ? (name) => this.throttledWineApi(() => this.wineApi.searchText(name, signal)) : null,
      identifyImage: () =>
        wineApiOk() && s.wizardWineApiImage
          ? (image) =>
              this.throttledWineApi(async () => (await this.wineApi.identifyImage(image, signal)).candidates)
          : null,
    };
  }

  /** WineAPI seriell mit ≥ 1 s Abstand; 429/401 schalten sie für den Lauf ab (Req 16.3/16.4). */
  private throttledWineApi(call: () => Promise<Candidate[]>): Promise<Candidate[]> {
    const run = this.wineApiQueue.then(async (): Promise<Candidate[]> => {
      if (this.wineApiDisabled) return [];
      try {
        return await call();
      } catch (err) {
        if (err instanceof ProviderError && (err.kind === 'rate' || err.kind === 'auth')) {
          this.wineApiDisabled = true;
          this.notice.set(
            err.kind === 'rate'
              ? 'WineAPI-Limit erreicht, Rest nur per Etikett erkannt.'
              : `${err.message} WineAPI ist für diesen Lauf abgeschaltet.`,
          );
          return [];
        }
        throw err;
      } finally {
        await sleep(WINEAPI_GAP_MS);
      }
    });
    this.wineApiQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /** Bei 429 von Claude pausieren und erneut versuchen (höchstens 3 Versuche, Req 7.6). */
  private async withRateRetry<T>(call: () => Promise<T>, signal: AbortSignal): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await call();
      } catch (err) {
        if (!(err instanceof ProviderError) || err.kind !== 'rate' || attempt >= 3 || signal.aborted) throw err;
        const wait = (err.retryAfter ?? DEFAULT_RATE_WAIT_S) * 1000;
        this.pausedUntil.set(Date.now() + wait);
        await sleep(wait);
        this.pausedUntil.set(null);
      }
    }
  }

  // ── Ergebnisliste ──────────────────────────────────────────────────────────

  setChecked(id: string, on: boolean): void {
    this.setResult(id, { checked: on });
  }

  choose(id: string, candidate: Candidate | null): void {
    this.setResult(id, { chosen: candidate });
  }

  edit(id: string, field: MappedField, value: string): void {
    this.results.update((rs) =>
      rs.map((r) => {
        if (r.item.id !== id) return r;
        const edits = { ...r.edits } as Record<string, unknown>;
        const v = value.trim();
        if (v === '') delete edits[field];
        else if (field === 'year') {
          const n = Number(v);
          if (Number.isInteger(n)) edits[field] = n;
        } else edits[field] = v;
        return { ...r, edits: edits as Partial<MappedWine> };
      }),
    );
  }

  /**
   * Übernimmt die angehakten Ergebnisse (Req 8.5–8.8): Bild ohne JSON → neue JSON neben
   * dem Bild; angelegter Wein → nur leere Felder füllen. Nie eine JSON ersetzen. Danach
   * wird die Editor-Liste neu eingelesen.
   */
  async apply(): Promise<void> {
    const chosen = this.results().filter((r) => r.checked && r.recognition);
    if (chosen.length === 0) return;
    this.busy.set(true);
    const summary: ApplySummary = { created: 0, completed: 0, skipped: [], errors: [] };
    /** Pfad des zuletzt geschriebenen Eintrags (für den Einzelstart aus dem Formular). */
    let writtenPath: string | null = null;
    const date = today();
    for (const r of chosen) {
      try {
        let result = r;
        if (r.chosen?.provider === 'wineapi' && !r.chosen.detailed && this.wineApi.available) {
          try {
            result = { ...r, chosen: await this.wineApi.details(r.chosen) };
          } catch {
            // Details fehlen: mit den Feldern des Suchtreffers weiter (Req 4.7).
          }
        }
        const layers = resultLayers(result);
        if (r.item.entry) {
          const fresh = await this.fsa.readJson(r.item.entry.path);
          const merged = mergeEmptyFields(fresh.wine, layers, date);
          if (merged.filled.length === 0) {
            summary.skipped.push(`${r.item.image.name}: nichts zu ergänzen`);
            continue;
          }
          await this.fsa.writeJson(r.item.entry.path, merged.wine, fresh.lastModified);
          writtenPath = r.item.entry.path;
          summary.completed++;
        } else {
          const base: Record<string, unknown> = {};
          const tastingDate = await this.fsa.readImageExifDate(r.item.image.path).catch(() => null);
          if (tastingDate) base['tasting_date'] = tastingDate;
          const merged = mergeEmptyFields(base as Wine, layers, date);
          if (!isPresent(merged.wine.name)) {
            summary.skipped.push(`${r.item.image.name}: kein Name`);
            continue;
          }
          const created = await this.fromImage.createDraft(r.item.image, merged.wine);
          writtenPath = created.path;
          summary.created++;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (err instanceof ConflictError || /existiert bereits/.test(msg)) {
          summary.skipped.push(`${r.item.image.name}: Konflikt, Datei wurde inzwischen geändert oder angelegt`);
        } else {
          summary.errors.push(`${r.item.image.name}: ${msg}`);
        }
      }
    }
    await this.state.refresh();
    this.summary.set(summary);
    this.busy.set(false);
    // Aus dem Formular gestartet: den Wein offen lassen und direkt dorthin zurück.
    if (this.single() && writtenPath) {
      this.state.openPath(writtenPath);
      if (summary.errors.length === 0 && summary.skipped.length === 0) {
        this.close();
        return;
      }
    }
    this.step.set('fertig');
  }
}

function isFatal(err: unknown): boolean {
  return err instanceof ProviderError && ((err.provider === 'anthropic' && err.kind === 'auth') || err.kind === 'aborted');
}

/** Achsenparalleles Rechteck in Bildschirmkoordinaten. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** IDs aller Kacheln, die das Auswahlrechteck berührt (Req 5.3). */
export function hitIds(selection: Box, tiles: { id: string; box: Box }[]): string[] {
  return tiles
    .filter(
      ({ box }) =>
        box.left < selection.right &&
        box.right > selection.left &&
        box.top < selection.bottom &&
        box.bottom > selection.top,
    )
    .map((t) => t.id);
}
