/**
 * Thai text around a name the word list does not have, cut again.
 *
 * Thai writes no spaces between words, and the browser's splitter cuts an unknown name wherever its own dictionary
 * allows, taking letters from the words beside it: ดานูบอยู่ใน ("the Danube is in") came as ดานู|บอ|ยู่|ใน, and
 * ของบีบีซี ("of the BBC") as ขอ|งบีบี|ซี. The reader then got "to rave" or "to ask for" in the middle of a name.
 * Here the text around such pieces is cut by the word list instead, and what no listed word fits stays one name.
 *
 * Measured on 24 Dec 2026 on two hand-split treebanks (1,200 sentences of UD Thai TUD, 500 of UD Thai PUD): the
 * share of cuts in the right place rises from 95.9% to 97.1% and from 91.1% to 94.4%.
 */
import { scoreOf, type WordCounts } from './best-split';

/** How many pieces on each side of an unlisted one are cut again with it. */
const AROUND = 2;
/** The most syllable parts of one word or name. It keeps the work small in a long text with no listed words. */
const MOST_PARTS = 16;
/** What a name scores for being one, and for each of its syllable parts, beside the listed words' scores (scoreOf). */
const NAME = -1;
const NAME_PART = -3.5;

/** The smallest parts a cut can fall between: a consonant with the vowels and marks that belong to it. */
const SYLLABLE_PARTS = /[เแโใไ]?[\u0E01-\u0E2E](?:[\p{M}\u0E30\u0E32\u0E33\u0E45]|[\u0E01-\u0E2E]\u0E4C)*|./gsu;

/** The pieces of a run of Thai, with the text around each piece the list does not have cut again by the list. */
export function withNamesCutAgain(pieces: readonly string[], words: WordCounts): readonly string[] {
  const out: string[] = [];
  let done = 0;
  for (const [from, to] of stretchesToCut(pieces, words)) {
    out.push(...pieces.slice(done, from), ...cutByList(pieces.slice(from, to).join(''), words));
    done = to;
  }
  return done === 0 ? pieces : [...out, ...pieces.slice(done)];
}

/** The stretches around unlisted pieces, as [start, end): two that would touch are one stretch. */
function stretchesToCut(pieces: readonly string[], words: WordCounts): [number, number][] {
  const stretches: [number, number][] = [];
  pieces.forEach((piece, at) => {
    if (words.counts.has(piece)) return;
    const from = Math.max(0, at - AROUND);
    const to = Math.min(pieces.length, at + 1 + AROUND);
    const last = stretches.at(-1);
    if (last && from <= last[1]) last[1] = to;
    else stretches.push([from, to]);
  });
  return stretches;
}

/** The text cut into listed words and names, the best way by the words' counts. */
function cutByList(text: string, words: WordCounts): string[] {
  const starts = [0];
  for (const part of text.match(SYLLABLE_PARTS) ?? []) starts.push(starts.at(-1)! + part.length);
  // best[end]: the best score of the parts before `end`; from[end]: where its last word starts.
  const best = [0];
  const from = [0];
  for (let end = 1; end < starts.length; end++) {
    best[end] = -Infinity;
    for (let start = end - 1; start >= Math.max(0, end - MOST_PARTS); start--) {
      const score = best[start]! + scoreOfStretch(text.slice(starts[start], starts[end]), end - start, words);
      if (score <= best[end]!) continue;
      best[end] = score;
      from[end] = start;
    }
  }
  const cut: string[] = [];
  for (let end = starts.length - 1; end > 0; end = from[end]!) cut.push(text.slice(starts[from[end]!], starts[end]));
  return cut.reverse();
}

/** How good a stretch of `parts` syllable parts is as one word: as a listed word, or as a name. */
function scoreOfStretch(stretch: string, parts: number, words: WordCounts): number {
  const asName = NAME + NAME_PART * parts;
  // Single letters are in the list for their counts, not as words.
  const count = stretch.length > 1 ? words.counts.get(stretch) : undefined;
  return count === undefined ? asName : Math.max(asName, scoreOf(count, words));
}
