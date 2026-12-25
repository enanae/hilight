/**
 * Vietnamese words of more than one syllable. Vietnamese writes a space
 * between syllables, not between words, so the browser's splitter gives "xe
 * đạp" (bicycle) as the two words "xe" and "đạp". With the word list in use,
 * syllables that together make a word of the list become one word: "xe đạp"
 * is one word, saved and looked up on Wiktionary under that form. Where words
 * of the list overlap ("học sinh" student, "sinh học" biology), the split is
 * the one whose words are the most usual in the UD Vietnamese treebank, not
 * the longest first (best-split.ts).
 *
 * The list (vietnamese-words-list.ts, about 20,000 words with counts, about 100 kB compressed) is
 * its own chunk, loaded when a Vietnamese book opens; until then, and if it
 * fails to load, each syllable is a word as before. Levels saved for single
 * syllables stay where they are: a joined word is a new word.
 *
 * Matching ignores case and how the marks are stored (NFC or NFD); the
 * printed text is kept as it is.
 */
import { bestSplit, keysOf, parseWordCounts, type WordCounts } from './best-split';
import { doubledEnding, isSofterDouble } from './doubled-words';
import { normalizeWord } from './normalize-word';
import type { Token } from './tokenizer';
import { otherToneSpelling } from './vietnamese-tone-spelling';

/** The most syllables a word of the list has. */
const MAX_SYLLABLES = 4;
/** Two syllables of one word are separated by one space (a line break or no-break space in some books). */
const BETWEEN_SYLLABLES = /^[  \t\r\n]$|^\r\n$/u;

/** A space other than the plain one. */
const OTHER_SPACE = /[^\S ]/u;

/** The word list, and for a word it has only with the tone mark in its other place, that listed spelling. */
export interface VietnameseWords extends WordCounts {
  readonly listedSpellings?: ReadonlyMap<string, string>;
}

let words: VietnameseWords | null = null;
let loading: Promise<boolean> | null = null;
/** The describing words of one syllable (vietnamese-describing-words.ts), loaded with the list. */
let describing: ReadonlySet<string> = new Set();

/** Use this word list from now on; null goes back to one word per syllable. `describingWords`: see describing. */
export function setVietnameseWords(list: VietnameseWords | null, describingWords?: Iterable<string>): void {
  words = list;
  if (describingWords) describing = new Set(describingWords);
}

/** Whether the word list is in use. */
export function hasVietnameseWords(): boolean {
  return words !== null;
}

/** Whether the lists are in use, for Vietnamese (for splitting-key.ts): they change only with the app. */
export const vietnameseWordsKey = (language: string): string => (language.startsWith('vi') ? String(hasVietnameseWords()) : '');

/** The list's text: one word per line, with its count in the corpus after a tab when known (best-split.ts). */
export function parseVietnameseWords(text: string): VietnameseWords {
  const { counts, total } = parseWordCounts(text);
  const known = inBothSpellings(counts);
  // The treebank counted only some of the listed words (ba hoa has no count): the rest still join (best-split.ts),
  // except after a title, which stays a word of its own ("Cô ấy": she, as in "Cô Lan").
  return { ...known, total, listedJoins: joinsAfterNoTitle };
}

/**
 * The counts with each word in both spellings of its tone mark (vietnamese-tone-spelling.ts), counted together: the
 * list had uỷ viên "member" and never ủy viên, as news prints it, which was cut into thành ủy | viên (25 Dec 2026).
 */
function inBothSpellings(listed: ReadonlyMap<string, number>): Pick<VietnameseWords, 'counts' | 'listedSpellings'> {
  const counts = new Map(listed);
  const listedSpellings = new Map<string, string>();
  for (const [word, count] of listed) {
    const other = otherToneSpelling(word);
    if (other === null) continue;
    counts.set(other, count + (listed.get(other) ?? 0));
    counts.set(word, counts.get(other)!);
    if (!listed.has(other) && word.includes(' ')) listedSpellings.set(other, word);
  }
  return { counts, listedSpellings };
}

function joinsAfterNoTitle(pieces: readonly string[]): boolean {
  return !TITLES.has(pieces[0]!.toLowerCase());
}

/**
 * Load the word list from its chunk and use it. Resolves true when it was
 * newly put in use (the page should split its words again), false when it
 * already was or could not be loaded.
 */
export function loadVietnameseWords(): Promise<boolean> {
  if (words) return Promise.resolve(false);
  loading ??= Promise.all([import('./vietnamese-words-list'), import('./vietnamese-describing-words')])
    .then(([list, describingWords]) => {
      setVietnameseWords(parseVietnameseWords(list.default), describingWords.default.split(' '));
      return true;
    })
    .catch((error: unknown) => {
      console.warn('[hilight] the Vietnamese word list did not load; each syllable stays a word', error);
      return false;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

const keyOf = (text: string) => normalizeWord(text, 'vi').replace(/\s+/gu, ' ');

/** Whether the token joins the syllable before it to the one after it: one space between two syllables. */
const isGapInRun = (tokens: readonly Token[], index: number): boolean => {
  const gap = tokens[index]!;
  return !gap.isWord && BETWEEN_SYLLABLES.test(gap.text) && tokens[index - 1]?.isWord === true && tokens[index + 1]?.isWord === true;
};

/** How many tokens from `start` belong to its run of syllables: syllables and the single spaces between them. */
function runLength(tokens: readonly Token[], start: number): number {
  let end = start + 1;
  while (end + 1 < tokens.length && isGapInRun(tokens, end)) end += 2;
  return end - start;
}

/** One word token of syllables and the spaces between them. */
function wordOf(parts: readonly Token[], list: VietnameseWords): Token {
  const text = parts.map((part) => part.text).join('');
  if (parts.length === 1) return parts[0]!;
  // The dictionary has it in the listed spelling.
  const listed = list.listedSpellings?.get(keyOf(text));
  if (listed !== undefined) return { text, isWord: true, lemma: listed };
  // Saved and looked up with one plain space between the syllables, however the book spaces them.
  return OTHER_SPACE.test(text) ? { text, isWord: true, lemma: keyOf(text) } : { text, isWord: true };
}

/** A syllable written with a capital and the rest in small letters ("Hà", "Nội"), as each syllable of a name is. */
const TITLE_CASE = /^\p{Lu}[\p{Ll}\p{M}]*$/u;

/** Words that stand before a person's name as a title or as kin: Mr, Mrs, Miss, uncle, older brother... */
const TITLES = new Set(['ông', 'bà', 'cô', 'chú', 'bác', 'anh', 'chị', 'em', 'cháu', 'thầy', 'cậu', 'mợ', 'dì', 'chàng', 'nàng', 'con', 'bé', 'thằng', 'lão', 'cụ']);

/** Words before an office, which is no name: "Cựu Thư ký Báo chí", former press secretary, was read as the name Cựu Thư. */
const BEFORE_OFFICE = new Set(['cựu', 'phó', 'tân']);

/**
 * The sizes of the words of a run's syllables: a row of two or more syllables written with a capital is one name
 * ("Hà Nội", "Nguyễn Chí Thanh"), as Vietnamese writes each syllable of a name; the list has no names, so they were
 * cut into syllables (held-out UD Vietnamese VTB, 14 Dec: Hà Nội cut 17 times). The rest is split the best way the
 * list allows (best-split.ts).
 */
function wordSizes(texts: readonly string[], syllables: readonly string[], list: WordCounts): number[] {
  const sizes: number[] = [];
  for (let start = 0; start < texts.length; ) {
    let end = start;
    while (end < texts.length && TITLE_CASE.test(texts[end]!)) end++;
    // A title or kinship word before a name is a word of its own ("Ông Chương": Mr Chương), also at a sentence's start.
    if (end - start >= 2 && (TITLES.has(syllables[start]!) || startsOffice(syllables, start, end, list))) {
      sizes.push(1);
      start++;
      continue;
    }
    if (end - start >= 2) {
      sizes.push(end - start);
      start = end;
      continue;
    }
    let plain = Math.max(end, start + 1);
    while (plain < texts.length && !(TITLE_CASE.test(texts[plain]!) && TITLE_CASE.test(texts[plain + 1] ?? ''))) plain++;
    const part = syllables.slice(start, plain);
    sizes.push(...bestSplit(part.length, MAX_SYLLABLES, keysOf(part, ' '), list));
    start = plain;
  }
  return sizes;
}

/** Whether the capitals from `start` to `end` are "former" or "deputy" and an office, whose listed word goes on in small letters. */
const startsOffice = (syllables: readonly string[], start: number, end: number, list: WordCounts): boolean =>
  end - start === 2 && BEFORE_OFFICE.has(syllables[start]!) && list.counts.has(`${syllables[end - 1]} ${syllables[end]}`);

/** The words of a run of syllables (and the spaces between them): see wordSizes. */
function splitRun(run: readonly Token[], list: VietnameseWords): Token[] {
  const printed = run.filter((_, index) => index % 2 === 0).map((token) => token.text);
  const sizes = wordSizes(printed, printed.map(keyOf), list);
  const out: Token[] = [];
  let syllable = 0;
  for (const size of sizes) {
    if (syllable > 0) out.push(run[syllable * 2 - 1]!);
    out.push(wordOf(run.slice(syllable * 2, (syllable + size) * 2 - 1), list));
    syllable += size;
  }
  return out;
}

/** The tokens with the syllables of each word of the list joined into one word token. */
export function joinVietnameseWords(tokens: Token[], list: VietnameseWords | null = words): Token[] {
  if (!list) return tokens;
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; ) {
    const count = tokens[i]!.isWord ? runLength(tokens, i) : 1;
    if (count === 1) out.push(tokens[i]!);
    else out.push(...splitRun(tokens.slice(i, i + count), list));
    i += count;
  }
  return withSofterDoubles(out);
}

/**
 * The describing word a word of two syllables doubles the softer way (lành lạnh: lạnh, đo đỏ: đỏ), or null. Known once
 * the word list is loaded (loadVietnameseWords).
 */
export function softerDoubleBase(word: string): string | null {
  const pair = keyOf(word).split(' ');
  if (pair.length !== 2) return null;
  const [first, base] = pair as [string, string];
  return describing.has(base) && isSofterDouble(first, base) ? base : null;
}

/**
 * A describing word said twice the softer way (doubled-words.ts): "lành lạnh" (a little cold), "đo đỏ" (reddish). Two
 * syllables the list left apart become one word, saved and looked up as the describing word (lạnh), which is where the
 * dictionary has its definitions; a pair the list has (đo đỏ, from the dictionary) stays as it is. Each is marked for the
 * word panel's row: "lạnh said twice: a little, somewhat".
 */
function withSofterDoubles(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const pair = token.isWord && /\s/u.test(token.text) ? token.text.split(/\s+/u) : [];
    if (pair.length === 2) {
      const [first, base] = pair.map((syllable) => keyOf(syllable)) as [string, string];
      if (describing.has(base) && isSofterDouble(first, base)) {
        out.push({ ...token, endings: [doubledEnding(base, 'D')] });
        continue;
      }
    }
    const next = tokens[i + 2];
    if (token.isWord && next?.isWord && isGapInRun(tokens, i + 1) && !/\s/u.test(token.text) && !/\s/u.test(next.text)) {
      const first = keyOf(token.text);
      const base = keyOf(next.text);
      if (describing.has(base) && isSofterDouble(first, base)) {
        out.push({ text: token.text + tokens[i + 1]!.text + next.text, isWord: true, lemma: base, endings: [doubledEnding(base, 'D')] });
        i += 2;
        continue;
      }
    }
    out.push(token);
  }
  return out;
}
