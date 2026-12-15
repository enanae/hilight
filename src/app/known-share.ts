/**
 * How much of a book's text the reader knows (rule 3), the one count of it: the book's running words at Known, out of
 * all its running words but those at levels left out of practice (Other levels, levels/path.ts), each word at its level
 * now unless `levelOf` says otherwise. The bottom bar's "64% known", Vocabulary's top, the book end, Sort's round end
 * and the start page's comparisons all come here, and say it with percent.ts.
 */
import { bookCoverage, knownShare, type Coverage } from '../vocab/coverage';
import { vocabulary } from '../vocab/vocabulary';
import type { Level } from '../types';
import { offPath } from './level-order';
import { levels } from './state';

/** A book's running words by level (`words`: each word's count, book-scan.ts), with the reader's levels and Other levels now. */
export function bookCoverageNow(words: ReadonlyMap<string, number>, lang: string, levelOf: (word: string) => Level = (word) => vocabulary.level(lang, word)): Coverage {
  return bookCoverage(words, levelOf, levels.value, offPath.value);
}

/** The share of a book's text known, 0..1 (bookCoverageNow, knownShare). */
export function bookKnownShare(words: ReadonlyMap<string, number>, lang: string, levelOf?: (word: string) => Level): number {
  return knownShare(bookCoverageNow(words, lang, levelOf));
}
