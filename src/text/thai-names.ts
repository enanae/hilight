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
import { SYLLABLE_PARTS } from './thai-syllable-parts';

/** How many pieces on each side of an unlisted one are cut again with it. */
const AROUND = 2;
/** The most syllable parts of one word or name. It keeps the work small in a long text with no listed words. */
const MOST_PARTS = 16;
/** The most pieces a listed word across the edge of a stretch has on either side of it. */
const MOST_ACROSS = 3;
/** What a name scores for being one, and for each of its syllable parts, beside the listed words' scores (scoreOf). */
const NAME = -1;
const NAME_PART = -3.5;

/** The pieces of a run of Thai, with the text around each piece the list does not have cut again by the list. */
export function withNamesCutAgain(given: readonly string[], words: WordCounts): readonly string[] {
  const pieces = withSmallWordsApart(given, words);
  const out: string[] = [];
  let done = 0;
  for (const [from, to] of stretchesToCut(pieces, words)) {
    out.push(...pieces.slice(done, from), ...cutByList(pieces.slice(from, to).join(''), words));
    done = to;
  }
  return done === 0 ? pieces : [...out, ...pieces.slice(done)];
}

/** One consonant by itself, which is in the list for its count and is no word: อ of อวานี่ (Avani). ณ "at" is one. */
const LONE_LETTER = /^(?!ณ)[\u0E01-\u0E2E]$/u;

/** "Not", which the browser's splitter leaves joined to the word after it: ไม่ใช่, ไม่มี, ไม่รู้. */
const NOT = 'ไม่';
/** Small words that end what is said, which it may leave joined to the word before them: อายน่ะ "shy, you know". */
const LAST_WORDS = ['น่ะ', 'นะ', 'สิ', 'ล่ะ', 'ค่ะ', 'คะ', 'ครับ'];

/**
 * The pieces with "not" and the small last words apart from a listed word: such a piece is no name, and read as one it
 * took the word beside it (ไม่รู้|สิ became ไม่ and the "name" รู้สิ, ไม่ใช่|แค่ "not only" ไม่ and ใช่แค่; 25 Dec 2026).
 */
function withSmallWordsApart(pieces: readonly string[], words: WordCounts): readonly string[] {
  const apart = (piece: string): string[] => {
    if (words.counts.has(piece)) return [piece];
    const last = LAST_WORDS.find((word) => piece.endsWith(word) && words.counts.has(piece.slice(0, -word.length)));
    if (last) return [piece.slice(0, -last.length), last];
    return piece.startsWith(NOT) && words.counts.has(piece.slice(NOT.length)) ? [NOT, piece.slice(NOT.length)] : [piece];
  };
  const cut = pieces.flatMap(apart);
  return cut.length === pieces.length ? pieces : cut;
}

/** The stretches around unlisted pieces, as [start, end): two that would touch are one stretch. */
function stretchesToCut(pieces: readonly string[], words: WordCounts): [number, number][] {
  const stretches: [number, number][] = [];
  pieces.forEach((piece, at) => {
    if (words.counts.has(piece) && !LONE_LETTER.test(piece)) return;
    const from = outsideWords(Math.max(0, at - AROUND), -1, pieces, words);
    const to = outsideWords(Math.min(pieces.length, at + 1 + AROUND), 1, pieces, words);
    const last = stretches.at(-1);
    if (last && from <= last[1]) last[1] = to;
    else stretches.push([from, to]);
  });
  return stretches;
}

/**
 * The edge of a stretch, moved outwards while a listed word stands across it: ดู|เหมือน "seems" beside a name lost its
 * first piece, and the rest of it was cut into เห|มือ "hand" (25 Dec 2026).
 */
function outsideWords(edge: number, step: 1 | -1, pieces: readonly string[], words: WordCounts): number {
  for (let at = edge; ; ) {
    const across = farthestAcross(at, step, pieces, words);
    if (across === at) return at;
    at = across;
  }
}

/** Where the longest listed word across the edge starts (step -1) or ends (step 1); the edge itself where there is none. */
function farthestAcross(edge: number, step: 1 | -1, pieces: readonly string[], words: WordCounts): number {
  for (let out = MOST_ACROSS; out > 0; out--) {
    const far = edge + step * out;
    if (far < 0 || far > pieces.length) continue;
    for (let inside = 1; inside <= MOST_ACROSS; inside++) {
      const near = edge - step * inside;
      if (near < 0 || near > pieces.length) break;
      if (words.counts.has(pieces.slice(Math.min(far, near), Math.max(far, near)).join(''))) return far;
    }
  }
  return edge;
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
