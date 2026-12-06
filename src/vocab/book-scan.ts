/** Whole-book reads for the vocabulary panel: every word with its count, and example sentences. */
import { tokenizeBlock } from '../text/book-text';
import { isVocabulary, normalizeWord, splitSentences, wordKey, wordsOf } from '../text/tokenizer';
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
