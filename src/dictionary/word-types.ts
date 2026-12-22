/**
 * Which word types a spelling is used as in real text, the most used first (Spanish "bajo": preposition, adjective,
 * noun). Counted in Universal Dependencies treebanks (tools/build-word-types.ts) and kept per language in
 * src/dictionary/word-types/<lang>.txt, one spelling a line: "bajo preposition adjective noun". A use as a form of
 * another word names it: "vino noun verb@venir". Spellings used as one type only are not in the file.
 *
 * The word page's Define tab lists a word's definitions with its most used type first, and a word's short definition
 * (the line under it, its row in Vocabulary) comes from that type until the reader picks one (Ane, 10 Dec, from the
 * reader test of the Define tab: "bajo" opened on "low", though text uses it as "under" six times as often).
 */
import { tableKey } from '../forms/table';
import { wordLists } from '../text/word-lists';
import { watchedWordLists } from '../text/watched-word-lists';

/** A spelling's word types, the most used first. */
export type WordTypes = ReadonlyMap<string, readonly string[]>;

export function parseWordTypes(text: string): WordTypes {
  const types = new Map<string, readonly string[]>();
  for (const line of text.split('\n')) {
    const [spelling, ...ranked] = line.trim().split(' ');
    if (spelling && ranked.length > 0) types.set(spelling, ranked);
  }
  return types;
}

/** Spanish and Norwegian Bokmål so far: other languages need a treebank counted. */
const files = wordLists(import.meta.glob('./word-types/*.txt', { query: '?raw', import: 'default' }), parseWordTypes);
const watched = watchedWordLists(files);

/** The language's word types as far as read, starting their load; null before, or where the language has no file. */
export const wordTypesNow = files.ask;

/** Sets a language's word types, for a tool or test that reads the file itself. */
export const setWordTypes = files.set;

/** Whether the language's word types are still on their way; a screen that asks draws again once they are not. */
export const waitsForWordTypes = watched.waiting;

/** Reads the language's word types once. */
export const loadWordTypes = files.load;

/** The language's word types in a component: null until loaded (or where the language has none). */
export function useWordTypes(language: string): WordTypes | null {
  return watched.watch(language);
}

/** Wiktionary's heading for a word type, as the files name it ("Article" is a determiner there). */
function typeName(kind: string): string {
  const name = kind.toLowerCase();
  return name === 'article' ? 'determiner' : name;
}

/**
 * How used a word type of `spelling` is: 0 for the most used, then 1, 2...; Infinity where the file does not say.
 * `owner` is the dictionary word the definitions belong to: the spelling itself, or the word it is a form of.
 */
export function typeRank(types: WordTypes | null, language: string, spelling: string, owner: string, kind: string): number {
  const ranked = types?.get(tableKey(language, spelling.toLowerCase()));
  if (!ranked) return Infinity;
  const own = tableKey(language, owner.toLowerCase()) === tableKey(language, spelling.toLowerCase());
  const wanted = own ? typeName(kind) : `${typeName(kind)}@${tableKey(language, owner.toLowerCase())}`;
  const at = ranked.indexOf(wanted);
  return at < 0 ? Infinity : at;
}
