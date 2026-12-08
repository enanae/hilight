/**
 * Thai compounds the browser's word splitter cuts in two: Intl.Segmenter gives
 * ผู้หญิง (woman) as ผู้ + หญิง and ห้องสมุด (library) as ห้อง + สมุด. With a
 * Thai word list in use, neighbouring pieces that make one listed word are
 * joined again. Where joining is a choice, the split whose words are the most
 * usual in the Thai National Corpus wins (best-split.ts), not the longest
 * word first: แม่ (mother) + ซื้อ (buys) stay two words, though แม่ซื้อ (a
 * guardian spirit) is listed.
 *
 * The list (public/words/th.txt.gz, about 350 KB, built by
 * tools/build-thai-words.mjs from PyThaiNLP's words_th.txt with the counts of
 * its tnc_freq.txt, both CC0 1.0) is
 * fetched the first time a Thai book opens, and kept for the session (and by
 * the browser's cache). Without it, Thai is split as the browser splits it.
 */
import { gunzipText } from '../forms/download';
import { bestSplit, parseWordCounts, wordCountsOf, type WordCounts } from './best-split';
import type { Token } from './tokenizer';

/** At most this many of the browser's pieces are joined into one word. */
const MAX_PIECES = 6;
const THAI = /\p{Script=Thai}/u;

let thaiWords: WordCounts | null = null;
let loading: Promise<boolean> | null = null;

/** Use this word list for Thai from now on (words alone, or with counts); null goes back to the browser's splitting. */
export function setThaiWords(words: Iterable<string> | WordCounts | null): void {
  thaiWords = !words ? null : 'counts' in words ? words : wordCountsOf(words);
  if (!thaiWords) loading = null;
}

export function hasThaiWords(): boolean {
  return thaiWords !== null;
}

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
      const text = await gunzipText(new Uint8Array(await response.arrayBuffer()));
      setThaiWords(parseWordCounts(text));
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

/** The words of a run of Thai pieces, split the best way the list allows (best-split.ts). */
function splitRun(run: readonly Token[], words: WordCounts): Token[] {
  const pieces = run.map((piece) => piece.text);
  const sizes = bestSplit(pieces.length, MAX_PIECES, (start, end) => pieces.slice(start, end).join(''), words);
  const out: Token[] = [];
  let start = 0;
  for (const size of sizes) {
    out.push(size === 1 ? run[start]! : { text: pieces.slice(start, start + size).join(''), isWord: true });
    start += size;
  }
  return out;
}

/** The tokens with neighbouring Thai word pieces joined where they make words of the list, split the best way. */
export function withThaiCompounds(tokens: Token[]): Token[] {
  const words = thaiWords;
  if (!words) return tokens;
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; ) {
    const count = Math.max(1, runLength(tokens, i));
    if (count === 1) out.push(tokens[i]!);
    else out.push(...splitRun(tokens.slice(i, i + count), words));
    i += count;
  }
  return out;
}
