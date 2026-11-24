/**
 * Japanese words from the lindera analyser with the IPADIC dictionary.
 *
 * lindera cuts an inflected verb or adjective into its stem and the endings
 * that inflect it (言い聞かせ + た). A reader sees one word there, so the
 * stem takes the run of pieces after it that inflect it:
 *
 * - auxiliaries (助動詞): た, ない, たい, ます, らしい, です ...
 * - dependent and suffix verbs and adjectives (動詞/形容詞 tagged 非自立 or
 *   接尾): いる, しまう, ちゃう, くれる, せる, られる, ほしい ...
 * - the conjunctive particles て, で, ば, ちゃ, じゃ.
 *
 * So 言い聞かせた, 開けなかった, 開けている, 行って, 行けば, 読んでしまった,
 * 食べたくなかった and 高かった are one word each, saved under the stem's
 * dictionary form (言い聞かせる, 開ける, 行く ...). A run may hold one
 * dependent verb: at the second one a new word starts, which takes its own run
 * by the same rule, so 持って行ってあげてしまいたくなかった is 持って行って +
 * あげてしまいたくなかった rather than one word the length of a clause.
 *
 * Not joined: other conjunctive particles (が, から, けど, ながら), nouns
 * before or after (勉強 + して, 開ける + こと), and the copula after a noun
 * (学生 + だった). An auxiliary or dependent verb with nothing to attach to
 * starts a word of its own (だった, でしょう). Everything else is one token
 * per piece. Symbols and punctuation, and pieces without a letter (digits,
 * spaces), are not words; a piece the dictionary does not know is a word if
 * it has a letter, whatever lindera guessed its class to be.
 */
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import type { LoadedAnalyser } from './index';
import { download } from './download';
import { field, place, readPieces, type LinderaPiece, type LinderaTokenizer, type Placed } from './lindera';

export type { LinderaPiece, LinderaTokenizer };
import wasmUrl from 'lindera-wasm-ipadic-web/lindera_wasm_bg.wasm?url';

const CONJUNCTIVE = new Set(['て', 'で', 'ば', 'ちゃ', 'じゃ']);

function startsRun(piece: LinderaPiece): boolean {
  const pos = field(piece, 0);
  return !piece.is_unknown && (pos === '動詞' || pos === '形容詞' || pos === '助動詞');
}

function isDependentVerb(piece: LinderaPiece): boolean {
  return field(piece, 0) === '動詞' && field(piece, 1) === '非自立';
}

function inflects(piece: LinderaPiece): boolean {
  if (piece.is_unknown) return false;
  const pos = field(piece, 0);
  const sub = field(piece, 1);
  if (pos === '助動詞') return true;
  if (pos === '動詞' || pos === '形容詞') return sub === '非自立' || sub === '接尾';
  return pos === '助詞' && sub === '接続助詞' && CONJUNCTIVE.has(piece.surface);
}

function isWordPiece(piece: LinderaPiece): boolean {
  if (!/\p{L}/u.test(piece.surface)) return false;
  if (piece.is_unknown) return true;
  return field(piece, 0) !== '記号' || field(piece, 1) === 'アルファベット';
}

/** Katakana to hiragana; the long-vowel mark and other characters stay. */
function toHiragana(katakana: string): string {
  return katakana.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** The pieces' readings joined, in hiragana; undefined when one has none or it would repeat the printed text. */
function readingOf(pieces: readonly LinderaPiece[], text: string): string | undefined {
  let reading = '';
  for (const piece of pieces) {
    const part = piece.is_unknown ? undefined : field(piece, 7);
    if (!part) return undefined;
    reading += part;
  }
  reading = toHiragana(reading);
  return reading === text ? undefined : reading;
}

function wordToken(text: string, pieces: readonly LinderaPiece[]): Token {
  const head = pieces[0]!;
  const lemma = (!head.is_unknown && field(head, 6)) || text;
  const token: Token = { text, isWord: true, lemma: normalizeWord(lemma, 'ja') };
  const reading = readingOf(pieces, text);
  if (reading) token.reading = reading;
  return token;
}

/**
 * Turn lindera's pieces for a text into tokens that cover the text exactly,
 * joining each verb or adjective with what inflects it (see the rule at the
 * top of this file). Text that no piece covers becomes non-word tokens.
 */
export function japaneseTokens(text: string, pieces: readonly LinderaPiece[]): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  let run: Placed[] = [];
  let dependents = 0;

  const flushRun = () => {
    if (run.length === 0) return;
    const start = run[0]!.start;
    const end = run[run.length - 1]!.end;
    tokens.push(wordToken(text.slice(start, end), run.map((p) => p.piece)));
    run = [];
  };

  for (const placed of place(text, pieces)) {
    const { piece } = placed;
    const contiguous = placed.start === position;
    const joins = run.length > 0 && contiguous && inflects(piece) && !(isDependentVerb(piece) && dependents >= 1);
    if (joins) {
      run.push(placed);
      if (isDependentVerb(piece)) dependents++;
      position = placed.end;
      continue;
    }
    flushRun();
    if (placed.start > position) tokens.push({ text: text.slice(position, placed.start), isWord: false });
    const pieceText = text.slice(placed.start, placed.end);
    if (startsRun(piece)) {
      run = [placed];
      dependents = 0;
    } else if (isWordPiece(piece)) {
      tokens.push(wordToken(pieceText, [piece]));
    } else {
      tokens.push({ text: pieceText, isWord: false });
    }
    position = placed.end;
  }
  flushRun();
  if (position < text.length) tokens.push({ text: text.slice(position), isWord: false });
  return tokens;
}

/** An analyser over a lindera tokenizer. Each call frees lindera's token objects once read. */
export function japaneseAnalyser(tokenizer: LinderaTokenizer): Analyser {
  return {
    tokenize(text) {
      return japaneseTokens(text, readPieces(tokenizer, text));
    },
  };
}

/** Download the dictionary (reporting progress), start lindera with it, and return the analyser. */
export async function loadJapanese(onProgress: (fraction: number) => void): Promise<LoadedAnalyser> {
  const bytes = await download(wasmUrl, onProgress);
  const lindera = await import('lindera-wasm-ipadic-web');
  await lindera.default({ module_or_path: bytes });
  const builder = new lindera.TokenizerBuilder();
  builder.setDictionary('embedded://ipadic');
  builder.setMode('normal');
  // build() consumes the builder, so only the tokenizer needs freeing.
  const tokenizer = builder.build();
  return { analyser: japaneseAnalyser(tokenizer), release: () => tokenizer.free() };
}
