import { Candidate, MappedWine } from './assist.model';
import { Verdict, candidateMatches, classify } from './classify';
import { LabelRead } from './providers/claude-vision.provider';

/**
 * Stufenlogik der Etikett-Erkennung (Spec wineapi-search Req 7), unabhängig von Angular
 * und Netzwerk: die Provider kommen als Funktionen herein, damit Tests die Aufrufe zählen.
 */
export interface RecognitionDeps {
  /** Vision-Modelle in Reihenfolge (Standard, Fallback); leer ohne Anthropic-Schlüssel. */
  models: string[];
  readLabel(image: Blob, model: string): Promise<LabelRead>;
  /** Kostenlose Zweitquelle; `null`, wenn nicht aktiv. */
  searchVinofyi: ((name: string) => Promise<Candidate[]>) | null;
  /** WineAPI-Textsuche; `null`, wenn nicht nutzbar, abgeschaltet oder Limit erreicht. */
  searchWineApi: (() => ((name: string) => Promise<Candidate[]>) | null);
  /** WineAPI-Bildsuche als letzte Stufe; `null`, wenn nicht eingeschaltet. */
  identifyImage: (() => ((image: Blob) => Promise<Candidate[]>) | null);
}

export interface RecognitionResult {
  verdict: Verdict;
  label: Partial<MappedWine>;
  sure: string[];
  candidates: Candidate[];
  matched: Candidate | null;
  /** Genutzte Stufen, z. B. `claude-haiku-5-5`, `wineapi-bild`. */
  stages: string[];
  /** Meldungen nicht tödlicher Fehler einzelner Stufen. */
  notes: string[];
}

const RANK: Record<Verdict, number> = { 'nicht erkannt': 0, unsicher: 1, wahrscheinlich: 2 };

function pickMatch(label: Partial<MappedWine>, candidates: Candidate[]): Candidate | null {
  // WineAPI-Kandidaten zuerst (mit Jahrgang), dann vinofyi.
  const ordered = [
    ...candidates.filter((c) => c.provider === 'wineapi'),
    ...candidates.filter((c) => c.provider !== 'wineapi'),
  ];
  return ordered.find((c) => candidateMatches(label, c)) ?? null;
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Fehler, die den ganzen Lauf betreffen (Schlüssel, Limit, Abbruch), nicht schlucken. */
export type FatalCheck = (err: unknown) => boolean;

/**
 * Erkennt ein Bild: (1) Vision-Standard, (2) Vision-Fallback, jeweils mit Katalogabgleich
 * über den gelesenen Namen, (3) optional WineAPI-Bildsuche nur ohne gelesenen Namen.
 * Bricht nach dem ersten `wahrscheinlich` ab (Req 7.1).
 */
export async function recognize(
  image: Blob,
  deps: RecognitionDeps,
  isFatal: FatalCheck = () => false,
): Promise<RecognitionResult> {
  let best: RecognitionResult = {
    verdict: 'nicht erkannt',
    label: {},
    sure: [],
    candidates: [],
    matched: null,
    stages: [],
    notes: [],
  };
  const stages: string[] = [];
  const notes: string[] = [];
  let lastName: string | null = null;
  let lastCandidates: Candidate[] = [];

  for (const model of deps.models) {
    let read: LabelRead;
    try {
      stages.push(model);
      read = await deps.readLabel(image, model);
    } catch (err) {
      if (isFatal(err)) throw err;
      notes.push(message(err));
      continue;
    }
    let candidates = lastCandidates;
    const name = read.fields.name ?? null;
    if (name && name !== lastName) {
      candidates = [];
      const wineApi = deps.searchWineApi();
      for (const [label, search] of [
        ['wineapi', wineApi],
        ['vinofyi', deps.searchVinofyi],
      ] as const) {
        if (!search) continue;
        try {
          candidates.push(...(await search(name)));
        } catch (err) {
          if (isFatal(err)) throw err;
          notes.push(message(err));
          void label;
        }
      }
      lastName = name;
      lastCandidates = candidates;
    }
    const matched = pickMatch(read.fields, candidates);
    const verdict = classify(read.fields, read.sure, matched);
    if (RANK[verdict] > RANK[best.verdict] || best.stages.length === 0) {
      best = { verdict, label: read.fields, sure: read.sure, candidates, matched, stages: [], notes: [] };
    }
    if (verdict === 'wahrscheinlich') break;
  }

  if (best.verdict === 'nicht erkannt') {
    const identify = deps.identifyImage();
    if (identify) {
      try {
        stages.push('wineapi-bild');
        const candidates = await identify(image);
        if (candidates.length > 0) {
          best = {
            verdict: 'unsicher',
            label: {},
            sure: [],
            candidates,
            matched: candidates[0],
            stages: [],
            notes: [],
          };
        }
      } catch (err) {
        if (isFatal(err)) throw err;
        notes.push(message(err));
      }
    }
  }

  return { ...best, stages, notes };
}
