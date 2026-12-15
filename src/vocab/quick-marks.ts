/**
 * Words marked with one tap while reading (story QM4): a tap gives an unmarked word the first level after Unknown,
 * and the word is noted here with its book, chapter and the sentence it was tapped in, as still waiting for its own
 * level. A reader with more than three levels gives it later, at the chapter's end (QM5) or from Sort (QM6).
 *
 * A word leaves the note as soon as its level is no longer the one the tap gave (a level from its panel, Sort,
 * practice, a second tap). Kept per language in localStorage and carried by the backup.
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import type { Level } from '../types';

export const QUICK_MARKS_KEY = 'hilight-quick-marks';
/** At most this many words per language are kept, the newest. */
const MAX_PER_LANGUAGE = 2000;

export interface QuickMark {
  /** The word's key, as its level is stored (its dictionary form where known). */
  word: string;
  /** The level the tap gave it. */
  level: Level;
  /** The book (diary.ts bookIdOf) and the section it was tapped in. */
  book: string;
  section: number;
  /** The sentence it was tapped in, as printed; empty when none was found. */
  sentence: string;
  /** When, in ms. */
  at: number;
}

type Stored = Record<string, QuickMark[]>;

/** Bumped on each change, for what shows these words. */
export const quickMarksVersion = signal(0);

function isQuickMark(value: unknown): value is QuickMark {
  const m = value as Partial<QuickMark> | null;
  return (
    typeof m === 'object' &&
    m !== null &&
    typeof m.word === 'string' &&
    m.word !== '' &&
    typeof m.level === 'number' &&
    typeof m.book === 'string' &&
    Number.isInteger(m.section) &&
    typeof m.sentence === 'string' &&
    typeof m.at === 'number'
  );
}

/** Every language's notes as stored or as a backup holds them, dropping anything malformed and languages left with none. */
export function cleanQuickMarks(value: unknown): Stored | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const result: Stored = Object.create(null) as Stored;
  for (const [language, marks] of Object.entries(value)) {
    if (!Array.isArray(marks)) continue;
    const kept = newestPerWord(marks.filter(isQuickMark));
    if (kept.length > 0) result[language] = kept;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** One note per word, the newest, oldest first, at most MAX_PER_LANGUAGE. */
function newestPerWord(marks: readonly QuickMark[]): QuickMark[] {
  const byWord = new Map<string, QuickMark>();
  for (const mark of [...marks].sort((a, b) => a.at - b.at)) {
    byWord.delete(mark.word);
    byWord.set(mark.word, mark);
  }
  return [...byWord.values()].slice(-MAX_PER_LANGUAGE);
}

function stored(): Stored {
  try {
    return cleanQuickMarks(JSON.parse(readStored(QUICK_MARKS_KEY) ?? '{}')) ?? {};
  } catch {
    return {};
  }
}

function save(all: Stored): void {
  writeStored(QUICK_MARKS_KEY, JSON.stringify(all));
  quickMarksVersion.value++;
}

/** Note a word a tap just gave its first level. */
export function noteQuickMark(language: string, mark: QuickMark): void {
  const all = stored();
  all[language] = newestPerWord([...(all[language] ?? []), mark]);
  save(all);
}

/** The notes of a language whose words still have the level the tap gave; `levelOf` reads a word's level now. */
export function waitingMarks(language: string, levelOf: (word: string) => Level): QuickMark[] {
  return (stored()[language] ?? []).filter((mark) => levelOf(mark.word) === mark.level);
}

/** Drop the notes of words whose level changed since the tap (QM4). */
export function dropChanged(language: string, levelOf: (word: string) => Level): void {
  const all = stored();
  const marks = all[language];
  if (!marks) return;
  const kept = marks.filter((mark) => levelOf(mark.word) === mark.level);
  if (kept.length === marks.length) return;
  if (kept.length > 0) all[language] = kept;
  else delete all[language];
  save(all);
}

/** Merge a backup's notes into this device's: per word, the newer note wins. */
export function mergeQuickMarks(value: Stored): void {
  const all = stored();
  for (const [language, marks] of Object.entries(value)) all[language] = newestPerWord([...(all[language] ?? []), ...marks]);
  save(all);
}
