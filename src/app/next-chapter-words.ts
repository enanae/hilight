/**
 * The first words of the chapter after the one on screen, as its page will show them, so that fetch-ahead can look
 * them up while the reader is at this chapter's end (dictionary/fetch-ahead-page.ts). Until then every new chapter
 * opened cold: fetch-ahead looks up only the words on screen, and the first word tapped in a new chapter waited for
 * the dictionary from the start (Ane's iPhone, Arabic starter, 18 Dec 2026: 1.7 to 5.7 s at 0.4 s a request, as an
 * Arabic word often takes several requests, one after another, to find its dictionary form).
 */
import { tokenizeBlock } from '../text/book-text';
import { isVocabulary, wordKey } from '../text/tokenizer';
import { opensSentence } from '../dictionary/casing';
import type { WordAhead } from '../dictionary/fetch-ahead-page';
import { KNOWN, type Book, type Level } from '../types';

/** How many of the next chapter's words are taken: about its first screen's worth of words to stop at. */
export const NEXT_CHAPTER_WORDS = 10;
/** Sections without a word (a picture, a title page) passed over to find the next chapter's text. */
const MAX_SECTIONS_PASSED = 3;
/** How much of the text before a word is kept: enough for the sentence start and the word before (casing.ts, arabic-vowels.ts). */
const BEFORE_CHARS = 40;

/**
 * The first `count` words to stop at (not known: the word-by-word mode's default) in the first section after `after`
 * that has words, in reading order, each once, with how it is printed: its lookup form as the page gives its span.
 */
export async function nextChapterWords(book: Book, language: string, after: number, levelOf: (word: string) => Level, count = NEXT_CHAPTER_WORDS): Promise<WordAhead[]> {
  const end = Math.min(book.sectionCount, after + 1 + MAX_SECTIONS_PASSED);
  for (let index = after + 1; index < end; index++) {
    const blocks = await book.textBlocks(index).catch((): string[] => []);
    const words = firstWords(blocks, language, levelOf, count);
    if (words.length > 0) return words;
  }
  return [];
}

/** The first `count` words to stop at in these blocks of text, each once. */
export function firstWords(blocks: readonly string[], language: string, levelOf: (word: string) => Level, count: number): WordAhead[] {
  const found: WordAhead[] = [];
  const seen = new Set<string>();
  for (const text of blocks) {
    let position = 0;
    for (const token of tokenizeBlock(text, language)) {
      const start = position;
      position += token.text.length;
      if (!isVocabulary(token)) continue;
      const key = wordKey(token, language);
      if (levelOf(key) === KNOWN) continue;
      const word = token.lookup ?? key;
      if (seen.has(word)) continue;
      seen.add(word);
      const before = text.slice(Math.max(0, start - BEFORE_CHARS), start);
      // A word with a lookup form of its own is looked up by that form alone, as its span is (printedAt).
      found.push(token.lookup !== undefined ? { word } : { word, printed: { text: token.text, opening: opensSentence(before), before } });
      if (found.length >= count) return found;
    }
  }
  return found;
}
