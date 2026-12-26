/**
 * What opening a copy of the reader's words does to the words of one language (story KW1): for each word, the level
 * that changed last is kept. The copy's rows carry the date each level was set; this device knows the same.
 *
 * - A word this device has no level for takes the copy's level: an empty device never counts as newer.
 * - A word with a level here takes the copy's only when the copy's change is newer. A level here with no date was set
 *   before dates were kept, so a dated change in the copy is newer.
 * - A row of the copy with no date, or a date in the future (a wrong clock), only fills a gap.
 * - A date in the future here counts as none too: the level would otherwise win over every later change for as long.
 *
 * Planned before anything changes, so that the same plan is shown first (KW3) and then applied.
 */
import type { Level, StoredLevel, VocabRow } from '../types';

/** A date more than a day ahead of now comes from a wrong clock. */
const CLOCK_SLACK_MS = 24 * 60 * 60 * 1000;

export interface WordsHere {
  /** The level the word shows here (0: none). */
  level(word: string): Level;
  /** When the level of the word a level belongs to was last set here, when known. */
  changedAt(word: string): number | undefined;
  /** The word a level belongs to (its dictionary form when known). */
  key(word: string): string;
}

/** A word with another level in the copy than here: both sides, and which one the newer-change rule keeps (KW10). */
export interface Clash {
  word: string;
  copy: { level: StoredLevel; changed?: number };
  here: { level: Level; changed?: number };
  /** The side kept unless the reader picks the other. */
  kept: 'copy' | 'here';
}

export interface ImportPlan {
  /** The rows to write: each under the word its level belongs to, with the copy's date. */
  rows: VocabRow[];
  /** Words this device had no level for. */
  added: number;
  /** Words whose level here is replaced by the copy's newer one. */
  newer: number;
  /** Words with a different level here that changed later here (or the copy's change has no date): they stay. */
  keptHere: number;
  /** Words with the same level in both. */
  same: number;
  /** Every word with another level in both (newer + keptHere of them), each with both sides. */
  clashes: Clash[];
}

/** The plan for one language's rows of a copy. */
export function planImport(language: string, rows: readonly VocabRow[], here: WordsHere, now: number): ImportPlan {
  // A copy may hold several forms of one word: the newest dated one speaks for it, else the first.
  const byKey = new Map<string, { level: StoredLevel; changed: number | undefined }>();
  for (const row of rows) {
    const key = here.key(row.word);
    const changed = trusted(row.changed, now);
    const seen = byKey.get(key);
    if (!seen || (changed !== undefined && (seen.changed === undefined || changed > seen.changed))) byKey.set(key, { level: row.level, changed });
  }
  const plan: ImportPlan = { rows: [], added: 0, newer: 0, keptHere: 0, same: 0, clashes: [] };
  for (const [word, { level, changed }] of byKey) {
    const hereLevel = here.level(word);
    const row: VocabRow = changed === undefined ? { language, word, level } : { language, word, level, changed };
    if (hereLevel === 0) {
      plan.added++;
      plan.rows.push(row);
    } else if (hereLevel === level) {
      plan.same++;
    } else {
      const hereChanged = trusted(here.changedAt(word), now);
      const copyNewer = changed !== undefined && (hereChanged === undefined || changed > hereChanged);
      plan.clashes.push({
        word,
        copy: changed === undefined ? { level } : { level, changed },
        here: hereChanged === undefined ? { level: hereLevel } : { level: hereLevel, changed: hereChanged },
        kept: copyNewer ? 'copy' : 'here',
      });
      if (copyNewer) {
        plan.newer++;
        plan.rows.push(row);
      } else plan.keptHere++;
    }
  }
  return plan;
}

/** The reader's picks in the list of words with another level: word to the side they chose. */
export type Picks = ReadonlyMap<string, 'copy' | 'here'>;

/** The plan with the reader's picks applied: a word they kept here is not written, one they took from the copy is. */
export function withPicks(language: string, plan: ImportPlan, picks: Picks): ImportPlan {
  if (picks.size === 0) return plan;
  const rows = plan.rows.filter((row) => !(picks.get(row.word) === 'here'));
  let { newer, keptHere } = plan;
  for (const clash of plan.clashes) {
    const pick = picks.get(clash.word);
    if (pick === undefined || pick === clash.kept) continue;
    if (pick === 'here') {
      newer--;
      keptHere++;
    } else {
      newer++;
      keptHere--;
      // Dated now: the reader chose it today, so the next copy carries the choice as the newer change.
      rows.push({ language, word: clash.word, level: clash.copy.level });
    }
  }
  return { ...plan, rows, newer, keptHere };
}

/**
 * Replacing this device's words of a language with a copy's (story KW9): every word in the copy takes its level there,
 * with its date there; every word here that the copy does not hold is removed. `saved` are this device's saved words.
 */
export interface ReplacePlan {
  /** Levels to store exactly as given (0 removes the word), with the copy's dates. */
  entries: { word: string; level: Level; changed?: number }[];
  /** Words in both with another level. */
  changeLevel: number;
  /** Words only in the copy. */
  added: number;
  /** Words only here: removed. */
  removed: number;
}

export function planReplace(rows: readonly VocabRow[], here: WordsHere, saved: readonly { word: string; level: Level }[], now: number): ReplacePlan {
  const byKey = new Map<string, { level: StoredLevel; changed: number | undefined }>();
  for (const row of rows) {
    const key = here.key(row.word);
    const changed = trusted(row.changed, now);
    const seen = byKey.get(key);
    if (!seen || (changed !== undefined && (seen.changed === undefined || changed > seen.changed))) byKey.set(key, { level: row.level, changed });
  }
  const plan: ReplacePlan = { entries: [], changeLevel: 0, added: 0, removed: 0 };
  for (const [word, { level, changed }] of byKey) {
    const hereLevel = here.level(word);
    if (hereLevel === level) continue;
    if (hereLevel === 0) plan.added++;
    else plan.changeLevel++;
    plan.entries.push(changed === undefined ? { word, level } : { word, level, changed });
  }
  const removed = new Set<string>();
  for (const { word, level } of saved) {
    const key = here.key(word);
    if (level === 0 || byKey.has(key)) continue;
    removed.add(key);
    plan.entries.push({ word, level: 0 });
  }
  plan.removed = removed.size;
  return plan;
}

function trusted(changed: number | undefined, now: number): number | undefined {
  return changed !== undefined && Number.isFinite(changed) && changed > 0 && changed <= now + CLOCK_SLACK_MS ? changed : undefined;
}
