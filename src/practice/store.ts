/**
 * Each saved word's place in practice (see schedule.ts), per language, in
 * localStorage under one key:
 *
 *   hilight-practice: { "<language>": { "<word>": { "box": 0-5, "due": <ms>, "missed"?: true, "step"?: 0-3, "level"?: <level> } } }
 *
 * A step is stored under its code (storedStep in steps.ts), and read and written here as a step.
 *
 * Kept on this device only and not part of a backup. When storage cannot be
 * read or written, practice works for the page's lifetime (storage.ts keeps
 * an unwritten value in memory). A record of a word that is no longer saved
 * is ignored, and dropped by prune().
 */
import { readStored, writeStored } from '../storage';
import { isRecord, type PracticeRecord } from './schedule';
import { storedStep } from './steps';

export const PRACTICE_KEY = 'hilight-practice';
/** The saved phrases' places in practice, in the same shape by phrase id (its words joined by a space). */
export const PHRASE_PRACTICE_KEY = 'hilight-practice-phrase-records';

type Stored = Record<string, Record<string, PracticeRecord>>;

function stored(key = PRACTICE_KEY): Stored {
  try {
    const parsed: unknown = JSON.parse(readStored(key) ?? '{}');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

/** The valid records of a language, by word (by phrase id with PHRASE_PRACTICE_KEY). */
export function records(language: string, key = PRACTICE_KEY): Record<string, PracticeRecord> {
  const words = stored(key)[language];
  const result: Record<string, PracticeRecord> = Object.create(null);
  if (typeof words !== 'object' || words === null) return result;
  for (const [word, record] of Object.entries(words)) if (isRecord(record)) result[word] = withStep(record, storedStep);
  return result;
}

/** A record with its step turned to or from its stored code (the same swap both ways). */
function withStep(record: PracticeRecord, turn: (code: number) => number): PracticeRecord {
  return record.step === undefined ? record : { ...record, step: turn(record.step) as PracticeRecord['step'] };
}

/** Write a language's records, read as steps, with their steps as stored codes. */
function write(all: Stored, language: string, words: Record<string, PracticeRecord>, key = PRACTICE_KEY): void {
  const coded = Object.fromEntries(Object.entries(words).map(([word, record]) => [word, withStep(record, storedStep)]));
  writeStored(key, JSON.stringify({ ...all, [language]: coded }));
}

const savedListeners = new Set<() => void>();

/** Hear of every record stored by saveRecord (a card answered); returns a function that stops. */
export function onRecordSaved(listener: () => void): () => void {
  savedListeners.add(listener);
  return () => {
    savedListeners.delete(listener);
  };
}

/** Store one word's record (a phrase's with PHRASE_PRACTICE_KEY). */
export function saveRecord(language: string, word: string, record: PracticeRecord, key = PRACTICE_KEY): void {
  const all = stored(key);
  write(all, language, { ...records(language, key), [word]: record }, key);
  for (const listener of [...savedListeners]) listener();
}

/** Put back a record as it was before an answer that was taken back: `record` undefined drops it. */
export function restoreRecord(language: string, word: string, record: PracticeRecord | undefined, key = PRACTICE_KEY): void {
  const { [word]: _, ...others } = records(language, key);
  write(stored(key), language, record ? { ...others, [word]: record } : others, key);
}

/** Drop the records of words that are not in `saved` (forgotten or removed since). */
export function prune(language: string, saved: ReadonlySet<string>, key = PRACTICE_KEY): void {
  const current = records(language, key);
  const kept = Object.fromEntries(Object.entries(current).filter(([word]) => saved.has(word)));
  if (Object.keys(kept).length !== Object.keys(current).length) write(stored(key), language, kept, key);
}

/**
 * Saved levels of printed forms moved to their dictionary form (vocabulary.ts):
 * each form's record goes to its dictionary form, unless that has a record of
 * its own; the form's record is dropped either way.
 */
export function moveRecords(language: string, moves: readonly { from: string; to: string }[]): void {
  const current = records(language);
  let changed = false;
  for (const { from, to } of moves) {
    const record = current[from];
    if (!record) continue;
    if (!current[to]) current[to] = record;
    delete current[from];
    changed = true;
  }
  if (changed) write(stored(), language, current);
}
