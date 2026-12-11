import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
  ElementRef,
} from '@angular/core';
import { Wine, WineSchemaField, distinctValuesForField, isPresent } from '@weinsprechstunde/shared';
import { EditorStateService } from '../../services/editor-state.service';
import { EditorWineDataService } from '../../services/editor-wine-data.service';
import { EditorSaveService, SaveFailure } from '../../services/editor-save.service';
import {
  ARCHIVE_DIR,
  FileSystemAccessService,
  MediaEntry,
  MediaKind,
} from '../../services/file-system-access.service';
import { archivedName, mediaTargetName } from '../../models/media-placement';
import {
  convertNumberField,
  parseGrapeTags,
  visibleExtraKeys,
} from '../../models/wine-field-conversion';
import { AssistApply, AssistPanelComponent, FIELD_LABELS } from '../../assist/components/assist-panel/assist-panel';
import { FieldSource } from '../../assist/assist.model';
import { LabelWizardService } from '../../assist/label-wizard.service';
import { today } from '../../assist/field-mapping';
import { CreatedListItem } from '../../models/editor-list.model';
import { ConflictChoice } from '../../models/wine-merge';
import { ImagePickerComponent } from '../image-picker/image-picker';
import { EntryThumbnailComponent } from '../entry-thumbnail/entry-thumbnail';

/**
 * Art des Eingabefeldes, das aus einem WineSchema-Feld abgeleitet wird (Req 17.16–17.19).
 */
type FieldKind =
  | 'date'
  | 'rating'
  | 'number'
  | 'chips'
  | 'dropdown'
  | 'media'
  | 'image'
  | 'text';

/** Ein vorbereitetes Eingabefeld des Formulars. */
interface EditorField {
  schema: WineSchemaField;
  kind: FieldKind;
  /** Für `media`-Felder: welcher Picker (audio/video). */
  mediaKind?: MediaKind;
  /** Für dropdown/text-Autocomplete: Vorschlagswerte aus den vorhandenen Einträgen. */
  suggestions: string[];
}

/**
 * Das vollständige WineEditor-Formular (Task 28.1, Req 17.16–17.27).
 *
 * Das Formular wird **dynamisch** aus dem WineSchema erzeugt (Req 18.6): Jedes
 * Schema-Feld bekommt ein typgerechtes Eingabefeld (Datepicker für `tasting_date`,
 * Rating-Zahleneingabe 1.0–10.0 Step 0.1, Dropdown/Chips mit Autocomplete aus den
 * vorhandenen Einträgen, Audio-/Video-Picker). Schema-fremde Felder werden zusätzlich
 * angezeigt und beim Speichern erhalten (Req 17.27).
 *
 * Der eigentliche Live-Auto-Save (500-ms-Debounce pro Feld, Typkonvertierung,
 * Konflikterkennung, Speicherstatus) liegt im {@link EditorSaveService}; diese
 * Komponente konvertiert Eingaben und reicht sie dorthin durch.
 */
@Component({
  selector: 'app-wine-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ImagePickerComponent, EntryThumbnailComponent, AssistPanelComponent],
  providers: [EditorSaveService],
  templateUrl: './wine-editor.html',
  styleUrl: './wine-editor.scss',
})
export class WineEditorComponent {
  readonly state = inject(EditorStateService);
  private readonly wineData = inject(EditorWineDataService);
  private readonly save = inject(EditorSaveService);
  private readonly fsa = inject(FileSystemAccessService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly wizard = inject(LabelWizardService);

  readonly isPresent = isPresent;

  /** Speicherstatus-Indikator (Req 17.23/17.24). */
  readonly saveState = this.save.state;

  /** Der aktuell bearbeitete angelegte Eintrag, sofern auswählbar. */
  readonly created = computed<CreatedListItem | null>(() => {
    const item = this.state.selectedItem();
    if (item && item.kind === 'created' && !item.broken && item.wine) return item;
    return null;
  });

  /**
   * Pfad des geöffneten angelegten Eintrags. Ändert sich nur beim Wechsel der Auswahl,
   * nicht bei Cache-Aktualisierungen nach dem Speichern: Der Lade-Effekt hängt daran und
   * setzt dadurch das Formular bei einem Cache-Update nicht zurück.
   */
  private readonly createdPath = computed<string | null>(
    () => this.created()?.entry.path ?? null,
  );

  /** `true`, solange der Stand frisch von der Platte gelesen wird (Formular read-only). */
  readonly loading = signal(false);

  /** Lesefehler (Datei fehlt, JSON defekt): ersetzt das Formular durch eine Warnung. */
  readonly loadError = signal<string | null>(null);

  /**
   * Hinweis, wenn beim Wechsel des Eintrags ausstehende Eingaben nicht gespeichert werden
   * konnten (Konflikt/Fehler). Die Auswahl ist dann schon gewechselt; der Hinweis nennt
   * die betroffene Datei, damit die Änderung dort wiederholt werden kann.
   */
  readonly flushNotice = signal<string | null>(null);

  /** Felder, die beim letzten Speichern von der Platte übernommen wurden (Hinweis). */
  readonly diskNotice = signal<string[]>([]);

  /** Felder des offenen Feldkonflikts (Dialog). */
  readonly conflicts = this.save.conflicts;

  /** Gewählte Version je Konfliktfeld; ohne Vorauswahl. */
  readonly conflictChoices = signal<Record<string, ConflictChoice>>({});

  /** `true`, sobald für jedes Konfliktfeld eine Version gewählt ist. */
  readonly allConflictsChosen = computed(() => {
    const choices = this.conflictChoices();
    const list = this.conflicts();
    return list.length > 0 && list.every((c) => choices[c.field] !== undefined);
  });

  /** Ende der zuletzt gestarteten Sicherung ausstehender Eingaben (vor dem Lesen abwarten). */
  private pendingFlush: Promise<void> = Promise.resolve();

  /** Zähler der Öffnungsvorgänge: nur die jüngste Antwort gilt (latest-wins). */
  private loadToken = 0;

  /**
   * `true`, wenn ein unbekannter Wein als Entwurf geöffnet ist (Bild ohne JSON). Dann
   * zeigt der Editor das vollständige Formular, schreibt aber nichts, solange kein Name
   * eingetragen ist (neuer Flow).
   */
  readonly isDraft = this.state.isDraftSelected;

  /** Das Bild des aktuell geöffneten Entwurfs (oder `null`). */
  readonly draftImage = this.state.draftImage;

  /**
   * `true`, wenn ein editierbares Formular angezeigt werden soll: entweder ein gültiger
   * angelegter Eintrag oder ein Entwurf (unbekannter Wein).
   */
  readonly editing = computed<boolean>(() => this.created() !== null || this.isDraft());

  /** Lokaler, editierbarer Arbeitsstand der Feldwerte (als String bzw. Chips-Array). */
  private readonly values = signal<Record<string, string | string[]>>({});

  /**
   * Interne Felder des Assistenten (Spec wineapi-search Req 4.3): Herkunft je Feld und
   * WineAPI-ID. Nicht im Formular sichtbar, werden aber mitgespeichert.
   */
  private readonly internal = signal<{ field_sources?: Record<string, FieldSource>; wineapi_id?: string }>({});

  /** Schema-fremde Felder (als JSON-serialisierte Rohwerte zur Anzeige). */
  readonly extraFields = signal<{ key: string; value: string }[]>([]);

  /** Mediendateien je Picker-Typ (lazy geladen). */
  readonly audioFiles = signal<MediaEntry[]>([]);
  readonly videoFiles = signal<MediaEntry[]>([]);

  /** Fehler beim Ablegen einer zugeordneten Mediendatei neben der JSON. */
  readonly mediaError = signal<string | null>(null);

  /** Die aus dem WineSchema abgeleiteten Eingabefelder (Req 17.16/18.6). */
  readonly fields = computed<EditorField[]>(() => {
    const schema = this.wineData.schema();
    const wines = this.wineData.wines();
    return schema.map((f) => this.toField(f, wines));
  });

  /** `true`, wenn der Eintrag/Entwurf kein nicht-leeres `name`-Feld hat (Req 17.20). */
  readonly incomplete = computed(() => {
    if (this.isDraft()) return !isPresent(this.values()['name']);
    const item = this.created();
    return item ? item.incomplete : false;
  });

  /**
   * Alias für {@link isDraft}: nur im Entwurfsmodus bietet das `name`-Feld die zwei
   * Eingabewege und das Autocomplete bildloser Einträge (Req 17.38/17.39/17.40/17.41).
   */
  readonly isProvisional = this.state.isDraftSelected;

  /** from-image-Fehleranzeige (Req 17.43). */
  readonly fromImageError = this.state.fromImageError;

  /** Archivierungs-Fehleranzeige (Req 17.48). */
  readonly archiveError = this.state.archiveError;

  /**
   * Vorschläge für das `name`-Autocomplete eines per Bildklick angelegten Eintrags:
   * bestehende bildlose Weineinträge als `{ name, path }` (Req 17.38). Gleichnamige
   * Einträge werden über den Pfad eindeutig gehalten.
   */
  readonly imagelessSuggestions = computed(() =>
    this.state
      .imagelessSuggestions()
      .map((e) => ({ name: isPresent(e.wine?.name) ? String(e.wine?.name) : e.name, path: e.path }))
      .filter((s) => s.name.trim() !== ''),
  );

  private readonly conflictBox = viewChild<ElementRef<HTMLElement>>('conflictBox');
  private readonly loadErrorBox = viewChild<ElementRef<HTMLElement>>('loadErrorBox');

  constructor() {
    // Fokus auf Konfliktdialog bzw. Lesefehler-Warnung, sobald sie erscheinen.
    effect(() => this.conflictBox()?.nativeElement.focus());
    effect(() => this.loadErrorBox()?.nativeElement.focus());

    // Erfolgreiche Speichervorgänge halten den Scan-Cache aktuell (Req 17.6).
    this.save.onSaved = (path, wine, lastModified) =>
      this.state.applyEntryState(path, wine, lastModified);
    this.save.onMerged = (path, fields, wine) => {
      if (path !== this.createdPath()) return;
      this.takeFromDisk(fields, wine);
    };
    this.destroyRef.onDestroy(() => void this.flushPending());

    // Neuer oder geänderter Konflikt: Wahl zurücksetzen (keine Vorauswahl).
    effect(() => {
      this.conflicts();
      untracked(() => this.conflictChoices.set({}));
    });

    // Bei jedem Wechsel des geöffneten Eintrags (nur bei Pfadwechsel, nicht bei
    // Cache-Updates): zuerst den Cache-Stand read-only zeigen, dann frisch von der Platte
    // lesen und erst danach den Save-Service initialisieren (Req 17.9).
    effect(() => {
      // Entwurf (unbekannter Wein): vollständiges Formular, vorbefüllt mit Bild und
      // (asynchron geladenem) EXIF-Datum; es wird nichts geschrieben, bis ein Name da ist.
      if (this.isDraft()) {
        const img = this.draftImage();
        const date = this.state.draftTastingDate();
        untracked(() => this.releaseEntry());
        this.loadDraft(img ? img.name : '', date);
        return;
      }
      const path = this.createdPath();
      const schema = this.wineData.schema();
      // Neu laden, wenn der Eintrag von außen geändert wurde (Etiketten-Wizard).
      this.state.reloadTick();
      untracked(() => {
        if (path === null) {
          this.releaseEntry();
          this.values.set({});
          this.extraFields.set([]);
          return;
        }
        this.openEntry(path, schema);
      });
    });
  }

  // ── Laden und Formular-Aufbau ───────────────────────────────────────────────

  /**
   * Sichert ausstehende Eingaben des bisher gebundenen Eintrags (statt sie zu verwerfen).
   * Schlägt das fehl, bleibt ein Hinweis stehen ({@link flushNotice}).
   */
  private flushPending(context: 'switch' | 'archive' = 'switch'): Promise<boolean> {
    const run = this.save.flush().then((failure) => {
      if (failure) this.flushNotice.set(flushMessage(failure, context));
      return failure === null;
    });
    this.pendingFlush = this.pendingFlush.then(() => run.then(() => undefined));
    return run;
  }

  /** Schließt den Hinweis auf nicht gesicherte Änderungen. */
  dismissFlushNotice(): void {
    this.flushNotice.set(null);
  }

  /** Löst die Bindung an einen angelegten Eintrag (Entwurf oder keine Auswahl). */
  private releaseEntry(): void {
    void this.flushPending();
    this.loadToken++;
    this.save.deactivate();
    this.diskNotice.set([]);
    this.loading.set(false);
    this.loadError.set(null);
  }

  /**
   * Öffnet einen angelegten Eintrag: zeigt sofort den Cache-Stand (read-only) und liest
   * parallel frisch von der Platte. Erst danach wird das Formular mit dem frischen Stand
   * ersetzt, der Save-Service mit dessen `lastModified` initialisiert und das Formular
   * freigegeben. Antworten früherer Öffnungsvorgänge werden verworfen.
   */
  private openEntry(path: string, schema: WineSchemaField[]): void {
    const token = ++this.loadToken;
    const item = this.created();
    void this.flushPending();
    this.save.deactivate();
    this.diskNotice.set([]);
    this.loadError.set(null);
    this.loading.set(true);
    if (item?.wine) this.showWine(item.wine, schema);
    void this.loadFresh(path, schema, token, item?.entry.lastModified ?? null);
  }

  private async loadFresh(
    path: string,
    schema: WineSchemaField[],
    token: number,
    cachedLastModified: number | null,
  ): Promise<void> {
    try {
      // Eine laufende Sicherung des vorherigen Eintrags (ggf. derselben Datei) abwarten,
      // damit das Lesen deren Ergebnis sieht.
      await this.pendingFlush;
      if (token !== this.loadToken) return;
      const fresh = await this.fsa.readJson(path);
      if (token !== this.loadToken) return;
      if (!fresh.wine || typeof fresh.wine !== 'object' || Array.isArray(fresh.wine)) {
        throw new SyntaxError('kein JSON-Objekt');
      }
      this.save.init(path, fresh.wine, fresh.lastModified, schema);
      this.showWine(fresh.wine, schema);
      // Liste an den frisch gelesenen Stand angleichen (setzt das Formular nicht zurück).
      if (fresh.lastModified !== cachedLastModified) {
        this.state.applyEntryState(path, fresh.wine, fresh.lastModified);
      }
      this.loading.set(false);
    } catch (err) {
      if (token !== this.loadToken) return;
      this.loadError.set(describeLoadError(err));
      this.loading.set(false);
    }
  }

  /** Formularwert eines Schema-Feldes aus einem Wine-Objekt. */
  private formValue(wine: Wine, field: string): string | string[] {
    const raw = wine[field];
    if (this.isMultiField(field)) {
      return Array.isArray(raw) ? raw.map(String) : isPresent(raw) ? [String(raw)] : [];
    }
    return isPresent(raw) ? String(raw) : '';
  }

  /** Schema-fremde Felder eines Weins zur Anzeige (Req 17.27). */
  private extrasOf(wine: Wine, schema: WineSchemaField[]): { key: string; value: string }[] {
    return visibleExtraKeys(wine, schema).map((key) => ({
      key,
      value: this.stringifyExtra(wine[key]),
    }));
  }

  /** Befüllt das Formular aus einem Wine-Objekt (Schema-Felder und schema-fremde Felder). */
  private showWine(wine: Wine, schema: WineSchemaField[]): void {
    const next: Record<string, string | string[]> = {};
    for (const f of schema) next[f.field] = this.formValue(wine, f.field);
    this.values.set(next);
    this.extraFields.set(this.extrasOf(wine, schema));
    this.internal.set(internalOf(wine));
  }

  /**
   * Zeigt Felder, die beim Speichern von der Platte übernommen wurden, im Formular
   * (andere Felder und Eingaben in Arbeit bleiben unberührt) und merkt sie für den Hinweis.
   */
  private takeFromDisk(fields: string[], wine: Wine): void {
    const schema = this.wineData.schema();
    const known = new Set(schema.map((f) => f.field));
    this.values.update((v) => {
      const next = { ...v };
      // Felder mit noch wartender Eingabe nicht überschreiben (sie werden danach gespeichert).
      for (const f of fields) {
        if (known.has(f) && !this.save.hasPending(f)) next[f] = this.formValue(wine, f);
      }
      return next;
    });
    if (fields.some((f) => !known.has(f))) this.extraFields.set(this.extrasOf(wine, schema));
    this.diskNotice.update((prev) => [...new Set([...prev, ...fields])]);
  }

  /** Schließt den Hinweis auf von der Platte übernommene Felder. */
  dismissDiskNotice(): void {
    this.diskNotice.set([]);
  }

  /**
   * Befüllt das Formular für einen Entwurf (unbekannter Wein, noch keine JSON): alle
   * Schema-Felder leer, außer `image` (Bild-Dateiname) und `tasting_date` (EXIF/Dateidatum).
   * Der Save-Service wird NICHT initialisiert — es wird erst geschrieben, wenn ein Name
   * eingetragen wird (siehe {@link onProvisionalNameInput}).
   */
  private loadDraft(imageName: string, tastingDate: string | null): void {
    const schema = this.wineData.schema();
    const next: Record<string, string | string[]> = {};
    for (const f of schema) {
      if (this.isMultiField(f.field)) next[f.field] = [];
      else if (f.field === 'image') next[f.field] = imageName;
      else if (f.field === 'tasting_date') next[f.field] = tastingDate ?? '';
      else next[f.field] = '';
    }
    this.values.set(next);
    this.extraFields.set([]);
    this.internal.set({});
  }

  /** `true` für Felder mit mehreren Werten (Chips): `grape` und Schema-Typ `multi-value`. */
  private isMultiField(field: string): boolean {
    if (field === 'grape') return true;
    return this.wineData.schema().some((f) => f.field === field && f.type === 'multi-value');
  }

  private stringifyExtra(v: unknown): string {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v;
    return JSON.stringify(v);
  }

  private toField(f: WineSchemaField, wines: Wine[]): EditorField {
    const kind = this.fieldKind(f);
    const suggestions =
      kind === 'dropdown' || kind === 'chips' || kind === 'text'
        ? distinctValuesForField(wines, f.field)
        : [];
    const mediaKind: MediaKind | undefined =
      f.field === 'audio' ? 'audio' : f.field === 'video' ? 'video' : undefined;
    return { schema: f, kind, mediaKind, suggestions };
  }

  private fieldKind(f: WineSchemaField): FieldKind {
    if (f.field === 'tasting_date' || f.type === 'date') return 'date';
    if (f.field === 'rating') return 'rating';
    if (f.field === 'image') return 'image';
    if (f.field === 'audio' || f.field === 'video') return 'media';
    if (f.type === 'number') return 'number';
    if (f.field === 'grape' || f.type === 'multi-value') return 'chips';
    if (f.filter_type === 'dropdown' || f.filter_type === 'multi-select') return 'dropdown';
    return 'text';
  }

  // ── Template-Zugriffe ──────────────────────────────────────────────────────

  value(field: string): string {
    const v = this.values()[field];
    return typeof v === 'string' ? v : '';
  }

  chips(field: string): string[] {
    const v = this.values()[field];
    return Array.isArray(v) ? v : [];
  }

  /** Eindeutige `datalist`-ID je Feld. */
  listId(field: string): string {
    return `wine-editor-list-${field}`;
  }

  /**
   * `true`, wenn ein Feld im Entwurfsmodus gesperrt ist: Solange noch keine JSON existiert,
   * sind alle Felder außer `name` readonly/disabled. Erst nach dem Anlegen (Name gesetzt
   * + Button) sind sie editierbar.
   */
  isFieldLocked(field: string): boolean {
    return this.isDraft() && field !== 'name';
  }

  // ── Eingabe-Handler ────────────────────────────────────────────────────────

  /**
   * Behandelt eine Texteingabe (Text-/Dropdown-/number-/rating-/date-Felder). Der Wert
   * wird lokal gehalten und ein debouncter Auto-Save geplant (Req 17.21). number-Felder
   * werden typkonvertiert (Req 17.22).
   */
  onInput(field: EditorField, raw: string): void {
    if (this.loading()) return;
    this.values.update((v) => ({ ...v, [field.schema.field]: raw }));
    this.markManual(field.schema.field);
    // Im Entwurfsmodus nur lokal halten — es gibt noch keine JSON (wird beim Namen angelegt).
    if (this.isDraft()) return;
    const value = this.convertForSave(field, raw);
    this.save.scheduleFieldSave(field.schema.field, value);
  }

  /**
   * Behandelt die Eingabe im `name`-Feld eines Entwurfs. Tippen legt NICHTS an und löst
   * KEIN Verknüpfen aus — der Wert wird nur lokal gehalten (und per Autocomplete
   * ergänzt). Das Anlegen passiert erst manuell über {@link commitDraftManually}
   * (Button), wenn ein Name eingetragen ist.
   *
   * Für einen regulären angelegten Eintrag (kein Entwurf) verhält sich das Namensfeld wie
   * jedes andere Feld (normaler Auto-Save).
   */
  onProvisionalNameInput(field: EditorField, raw: string): void {
    if (this.isDraft()) {
      // Entwurf: nur lokal halten, nichts anlegen/verknüpfen.
      this.values.update((v) => ({ ...v, [field.schema.field]: raw }));
      this.markManual(field.schema.field);
      return;
    }
    this.onInput(field, raw);
  }

  /**
   * `true`, wenn ein Entwurf mit nicht-leerem Namen vorliegt — nur dann ist das manuelle
   * Anlegen über {@link commitDraftManually} möglich.
   */
  readonly canCreateDraft = computed<boolean>(
    () => this.isDraft() && isPresent(this.values()['name']),
  );

  /**
   * Legt den Entwurf manuell an (Button „Wein anlegen"). Deckt beide Wege ab:
   * entspricht der eingegebene Name exakt einem bestehenden bildlosen Wein, wird das Bild
   * mit diesem verknüpft (link-image); andernfalls wird eine neue JSON angelegt. Erst
   * dieser Aufruf schreibt — das Tippen tut es nicht.
   */
  async commitDraftManually(): Promise<void> {
    const image = this.draftImage();
    const name = this.value('name').trim();
    if (!image || name === '') return;

    const matches = this.imagelessSuggestions().filter((s) => s.name === name);
    if (matches.length === 1) {
      await this.state.linkDraftToExisting(image, matches[0].path);
      return;
    }
    await this.state.commitDraft(image, this.draftWineFromForm(name));
  }

  /**
   * Baut aus dem aktuellen Formularstand den anzulegenden Wein eines Entwurfs: alle
   * Schema-Felder typkonvertiert (number/rating), `grape` als Array, leere Textfelder
   * weggelassen; `name` wird gesetzt. `image`/`tasting_date` stammen aus der Vorbefüllung.
   */
  private draftWineFromForm(name: string): Wine {
    const wine = this.formWine() as Record<string, unknown>;
    wine['name'] = name;
    return wine as Wine;
  }

  /**
   * Der aktuelle Formularstand als Wine-Objekt (typkonvertiert, leere Felder weggelassen),
   * einschließlich der internen Assistenten-Felder.
   */
  private formWine(): Wine {
    const wine: Record<string, unknown> = {};
    for (const f of this.fields()) {
      const key = f.schema.field;
      const raw = this.values()[key];
      if (f.kind === 'chips') {
        const arr = Array.isArray(raw) ? raw : parseGrapeTags(typeof raw === 'string' ? raw : '');
        if (arr.length > 0) wine[key] = arr;
        continue;
      }
      const converted = this.convertForSave(f, typeof raw === 'string' ? raw : '');
      // null = leeres Feld (weglassen), undefined = nicht konvertierbar (weglassen).
      if (converted !== null && converted !== undefined) wine[key] = converted;
    }
    const internal = this.internal();
    if (internal.field_sources && Object.keys(internal.field_sources).length > 0) {
      wine['field_sources'] = internal.field_sources;
    }
    if (internal.wineapi_id) wine['wineapi_id'] = internal.wineapi_id;
    return wine as Wine;
  }

  // ── Assistent (Spec wineapi-search) ─────────────────────────────────────────

  /** Stand für den Formular-Assistenten (zum Vergleich und zum Füllen leerer Felder). */
  readonly assistWine = computed<Wine>(() => {
    this.values();
    this.internal();
    return untracked(() => this.formWine());
  });

  /** Schlüssel des geöffneten Eintrags; ein Wechsel verwirft die Treffer. */
  readonly assistKey = computed<string>(
    () => this.createdPath() ?? this.draftImage()?.path ?? '',
  );

  private readonly assistPanel = viewChild(AssistPanelComponent);

  /** Ctrl/Cmd+Enter im Namensfeld startet die API-Suche (Req 2.3). */
  onNameKeydown(e: KeyboardEvent): void {
    this.assistPanel()?.onNameKeydown(e);
  }

  /**
   * Übernimmt einen Treffer (Req 4): nur leere Felder werden gefüllt. Bei einem
   * angelegten Eintrag sofort speichern, bei einem Entwurf erst beim Anlegen.
   */
  onAssistApply(event: AssistApply): void {
    if (this.loading()) return;
    const wine = event.wine;
    const known = new Set(this.wineData.schema().map((f) => f.field));
    this.values.update((v) => {
      const next = { ...v };
      for (const f of event.filled) if (known.has(f)) next[f] = this.formValue(wine, f);
      return next;
    });
    this.internal.set(internalOf(wine));
    if (this.isDraft()) return;
    const toSave: Record<string, unknown> = {};
    for (const f of event.filled) toSave[f] = wine[f];
    const internal = internalOf(wine);
    if (internal.field_sources) toSave['field_sources'] = internal.field_sources;
    if (internal.wineapi_id) toSave['wineapi_id'] = internal.wineapi_id;
    void this.save.saveFields(toSave);
  }

  /** Herkunft eines Feldes für das Badge (Req 4.4), z. B. „WineAPI, 06.12.2026“. */
  sourceBadge(field: string): { label: string; title: string } | null {
    const src = this.internal().field_sources?.[field];
    if (!src || src.source === 'manual') return null;
    const label = src.source === 'wineapi' ? 'WineAPI' : src.source === 'vinofyi' ? 'vinofyi' : 'Etikett';
    const date = src.date.split('-').reverse().join('.');
    return { label, title: `Übernommen aus ${label} am ${date}${src.id ? ` (ID ${src.id})` : ''}` };
  }

  /** Eine Handänderung macht ein übernommenes Feld zu „von Hand“ (Req 4.4). */
  private markManual(field: string): void {
    const sources = this.internal().field_sources;
    const src = sources?.[field];
    if (!sources || !src || src.source === 'manual') return;
    const next = { ...sources, [field]: { source: 'manual', date: today() } as FieldSource };
    this.internal.update((i) => ({ ...i, field_sources: next }));
    if (!this.isDraft()) this.save.scheduleFieldSave('field_sources', next);
  }

  /** Etikett dieses Weins erkennen (Wizard für einen Wein, Req 5.2). */
  recognizeLabel(): void {
    const item = this.state.selectedItem();
    if (!item) return;
    if (item.kind === 'unknown') {
      this.wizard.openSingle(item.image, null);
      return;
    }
    const path = this.previewPath();
    const image = path ? this.state.images().find((i) => i.path === path) : undefined;
    if (image) this.wizard.openSingle(image, item.entry);
  }

  /** `true`, wenn der Wizard für den geöffneten Wein startbar ist (Bild vorhanden). */
  readonly canRecognize = computed<boolean>(() => {
    const path = this.previewPath();
    return path !== null && this.state.images().some((i) => i.path === path);
  });

  /** Platzhalter der Chip-Eingabe je Feld. */
  chipPlaceholder(field: EditorField): string {
    if (field.schema.field === 'grape') return 'Rebsorte hinzufügen …';
    return `${FIELD_LABELS[field.schema.field as keyof typeof FIELD_LABELS] ?? field.schema.field} hinzufügen …`;
  }

  /** Fügt einen Grape-Tag hinzu (Req 17.18) und speichert das Array sofort. */
  addChip(field: string, raw: string): void {
    if (this.loading()) return;
    const tag = raw.trim();
    if (tag === '') return;
    const current = this.chips(field);
    if (current.includes(tag)) return;
    const next = [...current, tag];
    this.values.update((v) => ({ ...v, [field]: next }));
    this.markManual(field);
    if (this.isDraft()) return;
    this.save.scheduleFieldSave(field, next);
  }

  /** Entfernt einen Grape-Tag (Req 17.18). */
  removeChip(field: string, tag: string): void {
    if (this.loading()) return;
    const next = this.chips(field).filter((t) => t !== tag);
    this.values.update((v) => ({ ...v, [field]: next }));
    this.markManual(field);
    if (this.isDraft()) return;
    this.save.scheduleFieldSave(field, next);
  }

  /**
   * Konvertiert einen Rohwert in den zu speichernden Wert gemäß Feldart (Req 17.22):
   * number/rating per {@link convertNumberField}; leere Texte → `null` (Feld geleert);
   * nicht konvertierbare Zahlen → `undefined` (Rohwert bleibt im Formular, kein Schreiben).
   */
  private convertForSave(field: EditorField, raw: string): unknown {
    if (field.kind === 'number' || field.kind === 'rating') {
      const result = convertNumberField(raw, field.schema.decimals);
      return result.ok ? result.value : undefined;
    }
    if (field.kind === 'chips') {
      return parseGrapeTags(raw);
    }
    const trimmed = raw.trim();
    return trimmed === '' ? null : trimmed;
  }

  // ── Medien-Picker (audio/video, Req 17.19) ─────────────────────────────────

  /** Öffnet/lädt die Medienliste für einen Picker. */
  async loadMedia(kind: MediaKind): Promise<void> {
    const files = await this.fsa.listMedia(kind);
    if (kind === 'audio') this.audioFiles.set(files);
    else this.videoFiles.set(files);
  }

  /**
   * Ordnet eine Audio-/Videodatei zu. Wie bei Bildern liegt jede zugeordnete Datei
   * danach neben der JSON und trägt deren Basisnamen mit eigener Endung
   * (`2025-01-09-riesling.json` → `2025-01-09-riesling.m4a`). Die Pipeline erwartet
   * Medien nur dort.
   */
  pickMedia(field: string, entry: MediaEntry): void {
    if (this.loading()) return;
    if (this.isDraft()) {
      this.values.update((v) => ({ ...v, [field]: entry.name }));
      return;
    }
    void this.attachMedia(field, entry.path, entry.name);
  }

  /**
   * Verschiebt die gewählte Datei neben die JSON des geöffneten Eintrags, benennt sie
   * nach der JSON und speichert den neuen Namen sofort. Eine dort bereits liegende
   * Datei gleichen Namens (bisherige Zuordnung) wandert mit Zeitstempel nach
   * `_archive`. Schlägt das Speichern fehl, wird die Datei zurückverschoben.
   */
  private async attachMedia(field: string, sourcePath: string, sourceName: string): Promise<void> {
    const item = this.created();
    if (!item) return;
    this.mediaError.set(null);
    const dir = item.entry.dirSegments;
    const target = mediaTargetName(item.entry.name, sourceName);
    const targetPath = [...dir, target].join('/');
    // Schon einem anderen Wein zugeordnet? (liegt neben dessen JSON und wird dort referenziert)
    const owner = this.state.entries().find(
      (e) =>
        e.path !== item.entry.path &&
        e.wine !== null &&
        [...e.dirSegments, String(e.wine[field] ?? '')].join('/') === sourcePath,
    );
    if (owner) {
      this.mediaError.set(
        `Die Datei ist bereits „${owner.wine?.name ?? owner.name}“ zugeordnet (${owner.path}).`,
      );
      return;
    }
    let moved = false;
    try {
      if (sourcePath !== targetPath) {
        if (await this.fsa.fileExists(targetPath)) {
          await this.fsa.moveFile(targetPath, [ARCHIVE_DIR], archivedName(target));
        }
        await this.fsa.moveFile(sourcePath, dir, target);
        moved = true;
      }
    } catch (err) {
      this.mediaError.set(
        `Datei konnte nicht neben die JSON gelegt werden: ${err instanceof Error ? err.message : String(err)}`,
      );
      return;
    }
    this.values.update((v) => ({ ...v, [field]: target }));
    await this.save.saveField(field, target);
    if (moved && this.save.state().status === 'error') {
      const origin = sourcePath.split('/');
      const originName = origin.pop() as string;
      try {
        await this.fsa.moveFile(targetPath, origin, originName);
      } catch {
        // best-effort Rollback
      }
    }
    if (moved) {
      await this.state.refresh();
      if (field === 'audio' && this.audioFiles().length > 0) await this.loadMedia('audio');
      if (field === 'video' && this.videoFiles().length > 0) await this.loadMedia('video');
    }
  }

  /** Entfernt die Medien-Zuordnung eines Feldes. */
  clearMedia(field: string): void {
    if (this.loading()) return;
    this.values.update((v) => ({ ...v, [field]: '' }));
    if (this.isDraft()) return;
    this.save.scheduleFieldSave(field, null);
  }

  // ── ImagePicker (Req 17.28–17.35) ──────────────────────────────────────────

  /** Bild-Listing aus dem Verzeichnis-Scan (Datengrundlage des ImagePicker). */
  readonly images = this.state.images;

  /**
   * Relativer Pfad des Bildes des aktuell gepflegten Eintrags für die große
   * Bildvorschau im WineEditor-Kopf. Für unbekannte Weine das Bild selbst; für
   * angelegte Weine das im `image`-Feld referenzierte Bild (live aus dem Formular,
   * damit die Vorschau direkt nach einer Bildauswahl aktualisiert), aufgelöst im
   * Verzeichnis der JSON-Quelldatei. `null`, wenn kein Bild gesetzt ist.
   */
  readonly previewPath = computed<string | null>(() => {
    const item = this.state.selectedItem();
    if (!item) return null;
    if (item.kind === 'unknown') return item.image.path;
    const image = this.value('image');
    if (!isPresent(image)) return null;
    return [...item.entry.dirSegments, image].join('/');
  });

  /**
   * Übernimmt den Dateinamen (ohne Pfad) des im ImagePicker gewählten Bildes in das
   * `image`-Feld und speichert über denselben Auto-Save-Weg wie die übrigen Felder
   * (Req 17.34/17.35).
   */
  pickImage(name: string): void {
    if (this.loading()) return;
    const item = this.created();
    if (this.isDraft() || !item) {
      this.values.update((v) => ({ ...v, image: name }));
      return;
    }
    // Bild im Listing finden (bevorzugt im Ordner der JSON) und wie Audio/Video
    // neben die JSON legen und nach ihr benennen.
    const dir = item.entry.dirSegments.join('/');
    const candidates = this.state.images().filter((i) => i.name === name);
    const image = candidates.find((i) => i.dirSegments.join('/') === dir) ?? candidates[0];
    if (!image) {
      this.values.update((v) => ({ ...v, image: name }));
      this.save.scheduleFieldSave('image', name);
      return;
    }
    void this.attachMedia('image', image.path, image.name);
  }

  /** Entfernt die Bild-Zuordnung des `image`-Feldes. */
  clearImage(): void {
    if (this.loading()) return;
    this.values.update((v) => ({ ...v, image: '' }));
    if (this.isDraft()) return;
    this.save.scheduleFieldSave('image', null);
  }

  // ── Bildauswahl-Dialog (Req 17.28–17.35) ───────────────────────────────────

  /** Ob der große Bildauswahl-Dialog geöffnet ist. */
  private readonly _imagePickerOpen = signal(false);
  readonly imagePickerOpen = this._imagePickerOpen.asReadonly();

  /**
   * Titel des Bildauswahl-Dialogs: der Name des gerade gepflegten Weins, damit sich das
   * Etikett auf der Flasche mit dem Eintrag abgleichen lässt. Ohne Namen ein neutraler
   * Platzhalter.
   */
  readonly imagePickerTitle = computed<string>(() => {
    const item = this.created();
    const name = item?.wine?.name;
    return isPresent(name) ? String(name) : '(ohne Namen)';
  });

  /** Öffnet den großen Bildauswahl-Dialog („Bild ergänzen" / „Bild ersetzen"). */
  openImagePicker(): void {
    this._imagePickerOpen.set(true);
  }

  /** Schließt den Bildauswahl-Dialog ohne Änderung. */
  closeImagePicker(): void {
    this._imagePickerOpen.set(false);
  }

  /** Übernimmt die Auswahl aus dem Dialog und schließt ihn (Req 17.34/17.35). */
  onPickImageFromDialog(name: string): void {
    this.pickImage(name);
    this._imagePickerOpen.set(false);
  }

  // ── Feldkonflikt (Req 17.25) ───────────────────────────────────────────────

  /** Wählt für ein Konfliktfeld die eigene oder die Version von der Platte. */
  chooseConflict(field: string, choice: ConflictChoice): void {
    this.conflictChoices.update((c) => ({ ...c, [field]: choice }));
  }

  /** Speichert mit den gewählten Versionen je Konfliktfeld (Req 17.25). */
  async resolveConflicts(): Promise<void> {
    if (this.loading() || !this.allConflictsChosen()) return;
    await this.save.resolveConflicts(this.conflictChoices());
  }

  /** Anzeigetext eines Feldwerts im Konfliktdialog. */
  conflictValue(v: unknown): string {
    if (v === undefined) return '(leer)';
    if (typeof v === 'string') return v === '' ? '(leer)' : v;
    return Array.isArray(v) ? v.join(', ') : JSON.stringify(v);
  }

  /**
   * Verwirft die Konfliktwarnung, ohne zu speichern: Der Status wechselt zurück
   * nach `idle`, die Datei bleibt unangetastet (Req 17.25).
   */
  dismissConflict(): void {
    this.save.reset();
  }

  // ── Archivieren (kein Löschen, Req 17.44–17.48) ─────────────────────────────

  /**
   * Archiviert den aktuell geöffneten angelegten Eintrag: JSON + referenzierte
   * `image`/`audio`/`video`-Medien gemeinsam nach `_archive` (Req 17.47). Nach Erfolg
   * setzt die App Auswahl zurück und aktualisiert die Liste (Req 17.6); bei Fehler bleibt
   * alles am Ursprungsort und es erscheint eine erkennbare Fehleranzeige (Req 17.48).
   */
  async archiveEntry(): Promise<void> {
    const item = this.created();
    if (!item) return;
    // Ausstehende Eingaben zuerst sichern, damit sie nicht auf einen verschobenen Pfad zielen.
    // Scheitert die Sicherung, wird nicht archiviert (sonst gingen die Eingaben verloren).
    if (!(await this.flushPending('archive'))) return;
    await this.state.archiveEntry(item.entry);
  }

  /**
   * Archiviert den aktuell als unbekannter Wein geöffneten Eintrag: verschiebt das
   * ungenutzte Bild nach `_archive` (Req 17.46).
   */
  async archiveImage(): Promise<void> {
    const item = this.state.selectedItem();
    if (!item || item.kind !== 'unknown') return;
    await this.state.archiveImage(item.image);
  }
}

/** Lesbare Ursache, warum ein Eintrag beim Öffnen nicht gelesen werden konnte. */
function describeLoadError(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === 'NotFoundError') return 'Die Datei wurde nicht gefunden (verschoben, umbenannt oder entfernt).';
  if (err instanceof SyntaxError) return 'Die Datei enthält kein gültiges JSON.';
  return 'Die Datei konnte nicht gelesen werden.';
}

/** Hinweistext, wenn ausstehende Eingaben beim Wechsel nicht gespeichert werden konnten. */
function flushMessage(failure: SaveFailure, context: 'switch' | 'archive'): string {
  const reason =
    failure.status === 'conflict'
      ? 'Die Datei wurde extern verändert.'
      : `Fehler beim Speichern: ${failure.error ?? 'unbekannt'}.`;
  if (context === 'archive') {
    return `Archivieren abgebrochen: Änderungen an „${failure.path}“ konnten nicht gespeichert werden. ${reason} Der Eintrag wurde nicht archiviert.`;
  }
  return `Änderungen an „${failure.path}“ wurden beim Wechsel nicht gespeichert. ${reason} Bitte den Eintrag erneut öffnen und die Änderung wiederholen.`;
}

/** Interne Assistenten-Felder eines Weins. */
function internalOf(wine: Wine): { field_sources?: Record<string, FieldSource>; wineapi_id?: string } {
  const out: { field_sources?: Record<string, FieldSource>; wineapi_id?: string } = {};
  const fs = wine['field_sources'];
  if (fs && typeof fs === 'object' && !Array.isArray(fs)) out.field_sources = fs as Record<string, FieldSource>;
  const id = wine['wineapi_id'];
  if (typeof id === 'string' && id !== '') out.wineapi_id = id;
  return out;
}
