/** Whole-book reads for the vocabulary panel: every word, and example sentences. */
import { normalizeWord, splitSentences, wordsOf } from '../text/tokenizer';
import type { Book } from '../types';

// A one-word "sentence" such as "Once." is a fragment, not an example.
const MIN_EXAMPLE_WORDS = 2;

/** Every distinct normalised word of the book. Sections that fail to load are skipped. */
export async function scanBookWords(
  book: Book,
  language: string,
  onProgress?: (fraction: number) => void,
): Promise<Set<string>> {
  const words = new Set<string>();
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      for (const word of wordsOf(block, language)) words.add(word);
    }
    onProgress?.((i + 1) / book.sectionCount);
  }
  return words;
}

/** Up to `max` distinct sentences of the book that contain the word. */
export async function findExamples(
  book: Book,
  language: string,
  word: string,
  max: number,
  signal?: AbortSignal,
): Promise<string[]> {
  const target = normalizeWord(word, language);
  const examples: string[] = [];
  for (let i = 0; i < book.sectionCount && examples.length < max; i++) {
    if (signal?.aborted) break;
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      if (!wordsOf(block, language).includes(target)) continue;
      for (const sentence of splitSentences(block, language)) {
        const words = wordsOf(sentence, language);
        if (words.length >= MIN_EXAMPLE_WORDS && words.includes(target) && !examples.includes(sentence)) {
          examples.push(sentence);
          if (examples.length >= max) return examples;
        }
      }
    }
  }
  return examples;
}
