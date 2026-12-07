/**
 * The first page of a book's story (story PG7), for the book's end: its opening sentences, about FIRST_PAGE_WORDS
 * words, cut at the end of a sentence, as pieces of text with the word each vocabulary word stands for (the word its
 * level is kept under). Names, grammar words, spaces and punctuation are plain text.
 */
import { tokenizeBlock } from '../text/book-text';
import { isVocabulary, wordKey } from '../text/tokenizer';
import type { Book } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import type { StoryEdge } from './book-reading';

/** About this many words: one short paragraph, enough to see a change, short enough for two narrow columns on a phone. */
export const FIRST_PAGE_WORDS = 30;
/** Never more than this many words, even without a sentence end. */
const MAX_WORDS = 45;
/** A block with fewer words, or with no sentence end in it, is a heading, not the story's first paragraph. */
const HEADING_WORDS = 6;
const SENTENCE_END = /[.!?。！？]/u;

export interface PagePiece {
  text: string;
  /** The word whose level this piece wears; absent for plain text. */
  word?: string;
}

/** Where the story starts: the section and its share of the section's text; the file's start when not known. */
function startOf(edge: StoryEdge | null): { sectionIndex: number; share: number } {
  return !edge || edge === 'file' ? { sectionIndex: 0, share: 0 } : { sectionIndex: edge.sectionIndex, share: edge.share };
}

/** The first page of the story as pieces; empty when the book has no text there. */
export async function firstPageOf(book: Book, language: string, edge: StoryEdge | null): Promise<PagePiece[]> {
  const start = startOf(edge);
  const pieces: PagePiece[] = [];
  let words = 0;
  for (let section = start.sectionIndex; section < book.sectionCount && words < FIRST_PAGE_WORDS; section++) {
    const blocks = await book.textBlocks(section).catch(() => []);
    const total = blocks.reduce((sum, block) => sum + block.length, 0);
    let before = 0;
    const from = section === start.sectionIndex ? start.share * total : 0;
    for (const block of blocks) {
      const end = before + block.length;
      before = end;
      // The block holding the story's start, and those after it.
      if (end <= from) continue;
      const tokens = tokenizeBlock(block.trim(), language);
      if (tokens.filter((t) => t.isWord).length < HEADING_WORDS || !SENTENCE_END.test(block)) continue;
      if (pieces.length > 0) pieces.push({ text: ' ' });
      for (const token of tokens) {
        if (isVocabulary(token)) {
          pieces.push({ text: token.text, word: vocabulary.levelWord(language, wordKey(token, language)) });
          words++;
        } else pieces.push({ text: token.text });
        const sentenceEnd = !token.isWord && SENTENCE_END.test(token.text);
        if ((words >= FIRST_PAGE_WORDS && sentenceEnd) || words >= MAX_WORDS) return words >= MAX_WORDS && !sentenceEnd ? [...pieces, { text: '…' }] : pieces;
      }
      if (words >= FIRST_PAGE_WORDS) break;
    }
  }
  return pieces;
}
