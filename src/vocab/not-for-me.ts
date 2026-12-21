/**
 * Words the reader put outside the levels with "Not for me" (sorting pile, story SP11): a fixed state, not a level.
 * Such a word leaves the sorting pile for good, until it is given back from the word list. Kept per language in
 * localStorage, under word keys (dictionary forms where the language has them), and carried by the backup.
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const NOT_FOR_ME_KEY = 'hilight-not-for-me';
/** At most this many words per language. */
const MAX_PER_LANGUAGE = 5000;

type Stored = Record<string, string[]>;

/** Bumped on each change, for what shows these words. */
export const notForMeVersion = signal(0);

/** Every language's words as stored or as a backup holds them, dropping anything malformed and languages left with none. */
export function cleanNotForMe(value: unknown): Stored | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const result: Stored = Object.create(null) as Stored;
  for (const [language, words] of Object.entries(value)) {
    if (!Array.isArray(words)) continue;
    const kept = [...new Set(words.filter((w): w is string => typeof w === 'string' && w !== ''))].slice(-MAX_PER_LANGUAGE);
    if (kept.length > 0) result[language] = kept;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function stored(): Stored {
  try {
    return cleanNotForMe(JSON.parse(readStored(NOT_FOR_ME_KEY) ?? '{}')) ?? (Object.create(null) as Stored);
  } catch {
    return Object.create(null) as Stored;
  }
}

/** The stored text last read and its words, so that asking of each word of a list does not read the whole list again each time. */
let lastRead: { text: string | null; words: Map<string, ReadonlySet<string>> } | null = null;

/** The words of a language put outside the levels. */
export function notForMe(language: string): ReadonlySet<string> {
  const text = readStored(NOT_FOR_ME_KEY);
  if (lastRead?.text !== text) lastRead = { text, words: new Map(Object.entries(stored()).map(([lang, words]) => [lang, new Set(words)])) };
  return lastRead!.words.get(language) ?? NO_WORDS;
}

const NO_WORDS: ReadonlySet<string> = new Set();

function write(all: Stored): void {
  writeStored(NOT_FOR_ME_KEY, JSON.stringify(all));
  notForMeVersion.value++;
}

/** Every language's words put outside the levels. */
export function allNotForMe(): Readonly<Record<string, readonly string[]>> {
  return stored();
}

export function isNotForMe(language: string, word: string): boolean {
  return notForMe(language).has(word);
}

/** Put words outside the levels (`on`), or give them back. */
export function setNotForMe(language: string, words: readonly string[], on: boolean): void {
  if (words.length === 0) return;
  const all = stored();
  const now = new Set(all[language] ?? []);
  for (const word of words) {
    if (on) now.add(word);
    else now.delete(word);
  }
  const list = [...now].slice(-MAX_PER_LANGUAGE);
  if (list.length > 0) all[language] = list;
  else delete all[language];
  write(all);
}

/** A restored backup's words added to the stored ones. */
export function mergeNotForMe(restored: Stored): void {
  const all = stored();
  for (const [language, words] of Object.entries(restored)) all[language] = [...new Set([...(all[language] ?? []), ...words])].slice(-MAX_PER_LANGUAGE);
  write(all);
}
