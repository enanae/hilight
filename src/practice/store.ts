/**
 * Each saved word's place in practice (see schedule.ts), per language, in
 * localStorage under one key:
 *
 *   hilight-practice: { "<language>": { "<word>": { "box": 0-5, "due": <ms>, "missed"?: true } } }
 *
 * Kept on this device only and not part of a backup. When storage cannot be
 * read or written, practice works for the page's lifetime (storage.ts keeps
 * an unwritten value in memory). A record of a word that is no longer saved
 * is ignored, and dropped by prune().
 */
import { readStored, writeStored } from '../storage';
import { isRecord, type PracticeRecord } from './schedule';

export const PRACTICE_KEY = 'hilight-practice';

type Stored = Record<string, Record<string, PracticeRecord>>;

function stored(): Stored {
  try {
    const parsed: unknown = JSON.parse(readStored(PRACTICE_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

/** The valid records of a language, by word. */
export function records(language: string): Record<string, PracticeRecord> {
  const words = stored()[language];
  const result: Record<string, PracticeRecord> = Object.create(null);
  if (typeof words !== 'object' || words === null) return result;
  for (const [word, record] of Object.entries(words)) if (isRecord(record)) result[word] = record;
  return result;
}

function write(all: Stored, language: string, words: Record<string, PracticeRecord>): void {
  writeStored(PRACTICE_KEY, JSON.stringify({ ...all, [language]: words }));
}

/** Store one word's record. */
export function saveRecord(language: string, word: string, record: PracticeRecord): void {
  const all = stored();
  write(all, language, { ...records(language), [word]: record });
}

/** Drop the records of words that are not in `saved` (forgotten or removed since). */
export function prune(language: string, saved: ReadonlySet<string>): void {
  const current = records(language);
  const kept = Object.fromEntries(Object.entries(current).filter(([word]) => saved.has(word)));
  if (Object.keys(kept).length !== Object.keys(current).length) write(stored(), language, kept);
}
