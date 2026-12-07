/**
 * Thai compounds the browser's word splitter cuts in two: Intl.Segmenter gives
 * ผู้หญิง (woman) as ผู้ + หญิง and ห้องสมุด (library) as ห้อง + สมุด. With a
 * Thai word list in use, neighbouring pieces that make one listed word are
 * joined again, longest match first.
 *
 * The list (public/words/th.txt.gz, about 300 KB, built by
 * tools/build-thai-words.mjs from PyThaiNLP's words_th.txt, CC0 1.0) is
 * fetched the first time a Thai book opens, and kept for the session (and by
 * the browser's cache). Without it, Thai is split as the browser splits it.
 */
import { gunzipText } from '../forms/download';
import type { Token } from './tokenizer';

/** At most this many of the browser's pieces are joined into one word. */
const MAX_PIECES = 6;
const THAI = /\p{Script=Thai}/u;

let thaiWords: ReadonlySet<string> | null = null;
let loading: Promise<boolean> | null = null;

/** Use this word list for Thai from now on; null goes back to the browser's splitting. */
export function setThaiWords(words: Iterable<string> | null): void {
  thaiWords = words ? new Set(words) : null;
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
      setThaiWords(text.split('\n').filter(Boolean));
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

/** The longest run of Thai word pieces from `start` that is one listed word: how many pieces, 1 when none. */
function longestListed(tokens: Token[], start: number, words: ReadonlySet<string>): number {
  let best = 1;
  let joined = tokens[start]!.text;
  for (let count = 2; count <= MAX_PIECES; count++) {
    const next = tokens[start + count - 1];
    if (!isThaiWord(next)) break;
    joined += next.text;
    if (words.has(joined)) best = count;
  }
  return best;
}

/** The tokens with neighbouring Thai word pieces joined where they make one word of the list (longest match first). */
export function withThaiCompounds(tokens: Token[]): Token[] {
  const words = thaiWords;
  if (!words) return tokens;
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const count = isThaiWord(token) ? longestListed(tokens, i, words) : 1;
    if (count === 1) {
      out.push(token);
      continue;
    }
    out.push({ text: tokens.slice(i, i + count).map((piece) => piece.text).join(''), isWord: true });
    i += count - 1;
  }
  return out;
}
