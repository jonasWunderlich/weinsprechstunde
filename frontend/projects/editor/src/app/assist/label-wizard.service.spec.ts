import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Wine } from '@weinsprechstunde/shared';
import { LabelWizardService, WizardResult, wizardCandidates } from './label-wizard.service';
import { EditorStateService } from '../services/editor-state.service';
import { FileSystemAccessService, ImageEntry, WineEntry } from '../services/file-system-access.service';
import { FromImageService } from '../services/from-image.service';
import { ArchiveService } from '../services/archive.service';
import { RecognitionResult } from './recognition';

const image = (name: string, assigned = false): ImageEntry => ({
  name,
  path: `2026/${name}`,
  dirSegments: ['2026'],
  date: 0,
  dateSource: 'lastModified',
  assigned,
});

const recognition = (over: Partial<RecognitionResult> = {}): RecognitionResult => ({
  verdict: 'wahrscheinlich',
  label: { name: 'Keller Riesling', year: 2020 },
  sure: ['name'],
  candidates: [],
  matched: null,
  stages: ['haiku'],
  notes: [],
  ...over,
});

const result = (img: ImageEntry, checked: boolean, entry: WineEntry | null = null, rec = recognition()): WizardResult => ({
  item: { id: entry?.path ?? img.path, image: img, entry, rotation: 0, crop: null },
  status: 'fertig',
  recognition: rec,
  error: null,
  chosen: null,
  edits: {},
  checked,
});

describe('LabelWizardService – Übernehmen (Req 8, 13.2)', () => {
  let wizard: LabelWizardService;
  const refresh = vi.fn(async () => undefined);
  const openPath = vi.fn();
  const createDraft = vi.fn(async (_img: ImageEntry, wine: Wine) => ({ path: 'x.json', wine, lastModified: 1, image: _img }));
  const readJson = vi.fn();
  const writeJson = vi.fn(async () => 2);

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: EditorStateService, useValue: { refresh, openPath, entries: () => [], images: () => [] } },
        {
          provide: FileSystemAccessService,
          useValue: { readJson, writeJson, readImageExifDate: async () => '2026-11-01' },
        },
        { provide: FromImageService, useValue: { createDraft } },
        { provide: ArchiveService, useValue: {} },
      ],
    });
    wizard = TestBed.inject(LabelWizardService);
  });

  it('übernimmt nur angehakte Ergebnisse und liest danach neu ein', async () => {
    wizard.results.set([result(image('a.jpg'), true), result(image('b.jpg'), false)]);
    await wizard.apply();
    expect(createDraft).toHaveBeenCalledTimes(1);
    const [img, wine] = createDraft.mock.calls[0];
    expect(img.name).toBe('a.jpg');
    expect(wine).toMatchObject({ name: 'Keller Riesling', year: 2020, tasting_date: '2026-11-01' });
    expect((wine['field_sources'] as Record<string, { source: string }>)['name'].source).toBe('label');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(wizard.summary()).toMatchObject({ created: 1, completed: 0 });
    expect(wizard.step()).toBe('fertig');
  });

  it('ersetzt keine bestehende JSON: Konflikt wird übersprungen', async () => {
    createDraft.mockRejectedValueOnce(new Error('Es existiert bereits eine JSON-Datei für dieses Bild: x'));
    wizard.results.set([result(image('a.jpg'), true)]);
    await wizard.apply();
    expect(wizard.summary()?.skipped[0]).toContain('Konflikt');
    expect(writeJson).not.toHaveBeenCalled();
  });

  it('ergänzt bei angelegten Weinen nur leere Felder', async () => {
    const entry = { path: '2026/w.json', dirSegments: ['2026'], wine: { image: 'c.jpg', year: 2018 } } as unknown as WineEntry;
    readJson.mockResolvedValueOnce({ wine: { image: 'c.jpg', year: 2018, note: 'bleibt' }, lastModified: 5 });
    wizard.results.set([result(image('c.jpg', true), true, entry)]);
    await wizard.apply();
    expect(writeJson).toHaveBeenCalledTimes(1);
    const [path, wine, lm] = writeJson.mock.calls[0] as unknown as [string, Wine, number];
    expect(path).toBe('2026/w.json');
    expect(lm).toBe(5);
    expect(wine).toMatchObject({ name: 'Keller Riesling', year: 2018, note: 'bleibt' });
    expect(wizard.summary()?.completed).toBe(1);
  });

  it('ohne gelesenen Namen wird nichts angelegt', async () => {
    wizard.results.set([result(image('a.jpg'), true, null, recognition({ verdict: 'nicht erkannt', label: {} }))]);
    await wizard.apply();
    expect(createDraft).not.toHaveBeenCalled();
    expect(wizard.summary()?.skipped[0]).toContain('kein Name');
  });

  it('Änderungen von Hand haben Vorrang vor dem Etikett', async () => {
    const r = { ...result(image('a.jpg'), true), edits: { name: 'Korrigiert' } };
    wizard.results.set([r]);
    await wizard.apply();
    const wine = createDraft.mock.calls[0][1];
    expect(wine.name).toBe('Korrigiert');
    expect((wine['field_sources'] as Record<string, { source: string }>)['name'].source).toBe('manual');
  });
});

describe('LabelWizardService – Einzelstart aus dem Formular', () => {
  it('lässt den Wein nach dem Übernehmen geöffnet und schließt den Wizard', async () => {
    const openPath = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: EditorStateService, useValue: { refresh: async () => undefined, openPath, entries: () => [], images: () => [] } },
        { provide: FileSystemAccessService, useValue: { readImageExifDate: async () => null } },
        {
          provide: FromImageService,
          useValue: { createDraft: async (img: ImageEntry, wine: Wine) => ({ path: '2026/a.json', wine, lastModified: 1, image: img }) },
        },
        { provide: ArchiveService, useValue: {} },
      ],
    });
    const wizard = TestBed.inject(LabelWizardService);
    wizard.openSingle(image('a.jpg'), null);
    wizard.results.set([result(image('a.jpg'), true)]);
    await wizard.apply();
    expect(openPath).toHaveBeenCalledWith('2026/a.json');
    expect(wizard.isOpen()).toBe(false);
  });
});

describe('wizardCandidates (Req 5.1)', () => {
  it('Bilder ohne JSON und angelegte Weine ohne Namen mit Bild', () => {
    const imgs = [image('a.jpg'), image('b.jpg', true), image('c.jpg', true)];
    const entries = [
      { path: '2026/b.json', dirSegments: ['2026'], wine: { name: 'Hat Namen', image: 'b.jpg' } },
      { path: '2026/c.json', dirSegments: ['2026'], wine: { image: 'c.jpg' } },
    ] as unknown as WineEntry[];
    const ids = wizardCandidates(entries, imgs).map((i) => i.id).sort();
    expect(ids).toEqual(['2026/a.jpg', '2026/c.json']);
  });
});
