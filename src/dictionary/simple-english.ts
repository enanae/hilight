/**
 * Short definitions in simple words for an English word, from Simple English Wiktionary, a dictionary written for
 * people learning English. English Wiktionary lists a word's senses by their history and defines them for people who
 * already know English: a news article's "letter" was "a symbol in an alphabet, one of its members", "tend" was "to
 * make a tender of" (English round 1, 23 Dec 2026). The simple definitions mostly start with the meaning used today,
 * so they come first in the word's entry, and the full dictionary's stay below them. Where a common word has more than
 * one everyday meaning ("platform", "state"), a definition written for HiLight gives them together, above the others.
 *
 * tools/build-simple-english.py cuts them into small parts beside the downloadable English dictionary; a lookup reads
 * the one part that holds the word, from the downloaded dictionary or else from the site, and keeps it for offline
 * use. Without the part (offline, never read before) the entry is the full dictionary's alone, as it always was.
 */
import type { Definition, DictionaryEntry } from '../types';
import { primaryLanguage } from '../text/word-key';
import { partHolding, type DictionaryPart, readSimplePart } from './offline-dictionary';

/** How long to wait before a part that could not be read is asked for again. */
const ASK_AGAIN_MS = 30_000;

let listed: readonly DictionaryPart[] | null = null;
let listing: Promise<void> | null = null;
/** The text of each part read, by file name: about 3 MB when every part is. */
const texts = new Map<string, string>();
const reading = new Map<string, Promise<void>>();
const failedAt = new Map<string, number>();

const isEnglish = (language: string) => primaryLanguage(language) === 'en';

function loadList(): Promise<void> {
  listing ??= import('./simple-english-parts.json').then(
    (module) => void (listed = module.default),
    () => void (listing = null),
  );
  return listing;
}

function readPart(part: DictionaryPart): Promise<void> {
  if (isRead(part)) return Promise.resolve();
  let read = reading.get(part.file);
  if (!read) {
    read = readSimplePart(part)
      .then((text) => void (text === null ? failedAt.set(part.file, Date.now()) : texts.set(part.file, text)))
      .finally(() => reading.delete(part.file));
    reading.set(part.file, read);
  }
  return read;
}

/** Whether the part is in memory, or could not be read a moment ago. */
const isRead = (part: DictionaryPart) => texts.has(part.file) || Date.now() - (failedAt.get(part.file) ?? -Infinity) < ASK_AGAIN_MS;

/** Reads the parts that hold the words; never fails. Nothing to read for another language. */
export async function loadSimpleEnglish(language: string, words: readonly string[]): Promise<void> {
  if (!isEnglish(language)) return;
  await loadList();
  await Promise.all(partsOf(words).map(readPart));
}

/** Whether the words' parts are read, or cannot be: until then an entry made with them may lack its simple definitions. */
export function simpleEnglishSettled(language: string, words: readonly string[]): boolean {
  return !isEnglish(language) || (listed !== null && partsOf(words).every(isRead));
}

function partsOf(words: readonly string[]): DictionaryPart[] {
  const parts = words.map((word) => listed && partHolding(listed, word)).filter((part) => part !== null);
  return [...new Set(parts)];
}

/** The words whose simple definitions an entry shows: the word, and each dictionary form it gives the definitions of. */
export function wordsOfEntry(word: string, entry: DictionaryEntry): string[] {
  const forms = (entry.lemmaDefinitions ?? []).map((definition) => definition.of);
  return [...new Set([entry.word, word, entry.lemma, ...forms].filter((form) => form !== undefined))];
}

const fromSimpleWiktionary = (definition: Definition) => definition.simple === true && !definition.written;

/** The word whose simple definitions the entry shows, for the link to its page: the word or its dictionary form; null when it shows none. */
export function simpleWordOf(entry: DictionaryEntry): string | null {
  if (entry.definitions.some(fromSimpleWiktionary)) return entry.word;
  const ofForm = entry.lemmaDefinitions?.find(fromSimpleWiktionary);
  return ofForm ? (ofForm.of ?? entry.lemma ?? entry.word) : null;
}

/** The entry as the full dictionary gives it, for a place with room for a few words only. */
export function withoutSimpleEnglish(entry: DictionaryEntry): DictionaryEntry {
  const full = (definitions: Definition[]) => definitions.filter((definition) => !definition.simple);
  return { ...entry, definitions: full(entry.definitions), ...(entry.lemmaDefinitions && { lemmaDefinitions: full(entry.lemmaDefinitions) }) };
}

/** Before a definition written for HiLight (tools/simple-english-written.txt). */
const WRITTEN_MARK = '+';

function simpleDefinition(partOfSpeech: string, line: string): Definition {
  return line.startsWith(WRITTEN_MARK) ? { partOfSpeech, text: line.slice(WRITTEN_MARK.length), simple: true, written: true } : { partOfSpeech, text: line, simple: true };
}

/** The word's simple definitions: those written for HiLight, then those of its page in their order. */
function simpleDefinitions(word: string): Definition[] {
  const part = listed && partHolding(listed, word);
  const text = part ? `\n${texts.get(part.file) ?? ''}` : '';
  const found: Definition[] = [];
  for (let at = text.indexOf(`\n${word}\t`); at >= 0; at = text.indexOf(`\n${word}\t`, at + 1)) {
    const end = text.indexOf('\n', at + 1);
    const [, partOfSpeech = '', ...definitions] = text.slice(at + 1, end < 0 ? undefined : end).split('\t');
    found.push(...definitions.map((definition) => simpleDefinition(partOfSpeech, definition)));
  }
  return found;
}

/**
 * The entry with the simple definitions of the word, and of its dictionary form, before the full dictionary's; the
 * entry itself when there are none, or when the word is a grammar word with HiLight's own definitions
 * (grammar-senses.ts). Never stored: the cache keeps the dictionary's answer.
 */
export function withSimpleEnglish(language: string, word: string, entry: DictionaryEntry): DictionaryEntry {
  if (!isEnglish(language) || entry.definitions.some((definition) => definition.ownSense || definition.simple)) return entry;
  const own = simpleDefinitions(entry.word);
  // A name is not the ordinary word its letters spell: John is not john "a toilet" (26 Dec 2026). A single letter is no name.
  const isName = word.length > 1 && entry.word !== word && entry.word.toLowerCase() === word;
  const definitions = simpleFirst(entry.definitions, own.length > 0 || isName ? own : simpleDefinitions(word));
  const lemmaDefinitions = entry.lemmaDefinitions && lemmasSimpleFirst(entry.lemmaDefinitions, entry.lemma);
  return { ...entry, definitions, ...(lemmaDefinitions && { lemmaDefinitions }) };
}

/** A word may be a form of two others ("found": find, and found "to start"): each one's simple definitions go before its own. */
function lemmasSimpleFirst(definitions: readonly Definition[], lemma: string | undefined): Definition[] {
  const forms = [...new Set(definitions.map((definition) => definition.of))];
  return forms.flatMap((of) => {
    const itsOwn = definitions.filter((definition) => definition.of === of);
    return simpleFirst(itsOwn, simpleDefinitions(of ?? lemma ?? '').map((definition) => (of === undefined ? definition : { ...definition, of })));
  });
}

/** Simple English Wiktionary calls "online" and "worldwide" prepositions, as some grammars do; English Wiktionary does not. */
const ALSO_CALLED: Readonly<Record<string, readonly string[]>> = { Preposition: ['Adjective', 'Adverb'] };

/**
 * The simple definitions before the dictionary's first meaning, so that a line naming the word a form of another stays
 * where it was. Only those of the kinds of word the entry has, since the entry of a form ("charged") keeps only its
 * verb's meanings.
 */
function simpleFirst(definitions: readonly Definition[], simple: readonly Definition[]): Definition[] {
  const meanings = definitions.filter((definition) => !definition.formOf);
  const kinds = new Set(meanings.map((definition) => definition.partOfSpeech.toLowerCase()));
  const fitting = simple.flatMap((definition) => {
    const kind = [definition.partOfSpeech, ...(ALSO_CALLED[definition.partOfSpeech] ?? [])].find((name) => kinds.has(name.toLowerCase()));
    return kind ? [{ ...definition, partOfSpeech: kind }] : [];
  });
  const first = definitions.findIndex((definition) => !definition.formOf);
  return first < 0 ? [...definitions] : [...definitions.slice(0, first), ...fitting, ...definitions.slice(first)];
}

/** Forget what was read, for tests. */
export function forgetSimpleEnglish(): void {
  listed = null;
  listing = null;
  for (const kept of [texts, reading, failedAt]) kept.clear();
}
