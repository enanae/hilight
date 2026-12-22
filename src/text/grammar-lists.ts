/**
 * The language's grammar words, counted in real text (tools/build-grammar-words.ts writes src/text/grammar/<lang>.txt
 * from Universal Dependencies treebanks): prepositions, articles, words that come before an adjective or an
 * infinitive, words that are a preposition and an article joined, and the commonest words. One file per language,
 * the same lists in every language, so that a rule learned on one language holds in all (Ane, 11 Dec 2026: "things we
 * learned from the Spanish rounds should have carried over to other languages").
 *
 * A language's file is loaded when a book in it opens (loadGrammarLists, a few kilobytes); until then, and for a
 * language without one, every list is empty.
 */

import { wordLists } from './word-lists';

export type GrammarList =
  | 'prepositions'
  | 'articles'
  | 'articles-or-pronouns'
  | 'before-noun'
  | 'degree'
  | 'infinitive-before'
  | 'between'
  | 'joined'
  | 'grammar'
  | 'personal'
  | 'common'
  | 'reflexive'
  | 'negation'
  | 'bare-infinitive'
  | 'subject'
  | 'conjunctions'
  | 'noun-after'
  | 'verb-after'
  | 'pronouns'
  | 'mostly-noun'
  | 'mostly-verb'
  | 'mostly-adjective';

export interface GrammarLists {
  has(list: GrammarList, word: string): boolean;
  /** The list's words. */
  words(list: GrammarList): readonly string[];
  /** The words a joined word stands for ("del": de, el), or undefined. */
  joined(word: string): readonly string[] | undefined;
  /** The subject pronoun a reflexive of the first or second person goes with ("meg": jeg), or undefined. */
  subjectOf(word: string): string | undefined;
  /** Whether the language has any word in the list. */
  any(list: GrammarList): boolean;
}

const EMPTY: GrammarLists = { has: () => false, words: () => [], joined: () => undefined, subjectOf: () => undefined, any: () => false };

/** The lists of a file's text. */
export function parseGrammarLists(text: string): GrammarLists {
  const lists = new Map<string, ReadonlySet<string>>();
  const joined = new Map<string, readonly string[]>();
  const subjects = new Map<string, string>();
  for (const line of text.split('\n')) {
    const colon = line.indexOf(':');
    if (colon < 0 || line.startsWith('#')) continue;
    const name = line.slice(0, colon);
    const words = line.slice(colon + 1).trim().split(' ').filter(Boolean);
    if (name === 'joined') {
      for (const entry of words) {
        const [word, parts] = entry.split('=');
        if (word && parts) joined.set(word, parts.split('+'));
      }
    }
    if (name === 'reflexive') {
      for (const entry of words) {
        const [word, subject] = entry.split('=');
        if (word && subject) subjects.set(word, subject);
      }
    }
    lists.set(name, new Set(name === 'joined' || name === 'reflexive' ? words.map((entry) => entry.split('=')[0]!) : words));
  }
  return {
    has: (list, word) => lists.get(list)?.has(word) ?? false,
    words: (list) => [...(lists.get(list) ?? [])],
    joined: (word) => joined.get(word),
    subjectOf: (word) => subjects.get(word),
    any: (list) => (lists.get(list)?.size ?? 0) > 0,
  };
}

/**
 * Every list is counted from a Universal Dependencies treebank (tools/build-grammar-words.ts), the words typed by hand
 * before kept (its ADD table): Norwegian and Spanish first (11-12 Dec), the other languages with a treebank big enough
 * to count from on 14 Dec, after Ane saw the Norwegian results. Arabic and Hindi have only a small test treebank, too
 * little to count from.
 */
const files = wordLists(import.meta.glob('./grammar/*.txt', { query: '?raw', import: 'default' }), parseGrammarLists);

/**
 * The language's lists, as far as loaded: empty until loadGrammarLists has finished. Asking starts the load, for a
 * screen that needs them without a book open (Practice, Vocabulary).
 */
export const grammarLists = (language: string): GrammarLists => files.ask(language) ?? EMPTY;

/** Load the language's lists (once; a few kilobytes). Never rejects. */
export const loadGrammarLists = async (language: string): Promise<GrammarLists> => (await files.load(language)) ?? EMPTY;

/** Whether the language's lists are loaded (for splitting-key.ts): they change only with the app. */
export const grammarListsKey = (language: string): string => String(files.now(language) !== null);

/** For tests and tools: use these lists for the language. */
export const useGrammarLists = (language: string, text: string): void => files.set(language, parseGrammarLists(text));
