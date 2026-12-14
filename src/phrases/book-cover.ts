/**
 * Where a book's words stand inside saved phrases, over the whole book (the top strip, Ane 14 Dec: marking a common
 * phrase grows its level's part as marking a common word does). Found by the page's own matcher (chunks.ts) in each
 * block of the book's one read (book-scan.ts, WordStream), so a phrase counts where the page draws it. Done a block at
 * a time with pauses, after the book is read and again when saved phrases or dictionary forms change: never per mark.
 */
import type { WordStream } from '../vocab/book-scan';
import { findChunks, type ChunkPatterns } from './chunks';

/** For each word, how many of its occurrences stand inside each saved phrase found, by the phrase's id. */
export type PhrasesInside = Map<string, Map<string, number>>;

/** The phrases found in these sections' words; `pause` gives the browser a turn now and then (slicePauses). */
export async function phrasesInside(streams: readonly WordStream[], patterns: ChunkPatterns, pause: () => Promise<void> | void = () => {}): Promise<PhrasesInside> {
  const inside: PhrasesInside = new Map();
  for (const stream of streams) {
    for (let b = 0; b < stream.blocks.length; b++) {
      const from = stream.blocks[b]!;
      const to = stream.blocks[b + 1] ?? stream.words.length;
      if (to - from < 2) continue;
      const words = stream.words.slice(from, to);
      for (const match of findChunks(words, patterns, undefined, undefined, stream.stops.slice(from, to))) {
        for (let i = match.start; i <= match.end; i++) {
          if (!stream.counted[from + i]) continue;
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
