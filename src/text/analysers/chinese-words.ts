/**
 * Chinese words split by how often they are used (first-page check, 8 Dec 2026). Lindera's CC-CEDICT
 * dictionary has no counts, so it cuts a run of characters into the fewest dictionary words it can, even
 * when those words are rare: 河馬大吼 "the hippo roars" came out as 河 | 馬大 "Martha" | 吼, 傷心地 "sadly"
 * as 傷 | 心地 "character", 踩到了 "stepped on" as 踩 | 到了 "at last", and 對火說 "said to the fire" as
 * 對火 "light a cigarette from another's" | 說. 17 of the 230 words on the Chinese starter's first pages
 * were cut wrongly.
 *
 * Here every way to split a run of Chinese characters is weighed at once (best-split.ts), each word scored
 * by how often jieba's corpus has it (public/words/zh.txt.gz, built by tools/build-chinese-words.mjs). The
 * list holds only words lindera's dictionary also has, so each word made has an entry; lindera's own words
 * stay possible, scored as rare words. A Traditional word is scored by its Simplified spelling, which the
 * corpus counts far more often.
 *
 * Lindera's CC-CEDICT is an old edition that lacks thousands of common words (看到 "to see", 只有 "only", 一个
 * "one", 真的 "really"): split by it, each came out as its characters, which then had the wrong sense (只 as the
 * classifier for birds). The list also holds the words the current CC-CEDICT has, and their entries come in a
 * file of their own (public/words/zh-entries.txt.gz, see tools/build-chinese-words.mjs).
 */
import { gunzipText } from '../../forms/download';
import { bestSplit, parseWordCounts, type WordCounts } from '../best-split';
import { toSimplified } from '../simplified';
import { commonCharacters, namesAmong } from './chinese-names';
import { keptApart } from './chinese-apart';
import { place, readPieces, type LinderaPiece, type LinderaTokenizer, type Placed } from './lindera';

/** The longest word the list holds, in characters. */
const MAX_CHARACTERS = 6;
/**
 * Added to each word's score (best-split.ts). A single character is found far more often than any word made
 * with it, so without this the characters would always win; with it, a word is kept unless its characters
 * are clearly more usual apart. Weighed on the first pages of the Chinese starter (河馬大吼, 傷心地, 踩到了).
 */
const PER_WORD = -3;

/** The count a word of lindera's that the list lacks is scored with. */
const OWN_WORD = 1;

/** The count a name found in the book is scored with (chinese-names.ts): enough to beat its single characters. */
const NAME = 100;

const HAN_ONLY = /^\p{Script=Han}+$/u;
/** The numerals an ordinal is made with (第一, 第二十). */
const NUMERALS = /^[一二三四五六七八九十百千萬万兩两零〇]$/u;

/**
 * A word's key in the list: its Simplified spelling, taken twice, since the character table maps some
 * Traditional characters to a variant that maps on again (麼 to 麽, then 么). tools/build-chinese-words.mjs
 * files the words the same way.
 */
export const keyOf = (word: string): string => toSimplified(toSimplified(word));

let words: WordCounts | null = null;
/** The characters used most as words of their own, which no name found by its family name has (chinese-names.ts). */
let common: ReadonlySet<string> = new Set();
/** The names found in the book shown, by key (chinese-names.ts). */
let names: ReadonlySet<string> = new Set();

/** Keep these names whole from now on, for the book shown (chinese-names.ts); an empty list forgets them. */
export function setBookNames(found: Iterable<string>): void {
  names = new Set(Array.from(found, keyOf));
}
let loading: Promise<boolean> | null = null;

/** An entry of the current CC-CEDICT for a word lindera's dictionary lacks. */
interface NewEntry {
  traditional: string;
  simplified: string;
  /** With tone numbers, as lindera gives it: "kan4 dao4". */
  pinyin: string;
  /** Separated by "/", as in lindera's entries. */
  senses: string;
}

/** The entries of the words lindera's dictionary lacks, by key (see above). */
let newEntries: ReadonlyMap<string, NewEntry> = new Map();

/** Read the new words' entries file: Simplified, Traditional, pinyin and senses, tab-separated, one a line. */
export function parseNewEntries(text: string): Map<string, NewEntry> {
  const entries = new Map<string, NewEntry>();
  for (const line of text.split('\n')) {
    const [simplified, traditional, pinyin, senses] = line.split('\t');
    if (simplified && traditional && pinyin && senses) entries.set(simplified, { traditional, simplified, pinyin, senses });
  }
  return entries;
}

/** Use these entries for the words lindera lacks from now on. */
export function setNewEntries(entries: ReadonlyMap<string, NewEntry>): void {
  newEntries = entries;
}

/** Use these counts for Chinese from now on; null goes back to lindera's own split. */
export function setChineseWords(list: WordCounts | null): void {
  words = list && { ...list, perWord: PER_WORD };
  common = list ? commonCharacters(list) : new Set();
  if (!list) loading = null;
}

/** The counts in use, or null before they are loaded. */
export function chineseWords(): WordCounts | null {
  return words;
}

/** Fetch the counts and the new words' entries, and use them; false when the counts cannot be fetched. */
async function loadFiles(fetchFile: (url: string) => Promise<Response>): Promise<boolean> {
  const text = async (name: string) => {
    const response = await fetchFile(`${base()}${name}`);
    return response.ok ? gunzipText(new Uint8Array(await response.arrayBuffer())) : null;
  };
  try {
    // Without the new words' entries, a new word is cut as lindera cuts it, as before they were added.
    const [counts, entries] = await Promise.all([text('zh.txt.gz'), text('zh-entries.txt.gz').catch(() => null)]);
    if (counts === null) return false;
    if (entries !== null) setNewEntries(parseNewEntries(entries));
    setChineseWords(parseWordCounts(counts));
    return true;
  } catch {
    return false;
  }
}

/** The folder of the word lists, ending in "/". */
function base(): string {
  const root = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
  return new URL(`${root}words/`, typeof location === 'undefined' ? 'http://localhost/' : location.href).href;
}

/**
 * Fetch the Chinese word counts and use them. Resolves to whether they are in use; false when they cannot be
 * fetched, and lindera's split is kept. Fetches once however often it is called.
 */
export function loadChineseWords(fetchFile: (url: string) => Promise<Response> = (url) => fetch(url)): Promise<boolean> {
  if (words) return Promise.resolve(true);
  loading ??= loadFiles(fetchFile).then((done) => {
    if (!done) loading = null;
    return done;
  });
  return loading;
}

const isHan = (text: string, item: Placed) => HAN_ONLY.test(text.slice(item.start, item.end));

/**
 * Lindera's pieces of a text, with each run of Chinese characters split again by the counts (see above).
 * A word that is one of lindera's pieces keeps it; any other word is read by lindera alone, for its entry.
 */
export function resplit(text: string, placed: readonly Placed[], tokenizer: LinderaTokenizer, list: WordCounts): Placed[] {
  const out: Placed[] = [];
  for (let i = 0; i < placed.length; ) {
    let end = i + 1;
    if (isHan(text, placed[i]!)) {
      while (end < placed.length && placed[end]!.start === placed[end - 1]!.end && isHan(text, placed[end]!)) end++;
      out.push(...splitRun(text, placed.slice(i, end), tokenizer, list));
    } else {
      out.push(placed[i]!);
    }
    i = end;
  }
  return out;
}

/** One run of Chinese pieces with nothing between them, split the best way the counts allow. */
function splitRun(text: string, run: readonly Placed[], tokenizer: LinderaTokenizer, list: WordCounts): Placed[] {
  const start = run[0]!.start;
  const characters = Array.from(text.slice(start, run[run.length - 1]!.end));
  if (characters.length < 2) return [...run];
  // Lindera's own words stay possible when the list lacks them (孩子們, 沒問題), scored as words found once.
  // But not a word of the list followed by 的 (奶奶的, CC-CEDICT's oath "damn it"): in a story it is "grandma's" (9 Dec).
  const own = new Set(
    run
      .filter((item) => item.end - item.start > 1)
      .map((item) => keyOf(text.slice(item.start, item.end)))
      .filter((key) => !(key.endsWith('的') && list.counts.has(key.slice(0, -1)))),
  );
  const counts = {
    get: (key: string) => list.counts.get(key) ?? (names.has(key) ? NAME : own.has(key) ? OWN_WORD : undefined),
    has: (key: string) => list.counts.has(key) || names.has(key) || own.has(key),
  };
  // An ordinal's number stays with 第 (第一 | 個, never 第 | 一個): no longer word may begin with that number.
  const afterOrdinal = (from: number) => characters[from - 1] === '第' && NUMERALS.test(characters[from]!);
  const key = (from: number, to: number) => (to - from > 1 && (afterOrdinal(from) || keptApart(characters, from, to, (word) => list.counts.has(keyOf(word)))) ? '' : keyOf(characters.slice(from, to).join('')));
  const sizes = bestSplit(characters.length, MAX_CHARACTERS, key, { ...list, counts });
  const out: Placed[] = [];
  let at = start;
  let character = 0;
  for (const size of sizes) {
    const word = characters.slice(character, character + size).join('');
    const placedWord = { start: at, end: at + word.length };
    out.push(...placedAs(word, placedWord, run, tokenizer));
    at += word.length;
    character += size;
  }
  return withNames(text, out, tokenizer);
}

/** The pieces of a run with each name written in single characters made one piece (chinese-names.ts). */
function withNames(text: string, pieces: Placed[], tokenizer: LinderaTokenizer): Placed[] {
  const single = pieces.map((item) => (item.end - item.start === 1 ? keyOf(text.slice(item.start, item.end)) : null));
  const found = namesAmong(single, common);
  if (found.length === 0) return pieces;
  const out: Placed[] = [];
  let next = 0;
  for (const [from, to] of found) {
    out.push(...pieces.slice(next, from));
    const name = { start: pieces[from]!.start, end: pieces[to - 1]!.end };
    const word = text.slice(name.start, name.end);
    out.push({ ...name, piece: namePiece(word, readPieces(tokenizer, word)) });
    next = to;
  }
  out.push(...pieces.slice(next));
  return out;
}

/**
 * The word at its place: lindera's piece when it cut the same word, else lindera's reading of the word alone, else
 * the entry of its Simplified spelling (see sameWordSimplified).
 */
function placedAs(word: string, at: { start: number; end: number }, run: readonly Placed[], tokenizer: LinderaTokenizer): Placed[] {
  const same = run.find((item) => item.start === at.start && item.end === at.end);
  if (same) return [same];
  const pieces: LinderaPiece[] = readPieces(tokenizer, word);
  if (pieces.length > 1 && names.has(keyOf(word))) return [{ ...at, piece: namePiece(word, pieces) }];
  const simplified = pieces.length > 1 ? sameWordSimplified(word, tokenizer) ?? newWordPiece(word) : null;
  if (simplified) return [{ ...at, piece: simplified }];
  return place(word, pieces).map((item) => ({ ...item, start: item.start + at.start, end: item.end + at.start }));
}

/** A word lindera's dictionary lacks, as one piece with its entry from the current CC-CEDICT (see above); null when there is none. */
function newWordPiece(word: string): LinderaPiece | null {
  const entry = newEntries.get(keyOf(word));
  if (!entry) return null;
  const details = ['*', '*', '*', '*', entry.pinyin, entry.traditional, entry.simplified, entry.senses];
  return { surface: word, details, byte_start: 0, byte_end: new TextEncoder().encode(word).length, is_unknown: false };
}

/** A name as one piece, read as its characters are; it has no definition of its own. */
function namePiece(word: string, pieces: readonly LinderaPiece[]): LinderaPiece {
  const reading = pieces.map((piece) => piece.details[4] ?? '*');
  const details = ['*', '*', '*', '*', reading.includes('*') ? '*' : reading.join(' '), word, keyOf(word)];
  return { surface: word, details, byte_start: 0, byte_end: new TextEncoder().encode(word).length, is_unknown: false };
}

/** Whether a piece is a name kept whole (namePiece): it has no senses column, which every dictionary entry has. */
export const isKeptName = (piece: LinderaPiece): boolean => !piece.is_unknown && piece.details.length === NAME_FIELDS;
const NAME_FIELDS = 7;

/**
 * Whether a dictionary entry is a name: CC-CEDICT writes a name's pinyin with a capital (Shui3 li3). The book's 水裡
 * "in the water" is not the township 水里 "Shuili", though they share a Simplified spelling (Ane, 17 Dec 2026).
 */
const isProperName = (piece: LinderaPiece): boolean => /^[A-Z]/.test(piece.details[4] ?? '');

/**
 * Lindera's entry for a Traditional word that its dictionary files only under the Simplified spelling, with the
 * word as printed. CC-CEDICT gives one Traditional spelling per entry, and Taiwan often writes another variant of a
 * character: the book's 閒逛 "to stroll" is filed as 閑逛 / 闲逛, so lindera cut it 閒 | 逛 though the counts
 * keep it whole. Its Traditional spelling is the one printed: Wiktionary has no page for 閑逛, only for 閒逛, so a
 * word saved and looked up as 閑逛 had "No definition found" wherever the analyser's gloss was not at hand (Ane,
 * 17 Dec 2026, under 一邊……一邊……). Null when the Simplified spelling is not one known word either.
 */
function sameWordSimplified(word: string, tokenizer: LinderaTokenizer): LinderaPiece | null {
  const simplified = keyOf(word);
  if (simplified === word || Array.from(simplified).length !== Array.from(word).length) return null;
  const alone = readPieces(tokenizer, simplified);
  if (alone.length !== 1 || alone[0]!.is_unknown || isProperName(alone[0]!)) return null;
  const details = alone[0]!.details.map((detail, k) => (k === 5 ? word : detail));
  // The dictionary's spelling, which earlier versions saved: a level found there moves to the printed one (chinese-variants.ts).
  const filed = alone[0]!.details[5];
  const filedAs = filed && filed !== '*' && filed !== word ? { filedAs: filed } : {};
  return { ...alone[0]!, details, ...filedAs, surface: word, byte_start: 0, byte_end: new TextEncoder().encode(word).length };
}
