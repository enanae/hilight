/**
 * HiLight's own definitions whose text has been changed: what each said before, and what the same definition says now.
 * A definition the reader picks is kept as its text (app/sense-picks.ts), so without this a pick made before the change
 * finds nothing, and the word goes back to its first definition: Chinese 在, picked as "be in, be at" in 2.4.0, became
 * "in, at, on" again when that text was changed to "to be in, to be at" (red-team, 26 Dec 2026).
 *
 * One file per language (reworded/<lang>.txt), a line for each changed text: the word, the text before, the text now.
 * Each line is read by hand, and holds for that word alone; no rule guesses that two texts mean the same. A text that is
 * gone, or that no longer means the same, has its line without a text now, and the reader's pick stays as it is.
 *
 * An entry the device kept from an earlier look-up has the texts of then, so they are changed as it is read
 * (definition-memory.ts), or once the list is there (definition-layers.ts): otherwise the pick, kept as the new text, would not be found in it.
 *
 * tools/reworded-definitions.mjs finds the changes, and tests/reworded-definitions.test.ts fails while one has no line.
 */
import { spellingKeyOf } from '../text/word-key';
import { wordLists } from '../text/word-lists';
import type { Definition, DictionaryEntry } from '../types';

/** Each word's changed texts, by the spelling its picks are kept under: the text before, to the text now. */
export type RewordedDefinitions = ReadonlyMap<string, ReadonlyMap<string, string>>;

export function parseReworded(text: string, language: string): RewordedDefinitions {
  const found = new Map<string, Map<string, string>>();
  for (const line of text.split('\n')) {
    const [word, before, now] = line.split('\t');
    if (!word || !before || !now) continue;
    const spelling = spellingKeyOf(word, language);
    const texts = found.get(spelling) ?? new Map<string, string>();
    found.set(spelling, texts.set(before, now));
  }
  return found;
}

const files = wordLists(import.meta.glob('./reworded/*.txt', { query: '?raw', import: 'default' }), parseReworded);

/** Reads the language's changed texts once; null for a language without any, or when they cannot be read. */
export const loadReworded = files.load;

/** Whether the language's changed texts are read, or it has none. */
export const rewordedSettled = files.settled;

/** How long a kept definition waits for the list, which is on the device as a rule: on a slow connection it is shown with the text of then. */
const LONGEST_WAIT_MS = 150;

const waits = new Map<string, Promise<unknown>>();

/** Resolves when the language's list is read, or has been waited for long enough. A language's list is waited for once. */
export function rewordedOrLate(language: string): Promise<unknown> {
  const known = waits.get(language);
  if (known) return known;
  const wait = files.settled(language) ? Promise.resolve() : Promise.race([files.load(language), new Promise((resolve) => setTimeout(resolve, LONGEST_WAIT_MS))]);
  waits.set(language, wait);
  return wait;
}

/** The definitions with today's texts, each once: two that said the same in other words are one now. */
function inTodaysWords(definitions: readonly Definition[], changed: ReadonlyMap<string, string>): Definition[] {
  const texts = definitions.map(({ text }) => changed.get(text) ?? text);
  const reworded = new Set(changed.values());
  return definitions.map((definition, at) => ({ ...definition, text: texts[at]! })).filter(({ text }, at) => !reworded.has(text) || texts.indexOf(text) === at);
}

/** The entry with today's texts of HiLight's own definitions; as it is where none has changed, or the list is not read yet. */
export function withRewordedTexts(language: string, entry: DictionaryEntry): DictionaryEntry {
  const changedOf = (word: string | undefined) => (word === undefined ? undefined : files.now(language)?.get(spellingKeyOf(word, language)));
  const own = changedOf(entry.word);
  const lemmas = changedOf(entry.lemma);
  if (!own && !lemmas) return entry;
  return {
    ...entry,
    ...(own && { definitions: inTodaysWords(entry.definitions, own) }),
    ...(lemmas && entry.lemmaDefinitions && { lemmaDefinitions: inTodaysWords(entry.lemmaDefinitions, lemmas) }),
  };
}
