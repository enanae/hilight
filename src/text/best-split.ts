/**
 * The best way to join a run of pieces into words, for languages whose pieces
 * are smaller than their words: Vietnamese writes a space between syllables,
 * not between words, and the browser cuts some Thai words in two.
 *
 * Joining the longest listed word first can spoil the rest of the sentence: in
 * Thai, แม่ (mother) + ซื้อ (buys) makes แม่ซื้อ, a rare word for a guardian
 * spirit. Instead every way to split the run is weighed at once (dynamic
 * programming, one step per piece), and the split with the best total score
 * wins. A word's score is how often it is found in a corpus of the language:
 * the natural log of its share of the corpus, plus a bonus per word, so that
 * pieces are joined only when the joined word is clearly more usual than the
 * pieces side by side. Words of the list with no count all score alike, so
 * without counts the split with the fewest words wins.
 */

/** A language's word list with how often each word was found in a corpus. */
export interface WordCounts {
  /** The listed words, and the single pieces with a count, by their key: how often each was found (0 when unknown). */
  readonly counts: Pick<ReadonlyMap<string, number>, 'get' | 'has'>;
  /** How many words the corpus has in all. */
  readonly total: number;
  /**
   * Added to the score of each word, in place of PER_WORD. Chinese takes a negative one: its pieces are single
   * characters, each found far more often than any word, so words are joined unless the characters are clearly
   * more usual apart (chinese-words.ts).
   */
  readonly perWord?: number;
  /**
   * Whether a listed word of several pieces that the corpus never counted is joined wherever its pieces stand side by
   * side, unless a split into counted words scores better. For Thai and Vietnamese, whose corpora count fewer
   * compounds than the dictionary lists: the Thai National Corpus writes ความ apart, so ความรัก (love) has no count
   * and was cut into ความ "affair" + รัก, and the Vietnamese treebank (50,000 words) never has ba hoa (blowhard) or
   * nụ hôn (a kiss). Scored as rare, such a word always lost to its common pieces. A function says, from the word's
   * pieces, which such words join.
   */
  readonly listedJoins?: boolean | ((pieces: readonly string[]) => boolean);
}

/** Added to a word's count, so that a word the corpus lacks still scores as a rare word. */
const UNSEEN = 0.1;
/**
 * Added to the score of each word, so that two pieces become one word only when
 * that word is found more than e² (about 7) times as often as the two pieces
 * would be side by side by chance. Weighed on the Vietnamese UD treebank
 * (VTB): this split puts about a third fewer word boundaries wrong than the
 * longest match first.
 */
const PER_WORD = 2;
/** The total of a list without counts. */
const NO_TOTAL = 1;

/** The first line of a list with counts gives the corpus's total: "#total<TAB>count". */
const TOTAL_LINE = /^#total\t(\d+)$/u;

/**
 * Read a word list: one word per line, followed by a tab and its count when the
 * corpus has it; a first line "#total<TAB>count" gives the corpus's total.
 */
export function parseWordCounts(text: string): WordCounts & { counts: Map<string, number> } {
  const counts = new Map<string, number>();
  let total = NO_TOTAL;
  for (const line of text.split('\n')) {
    if (!line) continue;
    const totalLine = TOTAL_LINE.exec(line);
    if (totalLine) {
      total = Number(totalLine[1]);
      continue;
    }
    const tab = line.indexOf('\t');
    if (tab < 0) counts.set(line, 0);
    else counts.set(line.slice(0, tab), Number(line.slice(tab + 1)) || 0);
  }
  return { counts, total };
}

/** A word list from its words alone (no counts): the split with the fewest words wins. */
export function wordCountsOf(words: Iterable<string>): WordCounts {
  return { counts: new Map([...words].map((word) => [word, 0])), total: NO_TOTAL };
}

/** The key of any row of these pieces, for bestSplit: the pieces are joined once, and each key is cut from that text. */
export function keysOf(pieces: readonly string[], between = ''): (start: number, end: number) => string {
  const text = pieces.join(between);
  const starts = [0];
  for (const piece of pieces) starts.push(starts.at(-1)! + piece.length + between.length);
  return (start, end) => text.slice(starts[start], starts[end]! - between.length);
}

/** How good a word found `count` times is in a split: higher is better. */
export function scoreOf(count: number | undefined, list: WordCounts): number {
  return Math.log(((count ?? 0) + UNSEEN) / list.total) + (list.perWord ?? PER_WORD);
}

/**
 * A listed word the corpus never counted scores this share of what its pieces score apart. Scores are below 0, so it is
 * just enough to be joined, and the rarer its pieces, the more it gains: có hạn hán (there is drought) is có + hạn hán,
 * and not có hạn (limited) + hán, since có is everywhere and hán hardly ever stands alone.
 */
const JOINED = 0.999;

/** Whether the listed word of the pieces from start to end joins though the corpus never counted it (listedJoins). */
function joinsUncounted(start: number, end: number, keyOf: (start: number, end: number) => string, list: WordCounts): boolean {
  const joins = list.listedJoins;
  // A list without counts has none to miss.
  if (list.total <= NO_TOTAL) return false;
  if (typeof joins !== 'function') return joins === true;
  const pieces: string[] = [];
  for (let at = start; at < end; at++) pieces.push(keyOf(at, at + 1));
  return joins(pieces);
}

/**
 * The best score of the pieces from start to end split into counted words alone: an uncounted listed word must beat
 * every such split of its own pieces ("trường trung học", high school, over trường + trung học), not only the pieces
 * one by one.
 */
function piecesScore(start: number, end: number, keyOf: (start: number, end: number) => string, list: WordCounts): number {
  const best = new Array<number>(end - start + 1).fill(-Infinity);
  best[0] = 0;
  for (let to = 1; to <= end - start; to++) {
    for (let size = 1; size <= to && size < end - start; size++) {
      const count = list.counts.get(keyOf(start + to - size, start + to));
      if (size > 1 && !count) continue;
      best[to] = Math.max(best[to]!, best[to - size]! + scoreOf(count, list));
    }
  }
  return best[end - start]!;
}

/**
 * The best split of a run of `count` pieces, as the number of pieces in each
 * word, in order. `keyOf(start, end)` gives the key under which pieces start to
 * end (end not included) are listed; a single piece is always a word, more
 * pieces only when their key is listed, and a word has at most `maxPieces`
 * pieces. Between two splits that score the same, the one with fewer words wins.
 */
export function bestSplit(count: number, maxPieces: number, keyOf: (start: number, end: number) => string, list: WordCounts): number[] {
  // best[end]: the best score of the pieces before `end`; last[end]: how many pieces its last word has.
  const best = new Array<number>(count + 1).fill(-Infinity);
  const words = new Array<number>(count + 1).fill(0);
  const last = new Array<number>(count + 1).fill(1);
  best[0] = 0;
  for (let end = 1; end <= count; end++) {
    for (let size = 1; size <= Math.min(maxPieces, end); size++) {
      const found = list.counts.get(keyOf(end - size, end));
      if (size > 1 && found === undefined) continue;
      const uncounted = size > 1 && found === 0 && joinsUncounted(end - size, end, keyOf, list);
      const score = best[end - size]! + (uncounted ? piecesScore(end - size, end, keyOf, list) * JOINED : scoreOf(found, list));
      const better = score > best[end]! || (score === best[end]! && words[end - size]! + 1 < words[end]!);
      if (!better) continue;
      best[end] = score;
      words[end] = words[end - size]! + 1;
      last[end] = size;
    }
  }
  const sizes: number[] = [];
  for (let end = count; end > 0; end -= last[end]!) sizes.push(last[end]!);
  return sizes.reverse();
}
