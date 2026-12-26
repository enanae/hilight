/**
 * Counting words and the nouns counted with them (interview round on the Languages page, 18 Dec 2026): Chinese measure
 * words (本 for books, 条 for fish, roads and rivers), Thai classifiers (เล่ม, ตัว, คน) and Vietnamese classifiers
 * (cuốn, con, cái). Each noun takes its own, and the dictionary names a noun's counting word under the noun; the Forms
 * tab of a counting word's page lists the other way round, the nouns that take it.
 *
 * The lists (public/counting/<lang>.txt.gz, built by tools/build-counting-words.py from Wiktionary, the most used
 * nouns first) are fetched the first time such a page opens, and kept for the session (and by the browser's cache).
 * A line: the counting word's spellings ("條|条"), then each noun ("書|书") and its short definition, tab separated.
 */
import { siteLists, type FetchFile } from '../downloads/site-lists';
import { readingDescriptionOf } from '../languages/reading/all';
import { hasTwoSetsOfCharacters } from '../languages/writing';
import { chineseScript } from '../text/chinese-script';
import { normalizeWord } from '../text/tokenizer';
import { primaryLanguage } from '../text/word-key';

/** A noun counted with a counting word, with its short English definition. */
export interface CountedNoun {
  /** As the reader's books write it: Traditional or Simplified for Chinese, by the reader's setting. */
  word: string;
  gloss: string;
}

/** Whether the language has counting words to list. */
export function hasCountingWords(language: string): boolean {
  return readingDescriptionOf(language)?.wordPage?.measureWords === 'yes';
}

/** The nouns of each counting word, by the key of each of its spellings; in the file's order, most used first. */
export type CountingWords = ReadonlyMap<string, readonly { spellings: readonly string[]; gloss: string }[]>;

export function parseCountingWords(text: string, language: string): CountingWords {
  const found = new Map<string, { spellings: string[]; gloss: string }[]>();
  for (const line of text.split('\n')) {
    const [counter, ...rest] = line.split('\t');
    if (!counter || rest.length < 2) continue;
    const nouns: { spellings: string[]; gloss: string }[] = [];
    for (let i = 0; i + 1 < rest.length; i += 2) nouns.push({ spellings: rest[i]!.split('|'), gloss: rest[i + 1]! });
    for (const spelling of counter.split('|')) found.set(normalizeWord(spelling, language), nouns);
  }
  return found;
}

/** The noun as the reader's books write it: a Chinese noun's first spelling is Traditional, its last Simplified. */
function shownSpelling(spellings: readonly string[], language: string): string {
  if (!hasTwoSetsOfCharacters(language) || spellings.length === 1) return spellings[0]!;
  return chineseScript() === 'traditional' ? spellings[0]! : spellings[spellings.length - 1]!;
}

/** The nouns counted with `word`, most used first, or an empty list where it is no counting word. */
export function countedNouns(lists: CountingWords, word: string, language: string): CountedNoun[] {
  const nouns = lists.get(normalizeWord(word, language)) ?? [];
  return nouns.map((noun) => ({ word: shownSpelling(noun.spellings, language), gloss: noun.gloss }));
}

const lists = siteLists((language) => `counting/${language}.txt.gz`, parseCountingWords);

/** The language's lists, fetched once; null where it has none or the file cannot be fetched (tried again next time). */
export function loadCountingWords(language: string, fetchFile?: FetchFile): Promise<CountingWords | null> {
  return hasCountingWords(language) ? lists.load(primaryLanguage(language), fetchFile) : Promise.resolve(null);
}
