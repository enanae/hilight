/** Whole-book reads for the vocabulary panel: every word with its count, and example sentences. */
import { tokenizeBlock } from '../text/book-text';
import { isVocabulary, normalizeWord, sentenceBounds, splitSentences, wordKey, wordsOf } from '../text/tokenizer';
import type { Book } from '../types';
import { isGoodExample, tidyExample } from '../text/examples';

// A one-word "sentence" such as "Once." is a fragment, not an example.
const MIN_EXAMPLE_WORDS = 2;

/**
 * Every distinct word of the book, by its key (dictionary form when the
 * language has an analyser, else normalised printed form), and how often it
 * occurs. Names and grammar words (see isVocabulary) are left out. Sections that fail to load are skipped.
 */
export async function scanBookWords(
  book: Book,
  language: string,
  onProgress?: (fraction: number) => void,
): Promise<Map<string, number>> {
  const words = new Map<string, number>();
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      for (const token of tokenizeBlock(block, language)) {
        if (!isVocabulary(token)) continue;
        const word = wordKey(token, language);
        words.set(word, (words.get(word) ?? 0) + 1);
      }
    }
    onProgress?.((i + 1) / book.sectionCount);
  }
  return words;
}

/** A sentence of the book and the words in it, by key (as scanBookWords counts them). */
export interface IndexedSentence {
  text: string;
  keys: readonly string[];
}

/**
 * What the Vocabulary tab needs from one read of the book (stories VT3, VT5): every word with its count, as
 * scanBookWords gives them; the counts of each section, so that words can be counted from the reader's place on;
 * and the sentences with their words, so that a search can find the words of the sentences that hold the text typed.
 */
export interface BookIndex {
  words: Map<string, number>;
  sections: Map<string, number>[];
  sentences: IndexedSentence[];
}

/** Read the whole book once into a BookIndex. Sections that fail to load are skipped (left empty). */
export async function scanBookIndex(book: Book, language: string, onProgress?: (fraction: number) => void): Promise<BookIndex> {
  const words = new Map<string, number>();
  const sections: Map<string, number>[] = [];
  const sentences: IndexedSentence[] = [];
  for (let i = 0; i < book.sectionCount; i++) {
    const counts = new Map<string, number>();
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) indexBlock(block, language, counts, sentences);
    for (const [word, n] of counts) words.set(word, (words.get(word) ?? 0) + n);
    sections.push(counts);
    onProgress?.((i + 1) / book.sectionCount);
  }
  return { words, sections, sentences };
}

/** Count a block's words into `counts`, and add its sentences with their words to `sentences`. */
function indexBlock(block: string, language: string, counts: Map<string, number>, sentences: IndexedSentence[]): void {
  const bounds = sentenceBounds(block, language);
  const keysOf = bounds.map(() => [] as string[]);
  let at = 0;
  let sentence = 0;
  for (const token of tokenizeBlock(block, language)) {
    const start = at;
    at += token.text.length;
    if (!isVocabulary(token)) continue;
    const word = wordKey(token, language);
    counts.set(word, (counts.get(word) ?? 0) + 1);
    while (sentence < bounds.length - 1 && start >= bounds[sentence]!.end) sentence++;
    if (bounds.length > 0) keysOf[sentence]!.push(word);
  }
  bounds.forEach(({ start, end }, i) => {
    const text = block.slice(start, end).trim();
    if (text && keysOf[i]!.length > 0) sentences.push({ text, keys: [...new Set(keysOf[i])] });
  });
}

/** How often each word comes up from a section on to the end of the book (story VT3, Most frequent). */
export function countsFrom(index: Pick<BookIndex, 'sections'>, sectionIndex: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (const section of index.sections.slice(Math.max(0, sectionIndex))) for (const [word, n] of section) counts.set(word, (counts.get(word) ?? 0) + n);
  return counts;
}

/**
 * The words met in the book's sentences that hold the text (story VT5), by key. Found without case and without the
 * accents on Latin letters; a language written without spaces is matched inside words too, as every language is.
 */
export function wordsInSentencesWith(index: Pick<BookIndex, 'sentences'>, query: string): Set<string> {
  const found = new Set<string>();
  const wanted = foldText(query.trim());
  if (!wanted) return found;
  for (const sentence of index.sentences) if (foldText(sentence.text).includes(wanted)) for (const key of sentence.keys) found.add(key);
  return found;
}

/**
 * Latin letters that have no accent to take off, being letters of their own in Unicode, written as a reader without
 * them on the keyboard types them: Polish ł, Danish and Norwegian ø and æ, German ß.
 */
const PLAIN_LETTERS: Record<string, string> = { ł: 'l', Ł: 'L', ø: 'o', Ø: 'O', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ß: 'ss', ẞ: 'SS', đ: 'd', Đ: 'D' };
const WITH_PLAIN_LETTER = new RegExp(`[${Object.keys(PLAIN_LETTERS).join('')}]`, 'gu');

/** Text without the accents on its Latin letters (é → e, ç → c, å → a, ł → l, ø → o, ß → ss); other scripts are left whole. */
export function withoutAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .replace(WITH_PLAIN_LETTER, (letter) => PLAIN_LETTERS[letter] ?? letter);
}

/** Lower case, without the accents on Latin letters (é → e, ł → l); other scripts are left whole. */
export function foldText(text: string): string {
  return withoutAccents(text).toLocaleLowerCase();
}

/** Up to `max` distinct sentences of the book that contain the word (a word key, as scanBookWords returns). */
export function findExamples(book: Book, language: string, word: string, max: number, signal?: AbortSignal): Promise<string[]> {
  const target = normalizeWord(word, language);
  return findExamplesWhere(book, language, (key) => key === target, max, signal);
}

/** Up to `max` distinct sentences of the book with a word whose key matches. */
export async function findExamplesWhere(
  book: Book,
  language: string,
  matches: (key: string) => boolean,
  max: number,
  signal?: AbortSignal,
): Promise<string[]> {
  const examples: string[] = [];
  for (let i = 0; i < book.sectionCount && examples.length < max; i++) {
    if (signal?.aborted) break;
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      if (!wordsOf(block, language).some(matches)) continue;
      for (const sentence of splitSentences(block, language)) {
        const words = wordsOf(sentence, language);
        if (words.length >= MIN_EXAMPLE_WORDS && words.some(matches) && !examples.includes(sentence)) {
          examples.push(sentence);
          if (examples.length >= max) return examples;
        }
      }
    }
  }
  return examples;
}

/**
 * The first example sentence (see findExamples) of each word in the book, by
 * word key, read in one pass. Stops early, with what it found so far, when aborted.
 */
export async function firstExamples(book: Book, language: string, signal?: AbortSignal): Promise<Map<string, string>> {
  const examples = new Map<string, string>();
  for (let i = 0; i < book.sectionCount; i++) {
    if (signal?.aborted) break;
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      for (const sentence of splitSentences(block, language)) {
        // Only whole sentences of running text: no contents line, heading or piece cut short (fix story S7).
        if (!isGoodExample(sentence, language)) continue;
        const example = tidyExample(sentence);
        for (const word of wordsOf(sentence, language)) if (!examples.has(word)) examples.set(word, example);
      }
    }
  }
  return examples;
}
