/**
 * The per-word stores a backup holds besides the saved words: where each
 * word was last looked up (encounters.ts), each word's place in practice
 * (practice/store.ts), each saved phrase's place in practice and each card's
 * place among the cards of words in phrases (practice/phrase-words.ts). All are kept per language, then per
 * word (or card).
 *
 * A restore merges them word by word and keeps the newer record: the lookup
 * with the later time, the practice record of the later review. A record
 * already on this device wins a tie. Nothing on the device is removed, and a
 * language this version does not list is left as it is on the device.
 */
import { readStored, writeStored } from '../storage';
import { PHRASE_PRACTICE_KEY, PRACTICE_KEY } from '../practice/store';
import { PHRASE_WORD_PRACTICE_KEY } from '../practice/phrase-words';
import { DAY_MS, INTERVAL_DAYS, isRecord, type PracticeRecord } from '../practice/schedule';
import type { Encounter } from './encounters';

/** As encounters.ts keeps them: its key and limits. */
const LOOKUPS_KEY = 'hilight-encounters';
const LOOKUPS_MAX_PER_LANGUAGE = 1000;
const SENTENCE_MAX_CHARS = 300;

export type Lookups = Record<string, Record<string, Encounter>>;
export type PracticeRecords = Record<string, Record<string, PracticeRecord>>;

type Entries<T> = Record<string, Record<string, T>>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Objects keyed by language or word have no prototype, so that "constructor" is a key like any other. */
const empty = <T>(): Record<string, T> => Object.create(null) as Record<string, T>;

/** The entries `keep` accepts, in the languages `wanted` accepts; a language left with none is dropped. */
function clean<T>(value: unknown, wanted: (code: string) => boolean, keep: (entry: unknown) => T | undefined): Entries<T> {
  const result = empty<Record<string, T>>();
  if (!isObject(value)) return result;
  for (const [language, words] of Object.entries(value)) {
    if (!wanted(language) || !isObject(words)) continue;
    const kept = empty<T>();
    let count = 0;
    for (const [word, entry] of Object.entries(words)) {
      const cleaned = word === '' ? undefined : keep(entry);
      if (cleaned === undefined) continue;
      kept[word] = cleaned;
      count++;
    }
    if (count > 0) result[language] = kept;
  }
  return result;
}

function keepLookup(entry: unknown): Encounter | undefined {
  if (!isObject(entry) || typeof entry.sentence !== 'string' || typeof entry.book !== 'string' || !Number.isFinite(entry.at)) return undefined;
  return { sentence: entry.sentence.slice(0, SENTENCE_MAX_CHARS), book: entry.book, at: entry.at as number };
}

function keepRecord(entry: unknown): PracticeRecord | undefined {
  if (!isRecord(entry)) return undefined;
  return {
    box: entry.box,
    due: entry.due,
    ...(entry.missed ? { missed: true as const } : {}),
    ...(entry.step !== undefined ? { step: entry.step } : {}),
    ...(entry.level !== undefined ? { level: entry.level } : {}),
  };
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(readStored(key) ?? 'null') as unknown;
  } catch {
    return undefined;
  }
}

const any = (): boolean => true;

/** Lookups from a file: well formed ones, in the languages `wanted` accepts. */
export const cleanLookups = (value: unknown, wanted: (code: string) => boolean): Lookups => clean(value, wanted, keepLookup);
/** Practice records from a file, likewise. */
export const cleanPractice = (value: unknown, wanted: (code: string) => boolean): PracticeRecords => clean(value, wanted, keepRecord);

/** Every language's lookups on this device, and its practice records. */
export const storedLookups = (): Lookups => clean(readJson(LOOKUPS_KEY), any, keepLookup);
export const storedPractice = (): PracticeRecords => clean(readJson(PRACTICE_KEY), any, keepRecord);
/** The records of the cards of words in phrases (src/practice/phrase-words.ts), in the same shape, by card key. */
export const storedPhraseWordPractice = (): PracticeRecords => clean(readJson(PHRASE_WORD_PRACTICE_KEY), any, keepRecord);

/** The places of saved phrases in practice (src/practice/store.ts), in the same shape, by phrase id. */
export const storedPhrasePractice = (): PracticeRecords => clean(readJson(PHRASE_PRACTICE_KEY), any, keepRecord);

/** When the card was last answered, as far as its record says: a correct answer is due one box-interval later, a miss is due at once. */
export function reviewedAt(record: PracticeRecord): number {
  return record.box === 0 ? record.due : record.due - INTERVAL_DAYS[record.box - 1]! * DAY_MS;
}

/** Merge restored records into stored ones: per word, the one with the greater `when` wins. Returns the result and how many restored records won. */
function mergeWords<T>(stored: Entries<T>, restored: Entries<T>, when: (entry: T) => number): { merged: Entries<T>; won: number } {
  const merged = empty<Record<string, T>>();
  for (const [language, words] of Object.entries(stored)) merged[language] = Object.assign(empty<T>(), words);
  let won = 0;
  for (const [language, words] of Object.entries(restored)) {
    const target = (merged[language] ??= empty<T>());
    for (const [word, entry] of Object.entries(words)) {
      const current = Object.hasOwn(target, word) ? target[word] : undefined;
      if (current !== undefined && when(entry) <= when(current)) continue;
      target[word] = entry;
      won++;
    }
  }
  return { merged, won };
}

/**
 * Merge restored lookups into this device's: per word the later one wins. The
 * oldest beyond 1,000 a language are dropped, as when a lookup is recorded.
 * Returns how many lookups of the file were taken.
 */
export function mergeLookups(restored: Lookups): number {
  const { merged, won } = mergeWords(storedLookups(), restored, (e) => e.at);
  if (won === 0) return 0;
  const result: Lookups = {};
  for (const [language, words] of Object.entries(merged)) {
    // The stored object's order is oldest first (see recordEncounter).
    const newest = Object.entries(words)
      .sort(([, a], [, b]) => a.at - b.at)
      .slice(-LOOKUPS_MAX_PER_LANGUAGE);
    result[language] = Object.fromEntries(newest);
  }
  writeStored(LOOKUPS_KEY, JSON.stringify(result));
  return won;
}

/** Merge restored practice records into this device's: per word the later review wins. Returns how many records of the file were taken. */
export function mergePractice(restored: PracticeRecords): number {
  const { merged, won } = mergeWords(storedPractice(), restored, reviewedAt);
  if (won > 0) writeStored(PRACTICE_KEY, JSON.stringify(merged));
  return won;
}

/** The same for the cards of words in phrases, card by card. */
export function mergePhraseWordPractice(restored: PracticeRecords): number {
  const { merged, won } = mergeWords(storedPhraseWordPractice(), restored, reviewedAt);
  if (won > 0) writeStored(PHRASE_WORD_PRACTICE_KEY, JSON.stringify(merged));
  return won;
}

/** The same for the saved phrases' own records, phrase by phrase. */
export function mergePhrasePractice(restored: PracticeRecords): number {
  const { merged, won } = mergeWords(storedPhrasePractice(), restored, reviewedAt);
  if (won > 0) writeStored(PHRASE_PRACTICE_KEY, JSON.stringify(merged));
  return won;
}
