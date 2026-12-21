/**
 * Where a word's definition was last opened: the sentence it stood in, the
 * book and the day, per language. Shown the next time the word is looked up,
 * in this book or another. Kept on this device only, newest 1,000 words per
 * language.
 */
import { isLocalStorage, readStored, writesLater, writeStoredLater } from '../storage';

const KEY = 'hilight-encounters';
const MAX_PER_LANGUAGE = 1000;
const MAX_SENTENCE_CHARS = 300;

export interface Encounter {
  sentence: string;
  /** The book's title; empty for a book without one. */
  book: string;
  /** When, in milliseconds since 1970. */
  at: number;
  /** The chapter it was in, as the footline names it ("Capítulo uno"), when known. */
  chapter?: string;
  /** The section of the book it was in; absent for a lookup kept before 11 Dec. */
  section?: number;
}

type Stored = Record<string, Record<string, Encounter>>;

function isEncounter(value: unknown): value is Encounter {
  const e = value as Encounter | null;
  return typeof e === 'object' && e !== null && typeof e.sentence === 'string' && typeof e.book === 'string' && Number.isFinite(e.at);
}

/**
 * What is stored, read once and kept: it is asked for at every word the panel opens, Next word included, and reading
 * it meant reading up to a thousand sentences per language each time. Changes are written a moment later
 * (writeStoredLater). Read again when another tab changes it, or a backup is restored into it (it is then written
 * through writeStored, and read again here at the next question, as the raw value no longer matches).
 */
/** `raw` is undefined for a change not written yet: no stored value is then the same as it. */
let kept: { raw: string | null | undefined; value: Stored } | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || (event.key === null && isLocalStorage(event.storageArea))) kept = null;
  });
}

function parse(raw: string | null): Stored {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

function stored(): Stored {
  // While this page's own change waits to be written, what is kept is the newest there is.
  if (kept && writesLater(KEY)) return kept.value;
  const raw = readStored(KEY);
  if (kept?.raw !== raw) kept = { raw, value: parse(raw) };
  return kept.value;
}

/** The last time this word's definition was opened, or null. */
export function lastEncounter(language: string, word: string): Encounter | null {
  const words = stored()[language];
  const found = words && Object.hasOwn(words, word) ? words[word] : null;
  return isEncounter(found) ? found : null;
}

/** Every word's last lookup in the language, by the word looked up. */
export function allEncounters(language: string): Record<string, Encounter> {
  const words = stored()[language] ?? {};
  return Object.fromEntries(Object.entries(words).filter((e): e is [string, Encounter] => isEncounter(e[1])));
}

/** Remember this lookup as the word's last one; the oldest words beyond 1,000 are dropped. */
export function recordEncounter(language: string, word: string, encounter: Encounter): void {
  const all = stored();
  const words: Record<string, Encounter> = Object.assign(Object.create(null), all[language]);
  // Deleting first puts the word at the end, so the object's order is oldest first.
  delete words[word];
  words[word] = { ...encounter, sentence: encounter.sentence.slice(0, MAX_SENTENCE_CHARS) };
  const keys = Object.keys(words);
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_PER_LANGUAGE))) delete words[old];
  const value: Stored = { ...all, [language]: words };
  kept = { raw: undefined, value };
  writeStoredLater(KEY, () => {
    const raw = JSON.stringify(kept?.value ?? value);
    kept = { raw, value: kept?.value ?? value };
    return raw;
  });
}
