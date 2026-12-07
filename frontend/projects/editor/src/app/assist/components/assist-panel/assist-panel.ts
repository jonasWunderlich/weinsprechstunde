import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Wine } from '@weinsprechstunde/shared';
import { ApiKeyStore } from '../../api-key-store';
import { AssistService, MAX_QUERY, MIN_QUERY, errorText } from '../../assist.service';
import { AssistUiService } from '../../assist-ui.service';
import { Candidate, MAPPED_FIELDS, MappedField, SearchProviderId } from '../../assist.model';
import { applyCandidate, isEmptyValue, today } from '../../field-mapping';
import { ProviderSettings } from '../../provider-settings';

/** Was der WineEditor beim Übernehmen erhält (Req 4). */
export interface AssistApply {
  /** Neuer Weinstand (nur leere Felder gefüllt, `field_sources`/`wineapi_id` gesetzt). */
  wine: Wine;
  filled: MappedField[];
}

/** Bestätigung vor dem Speichern (Req 4.5). */
interface PendingApply extends AssistApply {
  candidate: Candidate;
  /** Der Name wird immer übernommen (Req 4.2); gesetzt, wenn er sich ändert. */
  nameChange: { from: string; to: string } | null;
  detailsMissing: boolean;
  untranslated: MappedField[];
}

export const FIELD_LABELS: Record<MappedField, string> = {
  name: 'Name',
  year: 'Jahrgang',
  producer: 'Weingut',
  country: 'Land',
  origin: 'Region',
  grape: 'Rebsorten',
  type: 'Typ',
  quality: 'Qualität',
  alcohol: 'Alkohol',
  body: 'Körper',
  acidity: 'Säure',
  market_price: 'Marktpreis',
  pairings: 'Passt zu',
  description: 'Beschreibung',
};

const TABLE_FIELDS: MappedField[] = ['name', 'year', 'producer', 'origin', 'country', 'type'];

/** Felder der Kurzzeile unter dem Treffernamen. */
const META_FIELDS: MappedField[] = ['year', 'producer', 'origin', 'country', 'type'];

/**
 * Formular-Assistent am Namensfeld (Spec wineapi-search Req 2–4): Provider-Schalter,
 * Button „API durchsuchen“, Trefferliste und Übernehmen leerer Felder.
 */
@Component({
  selector: 'app-assist-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AssistService],
  templateUrl: './assist-panel.html',
  styleUrl: './assist-panel.scss',
})
export class AssistPanelComponent {
  readonly assist = inject(AssistService);
  readonly settings = inject(ProviderSettings);
  readonly keys = inject(ApiKeyStore);
  private readonly ui = inject(AssistUiService);

  /** Pfad bzw. ID des geöffneten Eintrags; ein Wechsel verwirft die Treffer (Req 2.7). */
  readonly entryKey = input.required<string>();
  /** Aktueller Text im Namensfeld. */
  readonly name = input.required<string>();
  /** Aktueller Stand des Weins (aus dem Formular, typkonvertiert). */
  readonly wine = input.required<Wine>();
  readonly disabled = input(false);

  readonly apply = output<AssistApply>();

  readonly labels = FIELD_LABELS;
  readonly tableFields = TABLE_FIELDS;
  readonly minQuery = MIN_QUERY;
  readonly maxQuery = MAX_QUERY;

  readonly expanded = signal<Candidate | null>(null);
  readonly pending = signal<PendingApply | null>(null);
  readonly error = signal<string | null>(null);
  readonly working = signal(false);

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');
  private readonly errorBox = viewChild<ElementRef<HTMLElement>>('errorBox');

  readonly canSearch = computed(
    () => !this.disabled() && !this.working() && this.assist.canSearch(this.name()),
  );

  readonly hint = computed<string | null>(() => {
    if (!this.assist.anyUsable()) {
      return this.assist.providers().some((p) => p.active)
        ? 'Für die aktiven APIs fehlt ein Schlüssel.'
        : 'Keine API aktiv.';
    }
    const len = this.name().trim().length;
    if (len > 0 && len < MIN_QUERY) return `Mindestens ${MIN_QUERY} Zeichen eingeben.`;
    if (len > MAX_QUERY) return `Höchstens ${MAX_QUERY} Zeichen.`;
    return null;
  });

  constructor() {
    void this.keys.load();
    effect(() => {
      this.entryKey();
      untracked(() => {
        this.assist.reset();
        this.expanded.set(null);
        this.pending.set(null);
        this.error.set(null);
      });
    });
    // Fokus auf die Trefferliste nach einer Suche, auf die Meldung bei Fehlern (Req 13.4).
    effect(() => {
      if (this.assist.results()) this.results()?.nativeElement.focus();
    });
    effect(() => {
      if (this.error()) this.errorBox()?.nativeElement.focus();
    });
  }

  toggleProvider(id: SearchProviderId, on: boolean): void {
    this.settings.toggleProvider(id, on);
  }

  openSettings(): void {
    this.ui.openSettings();
  }

  async search(): Promise<void> {
    if (!this.canSearch()) return;
    this.error.set(null);
    this.pending.set(null);
    this.expanded.set(null);
    await this.assist.search(this.name());
  }

  /** Ctrl/Cmd+Enter im Namensfeld (Req 2.3). */
  onNameKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void this.search();
    }
  }

  value(c: Candidate, field: MappedField): string {
    const v = c.fields[field];
    if (isEmptyValue(v)) return '–';
    return Array.isArray(v) ? v.join(', ') : String(v);
  }

  /** Weicht der Kandidatenwert vom Formularwert ab (Req 3.2)? */
  differs(c: Candidate, field: MappedField): boolean {
    const mine = this.wine()[field];
    const theirs = c.fields[field];
    if (isEmptyValue(mine) || isEmptyValue(theirs)) return false;
    const norm = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v)).trim().toLowerCase();
    return norm(mine) !== norm(theirs);
  }

  sourceLabel(c: Candidate): string {
    return c.provider === 'wineapi' ? 'WineAPI' : c.provider === 'vinofyi' ? 'vinofyi' : 'Etikett';
  }

  /** Detailfelder (ohne die Tabellenspalten) eines aufgeklappten Kandidaten. */
  detailFields(c: Candidate): MappedField[] {
    return MAPPED_FIELDS.filter((f) => !TABLE_FIELDS.includes(f) && !isEmptyValue(c.fields[f]));
  }

  async toggleExpand(c: Candidate): Promise<void> {
    if (this.expanded() === c) {
      this.expanded.set(null);
      return;
    }
    this.expanded.set(c);
    if (c.provider === 'wineapi' && !c.detailed) {
      try {
        const detailed = await this.assist.loadDetails(c);
        if (this.expanded() === c) this.expanded.set(detailed);
      } catch (err) {
        this.error.set(errorText(err));
      }
    }
  }

  /** Bereitet das Übernehmen vor und zeigt die Zusammenfassung (Req 4.1/4.5/4.7). */
  async prepareApply(c: Candidate): Promise<void> {
    if (this.working()) return;
    this.working.set(true);
    this.error.set(null);
    let candidate = c;
    let detailsMissing = false;
    try {
      if (c.provider === 'wineapi' && !c.detailed) {
        try {
          candidate = await this.assist.loadDetails(c);
        } catch {
          detailsMissing = true;
        }
      }
      // Der Name des Treffers ersetzt immer den eingegebenen (Req 4.2); übrige Felder nur, wenn leer.
      const merged = applyCandidate(this.wine(), candidate, today());
      this.pending.set({
        ...merged,
        candidate,
        detailsMissing,
        untranslated: (candidate.untranslated ?? []).filter((f) => merged.filled.includes(f)),
      });
    } finally {
      this.working.set(false);
    }
  }

  confirmApply(): void {
    const p = this.pending();
    if (!p) return;
    this.apply.emit({ wine: p.wine, filled: p.filled });
    this.pending.set(null);
    this.assist.reset();
    this.expanded.set(null);
  }

  cancelApply(): void {
    this.pending.set(null);
  }

  /** Kurzzeile eines Treffers mit Abweichungs-Markierung (Req 3.2). */
  meta(c: Candidate): { field: MappedField; text: string; diff: boolean }[] {
    return META_FIELDS.filter((f) => !isEmptyValue(c.fields[f])).map((f) => ({
      field: f,
      text: this.value(c, f),
      diff: this.differs(c, f),
    }));
  }

  /** Gefüllte Felder außer dem Namen (der wird gesondert genannt). */
  otherFilled(p: PendingApply): MappedField[] {
    return p.filled.filter((f) => f !== 'name');
  }

  candidateKey(c: Candidate, i: number): string {
    return `${c.provider}:${c.providerId ?? i}`;
  }

  fieldLabel(f: MappedField): string {
    return FIELD_LABELS[f];
  }
}
