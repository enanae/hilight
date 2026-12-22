/**
 * Where a book's words stand inside saved phrases, over the whole book (the top strip, Ane 14 Dec: marking a common
 * phrase grows its level's part as marking a common word does). Found by the page's own matcher (chunks.ts) in each
 * block of the book's one read (book-read.ts), so a phrase counts where the page draws it. Done a block at
 * a time with pauses, after the book is read and again when saved phrases or dictionary forms change: never per mark.
 */
import type { BookRead } from '../vocab/book-read';
import { findChunks, mayStart, type ChunkPatterns } from './chunks';

/** For each word, how many of its occurrences stand inside each saved phrase found, by the phrase's id. */
export type PhrasesInside = Map<string, Map<string, number>>;

/** The phrases found in the book; `pause` gives the browser a turn now and then (slicePauses). */
export async function phrasesInside(read: BookRead, patterns: ChunkPatterns, pause: () => Promise<void> | void = () => {}): Promise<PhrasesInside> {
  const inside: PhrasesInside = new Map();
  const chosen = await read.wordsWhere((word) => mayStart(patterns, word), pause);
  for (const section of read.sections) {
    for (const { block } of section.blocksHolding(chosen)) {
      const { words, counted, stops } = section.blockWords(block);
      for (const match of findChunks(words, patterns, undefined, undefined, stops)) {
        for (let i = match.start; i <= match.end; i++) {
          if (!counted[i]) continue;
          const word = words[i]!;
          let byPhrase = inside.get(word);
          if (!byPhrase) inside.set(word, (byPhrase = new Map()));
          byPhrase.set(match.pattern.id, (byPhrase.get(match.pattern.id) ?? 0) + 1);
        }
      }
      await pause();
    }
  }
  return inside;
}
