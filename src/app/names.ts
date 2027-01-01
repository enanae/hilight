/** Name suggestions for a Chinese book (see text/names.ts): the whole book is read in the background, then the reader confirms each name. */
import { NameCounter, type NameCandidate } from '../text/names';
import { tokenizeBlock } from '../text/book-text';
import { hasAnalyser, normalizeWord } from '../text/tokenizer';
import type { Book } from '../types';
import { analyserState } from './analysers';
import { correctionsOf } from './corrections';
import { descriptionOf } from '../languages/all';

/** Whether names are suggested for a language at all. */
export function suggestsNames(language: string): boolean {
  return descriptionOf(language)?.words?.suggestNames === 'yes';
}

/** Names are suggested only while the Chinese analyser is in use: the browser's splitter cuts names differently. */
export function canSuggestNames(language: string): boolean {
  return suggestsNames(language) && analyserState(language).kind === 'on' && hasAnalyser(language);
}

/**
 * Likely names in the book, most frequent first, leaving out text already
 * stored as a join. Reads one section at a time and lets the browser paint
 * in between; sections that fail to load are skipped. Rejects with the
 * signal's reason when aborted.
 */
export async function suggestNames(
  book: Book,
  language: string,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<NameCandidate[]> {
  const counter = new NameCounter();
  for (let i = 0; i < book.sectionCount; i++) {
    signal?.throwIfAborted();
    const blocks = await book.textBlocks(i).catch(() => []);
    // After the corrections, so names already joined are one word and do not come up again.
    for (const block of blocks) counter.add(tokenizeBlock(block, language));
    onProgress?.((i + 1) / book.sectionCount);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  signal?.throwIfAborted();
  const joined = new Set(correctionsOf(language).joins);
  return counter.names().filter((name) => !joined.has(normalizeWord(name.text, language)));
}
