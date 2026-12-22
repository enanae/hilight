import type { Book } from '../types';
import { inOlderSpelling } from './older-spellings';
import { hasOlderSpellings, setOlderSpelling } from './registry';
import { primaryLanguage } from '../text/word-key';

/** Words read to tell a book's spelling: enough for the hallmarks to show, few enough to read at once. */
const SAMPLE_WORDS = 20_000;
const LETTERS = /\p{L}+/gu;

/** A book's first words, in lower case, up to SAMPLE_WORDS. */
export async function sampleWords(book: Book, limit = SAMPLE_WORDS): Promise<string[]> {
  const words: string[] = [];
  for (let i = 0; i < book.sectionCount && words.length < limit; i++) {
    const blocks = await book.textBlocks(i).catch(() => [] as string[]);
    for (const block of blocks) {
      for (const word of block.toLowerCase().match(LETTERS) ?? []) {
        words.push(word);
        if (words.length >= limit) return words;
      }
    }
  }
  return words;
}

/** Counts books shown, so that a slow reading of an earlier book does not overrule the book shown now. */
let latest = 0;

/**
 * Tell the form tables whether the book about to be shown is in an older spelling (Hamsun's "gik", "efter"), so
 * that its words are read in the reforms' changes only when it is: in a modern book those changes misread names and
 * English words ("Rakel" as rakkel, "the" as te).
 */
export async function noteBookSpelling(book: Book, language: string): Promise<void> {
  const turn = ++latest;
  if (!hasOlderSpellings(language)) return;
  const older = inOlderSpelling(await sampleWords(book), primaryLanguage(language));
  // A book opened since has its own say.
  if (turn === latest) setOlderSpelling(language, older);
}
