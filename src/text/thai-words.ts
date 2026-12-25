/**
 * Thai compounds the browser's word splitter cuts in two: Intl.Segmenter gives
 * ผู้หญิง (woman) as ผู้ + หญิง and ห้องสมุด (library) as ห้อง + สมุด. With a
 * Thai word list in use, neighbouring pieces that make one listed word are
 * joined again. Where joining is a choice, the split whose words are the most
 * usual in the Thai National Corpus wins (best-split.ts), not the longest
 * word first: แม่ (mother) + ซื้อ (buys) stay two words, though แม่ซื้อ (a
 * guardian spirit) is listed.
 *
 * The list (public/words/th.txt.gz, about 420 KB, built by
 * tools/build-thai-words.mjs from PyThaiNLP's words_th.txt with the counts of
 * its tnc_freq.txt, both CC0 1.0, and foreign names from Thai Wikipedia's titles
 * and a dictionary of borrowed words: public/words/NOTICE.txt) is
 * fetched the first time a Thai book opens, and kept for the session (and by
 * the browser's cache). Without it, Thai is split as the browser splits it.
 */
import { gunzipText } from '../forms/download';
import { bestSplit, keysOf, parseWordCounts, wordCountsOf, type WordCounts } from './best-split';
import { doubledEnding } from './doubled-words';
import { textHash } from './text-hash';
import { withNamesCutAgain } from './thai-names';
import type { Token } from './tokenizer';

/** At most this many of the browser's pieces are joined into one word. */
const MAX_PIECES = 6;
const THAI = /\p{Script=Thai}/u;

let thaiWords: WordCounts | null = null;
/** Tells the list in use from another: a rebuilt list comes without a new version of the app. */
let thaiListHash = 0;

/**
 * The Thai grammar words, from HiLight's own list of their definitions (dictionary/grammar-senses/th.txt): a listed
 * word the corpus never counted joins only when none of its pieces is one (ที่จะ, มาจาก and ได้ดี are two words each),
 * or when it starts with ความ or การ, which make a noun of the word after them (ความรัก love, การพนัน gambling). The
 * Thai National Corpus writes those apart, so it counts none of the nouns they make.
 */
const NOUN_MAKERS = new Set(['ความ', 'การ']);
let grammarWords: ReadonlySet<string> = new Set();

/** Which uncounted listed words join (best-split.ts listedJoins). */
function joins(pieces: readonly string[]): boolean {
  return NOUN_MAKERS.has(pieces[0]!) || !pieces.some((piece) => grammarWords.has(piece));
}

/** The words of HiLight's Thai grammar list, one per line before a tab; `#` starts a comment. */
export function parseThaiGrammarWords(text: string): ReadonlySet<string> {
  return new Set(text.split('\n').filter((line) => line && !line.startsWith('#')).map((line) => line.split('\t')[0]!.trim()));
}
let loading: Promise<boolean> | null = null;

/** Use this word list for Thai from now on (words alone, or with counts); null goes back to the browser's splitting. */
export function setThaiWords(words: Iterable<string> | WordCounts | null, grammar?: ReadonlySet<string>): void {
  if (grammar) grammarWords = grammar;
  thaiWords = !words ? null : { ...('counts' in words ? words : wordCountsOf(words)), listedJoins: joins };
  if (!thaiWords) loading = null;
}

export function hasThaiWords(): boolean {
  return thaiWords !== null;
}

/** The list in use, for Thai (for splitting-key.ts). */
export const thaiWordsKey = (language: string): string => (language.startsWith('th') ? `${hasThaiWords()} ${thaiListHash}` : '');

/** The folder of the word lists, ending in "/". */
function base(): string {
  const root = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/';
  return new URL(`${root}words/`, typeof location === 'undefined' ? 'http://localhost/' : location.href).href;
}

/**
 * Fetch the Thai word list and use it. Resolves to whether it is in use; false
 * when it cannot be fetched (offline before it was ever fetched), which the
 * next Thai book tries again. Fetches once however often it is called.
 */
export function loadThaiWords(fetchFile: (url: string) => Promise<Response> = (url) => fetch(url)): Promise<boolean> {
  if (thaiWords) return Promise.resolve(true);
  loading ??= fetchFile(`${base()}th.txt.gz`)
    .then(async (response) => {
      if (!response.ok) return false;
      const [text, grammar] = await Promise.all([gunzipText(new Uint8Array(await response.arrayBuffer())), import('../dictionary/grammar-senses/th.txt?raw').then((file) => parseThaiGrammarWords(file.default))]);
      setThaiWords(parseWordCounts(text), grammar);
      thaiListHash = textHash(text);
      return true;
    })
    .catch(() => false)
    .then((done) => {
      if (!done) loading = null;
      return done;
    });
  return loading;
}

const isThaiWord = (token: Token | undefined): token is Token => token?.isWord === true && THAI.test(token.text);

/** How many Thai word pieces follow one another from `start`, with nothing between them. */
function runLength(tokens: readonly Token[], start: number): number {
  let end = start;
  while (isThaiWord(tokens[end])) end++;
  return end - start;
}

/** "Also, may" + "did": ก็ได้ is one word ("all right, it may be") only where its clause ends (เป็นวันนี้ก็ได้ "it may be today"). */
const ENDS_ITS_CLAUSE = { word: 'ก็ได้', parts: ['ก็', 'ได้'] } as const;
/** The small words that may still follow it: นะ, ครับ, ค่ะ. */
const LAST_OF_ALL = new Set(['นะ', 'ครับ', 'ค่ะ', 'คะ', 'จ้ะ', 'จ้า', 'แล้ว', 'แต่', 'หรือ', 'เพราะ', 'ถ้า']);

/** The words with ก็ได้ in two where more of its clause follows: เขาก็ได้พยายาม "he then tried". */
function withClauseEndsApart(words: readonly Token[]): Token[] {
  return words.flatMap((token, i) => {
    const next = words[i + 1];
    if (token.text !== ENDS_ITS_CLAUSE.word || !next || LAST_OF_ALL.has(next.text)) return [token];
    return ENDS_ITS_CLAUSE.parts.map((text) => ({ text, isWord: true }));
  });
}

/** The words of a run of Thai pieces, split the best way the list allows (best-split.ts). */
function splitRun(run: readonly Token[], words: WordCounts): Token[] {
  const pieces = withNamesCutAgain(run.map((piece) => piece.text), words);
  const sizes = bestSplit(pieces.length, MAX_PIECES, keysOf(pieces), words);
  const out: Token[] = [];
  let start = 0;
  for (const size of sizes) {
    out.push({ text: pieces.slice(start, start + size).join(''), isWord: true });
    start += size;
  }
  return withClauseEndsApart(out);
}

/**
 * A piece no Thai word can start with: a vowel or tone mark, a vowel written after its consonant (ะ า ำ), or a
 * consonant silenced by the thanthakhat (ต์, ร์), which ends the syllable before it. The browser's splitter leaves
 * such pieces of loanwords on their own: เขต|ต์, ชัชวาล|ย์ (phrase check, 9 Dec: 1 in 500 words of Wiktionary's
 * Thai example sentences).
 */
const NO_WORD_START = /^(?:\p{M}|[\u0E30\u0E32\u0E33\u0E45]|[\u0E01-\u0E2E]\u0E4C)/u;

/** The tokens with each piece that cannot start a word joined to the Thai piece right before it. */
function withEndsJoined(tokens: readonly Token[]): Token[] {
  const out: Token[] = [];
  for (const token of tokens) {
    const last = out.at(-1);
    if (isThaiWord(token) && isThaiWord(last) && NO_WORD_START.test(token.text)) out[out.length - 1] = { text: last.text + token.text, isWord: true };
    else out.push(token);
  }
  return out;
}

/** The repetition mark ๆ (mai yamok): "say the word before again" (เพื่อนๆ "friends", รอบ ๆ "all around"). */
const MAI_YAMOK = '\u0E46';
/**
 * A Thai piece with a number or the repetition mark stuck to it, which the browser's splitter gives as one word:
 * 13หัว ("13 heads", a number and its counting word), 1,000ชั่วโมง, เพื่อนๆ. The parts: what comes before the Thai
 * word, the word, what comes after.
 */
const STUCK = /^([\d.,]*)(\p{Script=Thai}*?)([\d.,]*\u0E46?)$/u;

/**
 * The tokens with numbers and the repetition mark taken off the Thai words they are stuck to, as gaps: เพื่อนๆ is the
 * word เพื่อน, so it is looked up and saved as that, and ๆ on its own is not a word (a reader tapping it got the
 * mark's dictionary entry). Seen in the Thai starter book (14 Dec): about 1 word in 400.
 */
function withMarksApart(tokens: readonly Token[]): Token[] {
  return tokens.flatMap((token) => {
    if (!token.isWord || !THAI.test(token.text)) return [token];
    if (token.text === MAI_YAMOK) return [{ text: token.text, isWord: false }];
    const [, before = '', word = '', after = ''] = STUCK.exec(token.text) ?? [];
    if (!word || (!before && !after)) return [token];
    return [
      ...(before ? [{ text: before, isWord: false }] : []),
      { text: word, isWord: true },
      ...(after ? [{ text: after, isWord: false }] : []),
    ];
  });
}

/** The tokens with neighbouring Thai word pieces joined where they make words of the list, split the best way. */
export function withThaiCompounds(input: Token[]): Token[] {
  const tokens = withEndsJoined(withMarksApart(input));
  const words = thaiWords;
  if (!words) return withRepeatMarks(tokens);
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; ) {
    const count = Math.max(1, runLength(tokens, i));
    // A listed word on its own is whole already; ไม่มี on its own is ไม่ + มี, as it is in a sentence.
    if (count === 1 && (!isThaiWord(tokens[i]) || words.counts.has(tokens[i]!.text))) out.push(tokens[i]!);
    else out.push(...splitRun(tokens.slice(i, i + count), words));
    i += count;
  }
  return withRepeatMarks(out);
}

/**
 * The words that one word saved before is now read as: ไม่ใช่ "is not", one word until 24 Dec 2026, is ไม่ "not" and ใช่
 * "to be so". Undefined where it is still one word, or where one of the parts is not a word of the list.
 */
export function thaiWordsApart(word: string): string[] | undefined {
  const list = thaiWords;
  if (!list || list.counts.has(word)) return undefined;
  const parts = [...new Intl.Segmenter('th', { granularity: 'word' }).segment(word)].map(({ segment }) => ({ text: segment, isWord: true }));
  const words = withThaiCompounds(parts).map(({ text }) => text);
  // Single letters are in the list for their counts, not as words.
  return words.length >= 2 && words.every((text) => text.length > 1 && list.counts.has(text)) ? words : undefined;
}

/** ต่าง "different", which said twice is "various" (ต่างๆ, in every new Thai story measured on 18 Dec 2026). */
const VARIOUS = 'ต่าง';

/** A space before the repeat mark: รอบ ๆ is written so as often as รอบๆ. */
const BEFORE_MARK = /^\s*$/u;

/**
 * A word before the repeat mark ๆ is said twice (doubled-words.ts): it is still saved and looked up as itself, and the
 * word panel's row says what the doubling adds ("ๆ said twice: more than one, as a group" for เด็กๆ). Whether the word
 * is a noun, a verb or a describing word is known only from its definition, so the panel picks the meaning then.
 */
function withRepeatMarks(tokens: Token[]): Token[] {
  return tokens.map((token, i) => {
    if (!token.isWord || !THAI.test(token.text)) return token;
    const next = tokens[i + 1];
    const after = next && !next.isWord && BEFORE_MARK.test(next.text) ? tokens[i + 2] : next;
    if (!after || after.isWord || !after.text.trimStart().startsWith(MAI_YAMOK)) return token;
    return { ...token, endings: [doubledEnding(MAI_YAMOK, token.text === VARIOUS ? 'K' : '')] };
  });
}

/**
 * The words a Thai word with no dictionary entry is made of, split the best way, or undefined: ความแตกต่าง is ความ +
 * แตกต่าง ("difference": the noun maker and "to differ"), ยุ้งฉาง is ยุ้ง + ฉาง (both "granary"). The word list joined
 * the browser's pieces into the word; here they are split again into the listed words inside it (sprint 2, 15 Dec
 * 2026: such words showed "No definition found"). A word with a part the list does not have is most often a
 * name, and gets none: ริชาร์ด (Richard) was explained by ริ "to initiate" (24 Dec 2026).
 */
export function thaiParts(word: string): string[] | undefined {
  const words = thaiWords;
  if (!words || !THAI.test(word)) return undefined;
  const pieces = [...new Intl.Segmenter('th', { granularity: 'word' }).segment(word)].map((piece) => piece.segment);
  if (pieces.length < 2) return undefined;
  const sizes = bestSplit(pieces.length, Math.min(MAX_PIECES, pieces.length - 1), keysOf(pieces), words);
  const parts: string[] = [];
  let start = 0;
  for (const size of sizes) {
    parts.push(pieces.slice(start, start + size).join(''));
    start += size;
  }
  return parts.length >= 2 && parts.every((part) => words.counts.has(part)) ? parts : undefined;
}
