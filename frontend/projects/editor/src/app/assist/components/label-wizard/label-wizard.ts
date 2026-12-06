import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ApiKeyStore } from '../../api-key-store';
import { AssistUiService } from '../../assist-ui.service';
import { Candidate, MAPPED_FIELDS, MappedField } from '../../assist.model';
import { mergeEmptyFields, today } from '../../field-mapping';
import { Box, LabelWizardService, WizardItem, WizardResult, hitIds, resultLayers } from '../../label-wizard.service';
import { CropRect, clampCrop, makeWorkImage, nextRotation } from '../../work-image';
import { FileSystemAccessService } from '../../../services/file-system-access.service';
import { EntryThumbnailComponent } from '../../../components/entry-thumbnail/entry-thumbnail';
import { FIELD_LABELS } from '../assist-panel/assist-panel';
import { Wine } from '@weinsprechstunde/shared';

const SOURCE_LABELS: Record<string, string> = {
  label: 'Etikett',
  wineapi: 'WineAPI',
  vinofyi: 'vinofyi',
  manual: 'von Hand',
};

/**
 * Etiketten-Wizard (Spec wineapi-search Req 5–8): Auswahl → Vorbereitung → Erkennung →
 * Ergebnis → Fertig. Die Logik liegt im {@link LabelWizardService}.
 */
@Component({
  selector: 'app-label-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntryThumbnailComponent],
  templateUrl: './label-wizard.html',
  styleUrl: './label-wizard.scss',
})
export class LabelWizardComponent {
  readonly wizard = inject(LabelWizardService);
  readonly keys = inject(ApiKeyStore);
  private readonly ui = inject(AssistUiService);
  private readonly fsa = inject(FileSystemAccessService);

  readonly labels = FIELD_LABELS;
  readonly editable: MappedField[] = ['name', 'year', 'producer'];

  /** Letzte angeklickte Kachel für Umschalt-Klick. */
  private lastClicked: string | null = null;
  /** Zweistufige Bestätigung beim Archivieren (Req 5.4). */
  readonly confirmArchive = signal(false);
  /** „Ich habe die Liste geprüft“, bei jedem Öffnen zurückgesetzt (Req 8.4). */
  readonly reviewed = signal(false);
  /** Datenschutz-Hinweis gerade sichtbar (vor dem ersten Start, Req 5.6). */
  readonly showPrivacy = signal(false);

  // ── Vorbereitung ──
  readonly prepIndex = signal(0);
  readonly prepItem = computed<WizardItem | null>(() => this.wizard.selectedItems()[this.prepIndex()] ?? null);
  readonly prepUrl = signal<string | null>(null);
  readonly dragRect = signal<CropRect | null>(null);
  private dragStart: { x: number; y: number } | null = null;
  private prepToken = 0;
  /** IDs, die nach der Vorbereitung erneut erkannt werden (Wiederholen). */
  private retryIds: string[] | null = null;

  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');

  constructor() {
    effect(() => {
      if (this.wizard.isOpen()) {
        untracked(() => {
          this.reviewed.set(false);
          this.confirmArchive.set(false);
          this.prepIndex.set(0);
          this.retryIds = null;
        });
        this.dialog()?.nativeElement.focus();
      }
    });
    // Vorschau des aktuellen Bildes in der Vorbereitung (gedreht, ohne Ausschnitt).
    effect(() => {
      const step = this.wizard.step();
      const item = this.prepItem();
      const rotation = item?.rotation ?? 0;
      const path = item?.image.path ?? null;
      untracked(() => void this.loadPreview(step === 'vorbereitung' ? path : null, rotation));
    });
    inject(DestroyRef).onDestroy(() => this.revokePreview());
  }

  close(): void {
    this.wizard.close();
  }

  /** Schritte für die Kopfzeile (im Einzelstart ohne Auswahl). */
  readonly stepList = computed(() => {
    const all: { id: string; label: string }[] = [
      { id: 'auswahl', label: 'Auswahl' },
      { id: 'vorbereitung', label: 'Vorbereitung' },
      { id: 'erkennung', label: 'Erkennung' },
      { id: 'ergebnis', label: 'Ergebnis' },
    ];
    const list = this.wizard.single() ? all.slice(1) : all;
    const current = this.wizard.step() === 'fertig' ? 'ergebnis' : this.wizard.step();
    const idx = list.findIndex((s) => s.id === current);
    return list.map((s, i) => ({ ...s, n: i + 1, state: i < idx ? 'done' : i === idx ? 'current' : 'todo' }));
  });

  openSettings(): void {
    this.ui.openSettings();
  }

  // ── Auswahl ──
  onTileClick(item: WizardItem, e: MouseEvent): void {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    const on = !this.wizard.selected().has(item.id);
    if (e.shiftKey && this.lastClicked) this.wizard.selectRange(this.lastClicked, item.id, on);
    else this.wizard.toggle(item.id, on);
    this.lastClicked = item.id;
  }

  // Rechteck-Auswahl (Req 5.3): Ziehen mit der Maus wählt alle berührten Bilder dazu.
  private readonly grid = viewChild<ElementRef<HTMLElement>>('grid');
  /** Sichtbares Auswahlrechteck relativ zum Raster (px). */
  readonly marquee = signal<{ x: number; y: number; w: number; h: number } | null>(null);
  private marqueeStart: { x: number; y: number; id: number; base: Set<string> } | null = null;
  private suppressClick = false;

  /** Verhindert die blaue Textmarkierung und das native Bild-Ziehen des Browsers. */
  onGridMouseDown(e: MouseEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
  }

  onGridPointerDown(e: PointerEvent): void {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    this.marqueeStart = { x: e.clientX, y: e.clientY, id: e.pointerId, base: new Set(this.wizard.selected()) };
  }

  onGridPointerMove(e: PointerEvent): void {
    const start = this.marqueeStart;
    const grid = this.grid()?.nativeElement;
    if (!start || !grid) return;
    if (!this.marquee() && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
    if (!this.marquee()) grid.setPointerCapture?.(start.id);
    const sel: Box = {
      left: Math.min(start.x, e.clientX),
      top: Math.min(start.y, e.clientY),
      right: Math.max(start.x, e.clientX),
      bottom: Math.max(start.y, e.clientY),
    };
    const g = grid.getBoundingClientRect();
    this.marquee.set({ x: sel.left - g.left, y: sel.top - g.top, w: sel.right - sel.left, h: sel.bottom - sel.top });
    const tiles = [...grid.querySelectorAll<HTMLElement>('[data-tile-id]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset['tileId']!, box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } };
    });
    this.wizard.setSelection([...start.base, ...hitIds(sel, tiles)]);
    e.preventDefault();
  }

  onGridPointerUp(): void {
    if (this.marquee()) this.suppressClick = true;
    this.marqueeStart = null;
    this.marquee.set(null);
    // Ein nachfolgender Klick gehört zum Ziehen; spätestens danach wieder normal.
    setTimeout(() => (this.suppressClick = false), 0);
  }

  async archive(): Promise<void> {
    if (!this.confirmArchive()) {
      this.confirmArchive.set(true);
      return;
    }
    this.confirmArchive.set(false);
    await this.wizard.archiveSelected();
  }

  toPreparation(): void {
    this.prepIndex.set(0);
    this.wizard.step.set('vorbereitung');
  }

  /** Startet die Erkennung, beim ersten Mal in der Sitzung nach dem Hinweis (Req 5.6). */
  start(): void {
    if (!this.wizard.privacyAccepted()) {
      this.showPrivacy.set(true);
      return;
    }
    const ids = this.retryIds;
    this.retryIds = null;
    void this.wizard.run(ids ?? undefined);
  }

  acceptPrivacy(): void {
    this.wizard.privacyAccepted.set(true);
    this.showPrivacy.set(false);
    this.start();
  }

  // ── Vorbereitung ──
  private revokePreview(): void {
    const url = this.prepUrl();
    if (url) URL.revokeObjectURL(url);
    this.prepUrl.set(null);
  }

  private async loadPreview(path: string | null, rotation: WizardItem['rotation']): Promise<void> {
    const token = ++this.prepToken;
    this.revokePreview();
    if (!path) return;
    try {
      const file = await this.fsa.readFile(path);
      const blob = await makeWorkImage(file, rotation, null, 900);
      if (token !== this.prepToken) return;
      this.prepUrl.set(URL.createObjectURL(blob));
    } catch {
      if (token === this.prepToken) this.prepUrl.set(null);
    }
  }

  rotate(item: WizardItem): void {
    // Drehen verwirft den Ausschnitt (er bezieht sich auf das gedrehte Bild).
    this.wizard.updateItem(item.id, { rotation: nextRotation(item.rotation), crop: null });
  }

  clearCrop(item: WizardItem): void {
    this.wizard.updateItem(item.id, { crop: null });
  }

  prev(): void {
    this.prepIndex.update((i) => Math.max(0, i - 1));
  }

  next(): void {
    this.prepIndex.update((i) => Math.min(this.wizard.selectedItems().length - 1, i + 1));
  }

  private rel(e: PointerEvent): { x: number; y: number } {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      x: Math.min(Math.max((e.clientX - box.left) / box.width, 0), 1),
      y: Math.min(Math.max((e.clientY - box.top) / box.height, 0), 1),
    };
  }

  onPointerDown(e: PointerEvent): void {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    this.dragStart = this.rel(e);
    this.dragRect.set({ ...this.dragStart, w: 0, h: 0 });
    e.preventDefault();
  }

  onPointerMove(e: PointerEvent): void {
    if (!this.dragStart) return;
    const p = this.rel(e);
    const s = this.dragStart;
    this.dragRect.set({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  }

  onPointerUp(item: WizardItem): void {
    if (!this.dragStart) return;
    this.dragStart = null;
    const crop = clampCrop(this.dragRect());
    this.dragRect.set(null);
    if (crop) this.wizard.updateItem(item.id, { crop });
  }

  /** Sichtbarer Rahmen: laufendes Ziehen, sonst gespeicherter Ausschnitt. */
  shownCrop(item: WizardItem): CropRect | null {
    return this.dragRect() ?? item.crop;
  }

  pct(v: number): string {
    return `${(v * 100).toFixed(2)}%`;
  }

  // ── Erkennung ──
  readonly pauseText = computed(() => {
    const until = this.wizard.pausedUntil();
    return until ? `Limit erreicht, Pause bis ${new Date(until).toLocaleTimeString('de-DE')} …` : null;
  });

  // ── Ergebnis ──
  verdictOf(r: WizardResult): string {
    if (r.status === 'fehler') return 'Fehler';
    return r.recognition?.verdict ?? '…';
  }

  verdictClass(r: WizardResult): string {
    const v = this.verdictOf(r);
    return v === 'wahrscheinlich' ? 'ok' : v === 'unsicher' ? 'warn' : 'bad';
  }

  /** Feldwert für die Eingaben Name/Jahrgang/Weingut (Änderung > Vorschau). */
  fieldValue(r: WizardResult, f: MappedField): string {
    const v = this.preview(r).wine[f];
    if (v === undefined || v === null) return '';
    return Array.isArray(v) ? v.join(', ') : String(v);
  }

  private previewCache = new WeakMap<WizardResult, { wine: Wine; sources: Record<string, string> }>();

  /** Was das Übernehmen eintragen würde, mit Quelle je Feld. */
  preview(r: WizardResult): { wine: Wine; sources: Record<string, string> } {
    let p = this.previewCache.get(r);
    if (!p) {
      const merged = mergeEmptyFields({} as Wine, resultLayers(r), today());
      const fs = (merged.wine['field_sources'] ?? {}) as Record<string, { source: string }>;
      const sources: Record<string, string> = {};
      for (const [k, v] of Object.entries(fs)) sources[k] = SOURCE_LABELS[v.source] ?? v.source;
      p = { wine: merged.wine, sources };
      this.previewCache.set(r, p);
    }
    return p;
  }

  /** Weitere Vorschaufelder außer den editierbaren. */
  otherFields(r: WizardResult): { field: MappedField; value: string; source: string }[] {
    const p = this.preview(r);
    return MAPPED_FIELDS.filter((f) => !this.editable.includes(f) && p.wine[f] !== undefined).map((f) => {
      const v = p.wine[f];
      return { field: f, value: Array.isArray(v) ? v.join(', ') : String(v), source: p.sources[f] ?? '' };
    });
  }

  sourceOf(r: WizardResult, f: MappedField): string {
    return this.preview(r).sources[f] ?? '';
  }

  candidateLabel(c: Candidate): string {
    const parts = [c.fields.producer, c.fields.name, c.fields.year].filter((v) => v !== undefined && v !== '');
    const src = c.provider === 'wineapi' ? 'WineAPI' : c.provider === 'vinofyi' ? 'vinofyi' : 'Etikett';
    return `${parts.join(' · ') || '(ohne Namen)'} – ${src}`;
  }

  chooseIndex(r: WizardResult, value: string): void {
    const i = Number(value);
    this.wizard.choose(r.item.id, i >= 0 ? (r.recognition?.candidates[i] ?? null) : null);
  }

  chosenIndex(r: WizardResult): number {
    return r.chosen && r.recognition ? r.recognition.candidates.indexOf(r.chosen) : -1;
  }

  /** Ergebnisse, die sich wiederholen lassen (unsicher, nicht erkannt, Fehler). */
  readonly retryable = computed(() =>
    this.wizard.results().filter((r) => r.status === 'fehler' || r.recognition?.verdict !== 'wahrscheinlich'),
  );

  /** Wiederholen: zurück in die Vorbereitung nur für diese Bilder (Req 8.6). */
  retry(ids: string[]): void {
    this.wizard.selected.set(new Set(ids));
    this.retryIds = ids;
    this.prepIndex.set(0);
    this.wizard.step.set('vorbereitung');
  }

  readonly canApply = computed(() => this.reviewed() && this.wizard.checkedCount() > 0 && !this.wizard.busy());

  async apply(): Promise<void> {
    if (!this.canApply()) return;
    await this.wizard.apply();
    this.reviewed.set(false);
  }
}
