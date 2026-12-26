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
 * (definition-memory.ts): otherwise the pick, kept as the new text, would not be found in it.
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

/** The definitions with today's texts, each once: two that said the same in other words are one now. */
function inTodaysWords(definitions: readonly Definition[], changed: ReadonlyMap<string, string>): Definition[] {
  const texts = definitions.map(({ text }) => changed.get(text) ?? text);
  const reworded = new Set(changed.values());
  return definitions.map((definition, at) => ({ ...definition, text: texts[at]! })).filter(({ text }, at) => !reworded.has(text) || texts.indexOf(text) === at);
}

/** A kept entry with today's texts of HiLight's own definitions. */
export function withRewordedTexts(language: string, entry: DictionaryEntry, reworded: RewordedDefinitions): DictionaryEntry {
  const changedOf = (word: string | undefined) => (word === undefined ? undefined : reworded.get(spellingKeyOf(word, language)));
  const own = changedOf(entry.word);
  const lemmas = changedOf(entry.lemma);
  return {
    ...entry,
    ...(own && { definitions: inTodaysWords(entry.definitions, own) }),
    ...(lemmas && entry.lemmaDefinitions && { lemmaDefinitions: inTodaysWords(entry.lemmaDefinitions, lemmas) }),
  };
}
