/**
 * The word a spelling usually is, where the table of forms lists it both as a dictionary form of its own and as a form
 * of another word (Spanish "van": the noun van, and a form of ir). Counted in real text (tools/build-usual-forms.ts)
 * and kept per language in src/forms/usual/<lang>.txt, one "spelling word" pair a line. The table puts that word
 * first among the spelling's dictionary forms (withUsualFirst), so the spelling's level follows it, like that of any
 * other form, and the word panel offers its meanings first. The reader's own correction under Fix still wins.
 */
import { wordLists } from '../text/word-lists';
import { withParticiplesUnderVerbs } from './participle-rows';
import type { FormTable } from './table';
import { NO_PAIRS, withWordPairs, type WordPairs } from './word-pairs';

/** The pairs of a file: spelling to the word it usually is. */
export function parseUsualForms(text: string): ReadonlyMap<string, string> {
  const pairs = new Map<string, string>();
  for (const line of text.split('\n')) {
    const [spelling, word] = line.trim().split(' ');
    if (spelling && word) pairs.set(spelling, word);
  }
  return pairs;
}

const files = wordLists(import.meta.glob('./usual/*.txt', { query: '?raw', import: 'default' }), parseUsualForms);

/** The language's usual words, or none. Never rejects. */
export const loadUsualForms = async (language: string): Promise<ReadonlyMap<string, string>> => (await files.load(language)) ?? new Map();

/**
 * The table with each spelling's usual word moved to the front of its dictionary forms, where the table lists it. A
 * spelling whose usual word is itself comes first even where the table lists it only as other words' forms: Spanish
 * "eso", which the table has only in the rows of esto, ése and aquél (Wiktionary prints the whole set of "this",
 * "that" and "that over there" with each of them), is the word "that" of its own. A spelling the table lacks follows
 * its usual word too: the Dutch table has no word that is written with a capital, so not Nederlandse "Dutch" either.
 */
export function withUsualFirst(table: FormTable, usual: ReadonlyMap<string, string>): FormTable {
  if (usual.size === 0) return table;
  return {
    size: table.size,
    withoutUsual: table,
    usualWord: (key) => usual.get(key),
    family: (lemma) => table.family(lemma),
    formsOf: (lemma) => table.formsOf(lemma),
    candidates(key) {
      const found = table.candidates(key);
      const word = usual.get(key);
      if (word === undefined) return found;
      if (!found) return [word];
      if (found[0] === word) return found;
      if (!found.includes(word) && word !== key) return found;
      return [word, ...found.filter((form) => form !== word)];
    },
  };
}

/** A language's table as the reader has it: each spelling's usual word first, participles under their verbs, and for levels alone "niña" under niño (word-pairs.ts). */
export function tableInUse(table: FormTable, language: string, usual: ReadonlyMap<string, string>, pairs: WordPairs = NO_PAIRS): FormTable {
  const inUse = withParticiplesUnderVerbs(withUsualFirst(table, usual), language, usual);
  const forLevels = withWordPairs(inUse, pairs);
  return forLevels === inUse ? inUse : { ...inUse, forLevels };
}
