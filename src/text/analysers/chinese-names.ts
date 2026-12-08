/**
 * Names found in the book itself (Chinese splitting, 8 Dec 2026). No dictionary lists the names of a story's people
 * and places, so lindera cuts each into single characters: 辛波薇亞 came out as four words on every one of its 51
 * times in the Chinese starter, and 諾孜貝兒, 瑪格威 and 阿南西 the same. Half of the words still cut in pieces in a
 * hand-split test text (UD Chinese GSD) were names like these.
 *
 * A name shows itself by how it sits in the book. It comes back again and again; lindera cuts it into single
 * characters only; it begins and ends with characters that are rare on their own; and the characters next to it vary
 * and are mostly common ones (說, 的, 和, the end of a sentence), since a name is used like any noun. A run of
 * characters inside a longer word or name fails the last test, because its neighbours are the rest of that word.
 * On the starter this finds 15 names and two whole words (指蜜鳥 "honeyguide", 柺杖 "walking stick") and nothing
 * else; on the test text it finds 隆美爾, 史瑞克 and 夏繼泉, and adds no word cut across another.
 */
import type { WordCounts } from '../best-split';
import { keyOf } from './chinese-words';
import { readPieces, type LinderaTokenizer } from './lindera';

/** How often a run must come back in the book to be taken for a name. */
const MIN_TIMES = 5;
/** How many different characters (or a line's edge) must stand before it, and after it. */
const MIN_NEIGHBOURS = 3;
/** The share of its times that a common character (or a line's edge) must stand before it, and after it. */
const COMMON_SIDE = 0.5;
/** The longest name looked for, in characters. */
const LONGEST = 5;
/** How many of the most used single characters count as common. */
const COMMON_COUNT = 150;
/** Characters that end a verb's phrase rather than a name (帶著, 走了, 去過), common or not. */
const NEVER_LAST = new Set(['着', '著', '了', '过', '過']);

const HAN_RUN = /\p{Script=Han}+/gu;

/** The most used single characters of the word counts, by their Simplified spelling. */
export function commonCharacters(list: WordCounts): Set<string> {
  const singles: [string, number][] = [];
  const counts = list.counts as ReadonlyMap<string, number>;
  if (typeof counts.entries !== 'function') return new Set();
  for (const [word, count] of counts.entries()) if (Array.from(word).length === 1) singles.push([word, count]);
  singles.sort((a, b) => b[1] - a[1]);
  return new Set(singles.slice(0, COMMON_COUNT).map(([character]) => character));
}

interface Seen {
  times: number;
  before: Set<string>;
  after: Set<string>;
  commonBefore: number;
  commonAfter: number;
}

/** The names in a book's text (see above), as printed. */
export function bookNames(texts: readonly string[], tokenizer: LinderaTokenizer, common: ReadonlySet<string>): Set<string> {
  const isCommon = (character: string | undefined) => character === undefined || common.has(keyOf(character));
  const seen = new Map<string, Seen>();
  for (const text of texts) {
    for (const run of text.match(HAN_RUN) ?? []) {
      const characters = Array.from(run);
      for (let size = 2; size <= LONGEST; size++) {
        for (let at = 0; at + size <= characters.length; at++) {
          const word = characters.slice(at, at + size).join('');
          const before = characters[at - 1];
          const after = characters[at + size];
          let entry = seen.get(word);
          if (!entry) seen.set(word, (entry = { times: 0, before: new Set(), after: new Set(), commonBefore: 0, commonAfter: 0 }));
          entry.times++;
          entry.before.add(before ?? '^');
          entry.after.add(after ?? '$');
          if (isCommon(before)) entry.commonBefore++;
          if (isCommon(after)) entry.commonAfter++;
        }
      }
    }
  }
  const names = new Set<string>();
  for (const [word, entry] of seen) {
    if (entry.times < MIN_TIMES) continue;
    const characters = Array.from(word);
    const first = keyOf(characters[0]!);
    const last = keyOf(characters[characters.length - 1]!);
    if (common.has(first) || common.has(last) || NEVER_LAST.has(characters[characters.length - 1]!)) continue;
    if (entry.before.size < MIN_NEIGHBOURS || entry.after.size < MIN_NEIGHBOURS) continue;
    if (entry.commonBefore < COMMON_SIDE * entry.times || entry.commonAfter < COMMON_SIDE * entry.times) continue;
    const pieces = readPieces(tokenizer, word);
    if (pieces.length < 2 || pieces.some((piece) => Array.from(piece.surface).length > 1)) continue;
    names.add(word);
  }
  return names;
}
