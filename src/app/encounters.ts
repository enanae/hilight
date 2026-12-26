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
  /** The definition the word panel showed there. */
  definition?: string;
  /** That one was only the usual definition: nothing in the sentence said which is meant. */
  guessed?: true;
  /** The definition of an earlier sentence that did say which is meant, while this one's does not. */
  earlierDefinition?: string;
  /** How the panel read the word there, where that is not its usual reading (頭 as とう in 1頭). */
  reading?: string;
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

/** Definitions longer than this are cut: the start is enough to find it again (shown-definition.ts). */
const MAX_DEFINITION_CHARS = 300;

/** Whether two texts are the same sentence: one may be cut to the stretch around the word (clipAroundWord). */
export function isSameSentence(a: string, b: string): boolean {
  const [first, second] = [a, b].map((text) => text.replace(/^…|…$/gu, '').replace(/\s+/gu, ' ').trim()) as [string, string];
  return first !== '' && second !== '' && (first.includes(second) || second.includes(first));
}

/**
 * Remember the definition the panel showed for the word in this sentence, where that is the sentence kept for it;
 * `settled` is false where it was only a guess, which never replaces what the same sentence settled before.
 */
export function recordDefinition(language: string, word: string, sentence: string, shown: { text: string; settled: boolean; reading?: string }): void {
  const met = lastEncounter(language, word);
  if (!met || !isSameSentence(met.sentence, sentence)) return;
  const definition = shown.text.slice(0, MAX_DEFINITION_CHARS);
  if (met.definition !== undefined && !met.guessed && !shown.settled) return;
  if (met.definition === definition && !met.guessed === shown.settled && met.reading === shown.reading) return;
  const { guessed: _, reading: __, earlierDefinition, ...place } = met;
  keepEncounter(language, word, { ...place, definition, ...(shown.reading !== undefined && { reading: shown.reading }), ...(shown.settled ? {} : { guessed: true, ...(earlierDefinition !== undefined && { earlierDefinition }) }) });
}

/** What the word's last lookup says of its definition, for a new one in `sentence`: the same there, else as an earlier one. */
function definitionKept(before: Encounter | null, sentence: string): Partial<Encounter> {
  if (!before) return {};
  const { definition, guessed, earlierDefinition, reading } = before;
  if (isSameSentence(before.sentence, sentence)) return { ...(definition !== undefined && { definition }), ...(guessed && { guessed }), ...(earlierDefinition !== undefined && { earlierDefinition }), ...(reading !== undefined && { reading }) };
  const settled = guessed ? earlierDefinition : (definition ?? earlierDefinition);
  return settled === undefined ? {} : { earlierDefinition: settled };
}

/** Remember this lookup as the word's last one; the oldest words beyond 1,000 are dropped. */
export function recordEncounter(language: string, word: string, encounter: Encounter): void {
  keepEncounter(language, word, { ...definitionKept(lastEncounter(language, word), encounter.sentence), ...encounter });
}

function keepEncounter(language: string, word: string, encounter: Encounter): void {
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
