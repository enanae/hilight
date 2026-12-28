/**
 * Listed Thai words that stand across the browser's cuts: พายเรือ|กลับ ("rowed back") came as เรือก|ลับ, and the reader
 * got "secret"; ไปหา|ดวงอาทิตย์ ("to the sun") as หาด|วง|อาทิตย์, "beach". Every piece is a listed word there, so the
 * text around names (thai-names.ts) is not cut again. Here the whole run is cut the best way by the words' counts,
 * and a cut in a new place has to be worth it.
 *
 * Measured on 27 Dec 2026 on UD Thai (2,000 sentences split by hand), with the lone letters of thai-names.ts: words
 * found exactly rise from 77.5 to 77.9 in 100 (F1), and all but 1 of the 71 sentences changed are read by eye as better.
 *
 * Pure.
 */
import { scoreOf, type WordCounts } from './best-split';
import { SYLLABLE_PARTS } from './thai-syllable-parts';

/** What a cut inside one of the browser's pieces costs. */
const NEW_CUT = -4;
/** The least a piece of the browser's scores: a name, or a listed word the corpus never counted, stays whole. */
const LEAST_FOR_PIECE = -9;
/** The most syllable parts of one word. */
const MOST_PARTS = 16;

/** Where each syllable part starts, and where the text ends. */
function partStarts(text: string): number[] {
  const starts = [0];
  for (const part of text.match(SYLLABLE_PARTS) ?? []) starts.push(starts.at(-1)! + part.length);
  return starts;
}

/** Where each of the pieces starts, by where it ends. */
function startsByEnd(pieces: readonly string[]): ReadonlyMap<number, number> {
  const starts = new Map<number, number>();
  let start = 0;
  for (const piece of pieces) {
    starts.set(start + piece.length, start);
    start += piece.length;
  }
  return starts;
}

/** The score of a stretch as one word; undefined when it is neither one of the pieces nor a counted word. */
function scoreOfWord(stretch: string, isPiece: boolean, words: WordCounts): number | undefined {
  // Single letters are in the list for their counts, not as words.
  const count = stretch.length > 1 ? words.counts.get(stretch) : undefined;
  if (isPiece) return Math.max(LEAST_FOR_PIECE, scoreOf(count, words));
  return count ? scoreOf(count, words) : undefined;
}

/** The pieces of a run of Thai, cut anew where counted words across the cuts fit better. */
export function withWordsAcrossCuts(pieces: readonly string[], words: WordCounts): readonly string[] {
  const text = pieces.join('');
  const starts = partStarts(text);
  const places = new Set(starts);
  const pieceStarts = startsByEnd(pieces);
  if ([...pieceStarts.keys()].some((end) => !places.has(end))) return pieces;
  // best[end]: the best score of the parts before `end`; from[end]: where its last word starts.
  const best = [0];
  const from = [0];
  for (let end = 1; end < starts.length; end++) {
    best[end] = -Infinity;
    const cost = pieceStarts.has(starts[end]!) ? 0 : NEW_CUT;
    for (let start = end - 1; start >= Math.max(0, end - MOST_PARTS); start--) {
      const word = scoreOfWord(text.slice(starts[start], starts[end]), pieceStarts.get(starts[end]!) === starts[start], words);
      if (word === undefined || best[start]! + word + cost <= best[end]!) continue;
      best[end] = best[start]! + word + cost;
      from[end] = start;
    }
  }
  const cut: string[] = [];
  for (let end = starts.length - 1; end > 0; end = from[end]!) cut.push(text.slice(starts[from[end]!], starts[end]));
  return cut.reverse();
}
