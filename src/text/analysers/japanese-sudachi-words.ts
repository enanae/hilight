/**
 * Japanese words from Sudachi (SudachiDict, split mode B), which tags its
 * pieces with UniDic's parts of speech. It follows the same rules as the
 * IPADIC adapter (japanese.ts), restated for UniDic's tags, so that a reader
 * sees the same kind of word whichever Japanese language pack is in use.
 *
 * An inflected verb or adjective is one word with what inflects it, saved
 * under the stem's dictionary form: 言い聞かせた, 開けなかった, 行けば,
 * 読んでしまった and 食べたくなかった are one word each. The pieces that
 * inflect a stem are:
 *
 * - auxiliaries (助動詞): た, ない, たい, ます, です, てる ...
 * - the conjunctive particles て, で, ば, ちゃ, じゃ;
 * - suffixes that make a verb or adjective (接尾辞 動詞的 / 形容詞的: がる);
 * - a verb or adjective that UniDic tags 非自立可能 ("can be dependent": いる,
 *   しまう, くれる, ない), but only right after て or で, or (ない, ほしい) right
 *   after a continuative of an adjective or auxiliary (たく + なかった). UniDic
 *   gives the same tag to 行く and 見る when they stand alone, so the tag on
 *   its own does not make a piece part of the word before it.
 *
 * A run may hold one such dependent verb: at the second one a new word
 * starts (持って行って + あげてしまいたくなかった), as in the IPADIC adapter.
 *
 * Compound verbs the dictionary has as one entry stay one piece (Sudachi
 * keeps 振りかえる, 見なおす, 言い聞かせる whole). Where it splits one, a verb
 * in its continuative is joined with a following verb that is tagged
 * 非自立可能 (泣き + 出す) or starts with kana (歩き + まわる), and a noun made
 * of a kanji and one i- or e-row kana with a following verb in kana (振り +
 * かえる). The compound is saved under its first half as printed plus the
 * second half's dictionary form, with both halves as parts to look up. A verb
 * in kanji not tagged 非自立可能 starts a word of its own (振り + 走り出した),
 * and so do the contractions and endings in NOT_SECOND_HALF.
 *
 * Sudachi cuts some words that IPADIC and learners' dictionaries keep whole
 * into their grammar pieces: だから is だ + から, けれども is けれど + も,
 * おばさん is おば + さん. Those listed in JOINED are put back together (see
 * there), so that a reader can mark them as words.
 *
 * A number in kanji takes the next number and one counter (二三人). Particles,
 * and an auxiliary that starts a word of its own (だった, でしょう), are
 * grammar, not vocabulary. Symbols, punctuation, spaces and pieces without a
 * letter are not words.
 */
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import { withDrawnDashes } from './japanese-dashes';
import { withSensesInPlace } from './japanese-suffixes';
import { japaneseWordClass } from './japanese-word-class';
import { hasKanji } from '../furigana';

/** One piece of Sudachi's output, with UniDic's tags. */
export interface SudachiPiece {
  surface: string;
  /** Part of speech in UniDic's six columns: four levels, conjugation type, conjugation form. '*' when empty. */
  pos: readonly string[];
  /** The dictionary form as printed (見なおす). */
  base: string;
  /** The reading of the piece as printed, in katakana; '' when unknown. */
  reading: string;
  /** Not in the dictionary. */
  isUnknown: boolean;
  /** Where the piece starts and ends in the text, as string indices. */
  start: number;
  end: number;
}

/** UTF-8 byte offsets, as Sudachi gives them, to string indices, as the page counts. */
export function stringIndices(text: string): (byte: number) => number {
  const byIndex: number[] = [];
  let byte = 0;
  for (let index = 0; index < text.length; index++) {
    const code = text.codePointAt(index)!;
    byIndex[byte] = index;
    byte += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (code > 0xffff) index++;
  }
  byIndex[byte] = text.length;
  return (at) => byIndex[at] ?? -1;
}

/** One of Sudachi's morphemes as Sudachi gives it (it gives more, which is not read), its place counted in UTF-8 bytes. */
export interface SudachiAnswer {
  surface: string;
  poses: string[];
  dictionary_form: string;
  reading_form: string;
  oov: boolean;
  begin: number;
  end: number;
}

/**
 * Only what the page reads of each morpheme, so that the worker's reply stays small. When this changes,
 * SUDACHI_SPLITS_VERSION goes up (src/stored-versions.ts), so that books are split afresh.
 */
export function sudachiPieces(tokenize: (text: string) => SudachiAnswer[], text: string): SudachiPiece[] {
  const indexOf = stringIndices(text);
  return tokenize(withDrawnDashes(text)).map((m) => ({
    surface: m.surface,
    pos: m.poses,
    base: m.dictionary_form,
    reading: m.reading_form,
    isUnknown: m.oov,
    start: indexOf(m.begin),
    end: indexOf(m.end),
  }));
}

/** What the adapter needs of an analyser: the text's pieces. */
export interface SudachiTagger {
  pieces(text: string): SudachiPiece[];
}

type Joined = { kind: 'conjunction' | 'particle' | 'word'; pieces: string[] };

/**
 * Words Sudachi cuts into pieces that a learner looks up whole, each with the
 * pieces Sudachi gives it (checked on SudachiDict core, December 2026):
 *
 * - conjunctions, joined only at the start of a clause (after punctuation,
 *   a space or the start of the text), where they are vocabulary; elsewhere
 *   だ + から is "because it is" and stays two grammar words;
 * - particles made of several pieces (という, として, について), joined
 *   anywhere and grammar, as IPADIC has them;
 * - a few everyday words, joined anywhere and vocabulary.
 */
const JOINED: readonly Joined[] = [
  ...[
    ['だ', 'から'], ['だ', 'って'], ['です', 'から'], ['それ', 'から'], ['それ', 'で'], ['それ', 'なら'], ['それ', 'で', 'も'],
    ['そう', 'し', 'て'], ['そう', 'し', 'たら'], ['そう', 'する', 'と'], ['する', 'と'], ['けれど', 'も'], ['ところ', 'が'],
    ['そこ', 'で'], ['で', 'も'],
  ].map((pieces): Joined => ({ kind: 'conjunction', pieces })),
  ...[
    ['と', 'いう'], ['と', 'いっ', 'た'], ['と', 'し', 'て'], ['と', 'か'], ['に', 'つい', 'て'], ['に', '対し', 'て'], ['に', '対する'],
    ['に', 'よっ', 'て'], ['に', 'よる'], ['と', '共', 'に'], ['と', 'とも', 'に'], ['けれど', 'も'], ['だ', 'って'],
    ['の', 'で'], ['の', 'に'], ['か', 'も'], ['なん', 'て'],
  ].map((pieces): Joined => ({ kind: 'particle', pieces })),
  ...[
    ['おば', 'さん'], ['おじ', 'さん'], ['ごめん', 'なさい'], ['どう', 'に', 'か'], ['未だ', 'に'], ['あまり', 'に'], ['本当', 'に'],
    ['同時', 'に'], ['次第', 'に'], ['それ', 'ほど'], ['間', 'も', 'なく'],
    ['ばあ', 'ちゃん'], ['じい', 'ちゃん'], ['ばあ', 'さん'], ['じい', 'さん'],
    // A pronoun with the plural ら, which Sudachi gives as a suffix of its own (私たち it keeps whole).
    ['彼', 'ら'], ['彼女', 'ら'], ['僕', 'ら'], ['俺', 'ら'], ['これ', 'ら'], ['それ', 'ら'], ['あれ', 'ら'],
  ].map((pieces): Joined => ({ kind: 'word', pieces })),
  // Longest first: それでも before それで.
].sort((a, b) => b.pieces.length - a.pieces.length);

/** The part of speech a joined word is given: a conjunction or a word is vocabulary, a particle is grammar. */
const JOINED_POS: Record<Joined['kind'], readonly string[]> = {
  conjunction: ['接続詞', '*', '*', '*', '*', '*'],
  particle: ['助詞', '*', '*', '*', '*', '*'],
  word: ['名詞', '普通名詞', '一般', '*', '*', '*'],
};

/** Whether the pieces from `at` on are `surfaces`, touching each other. */
function matchesAt(pieces: readonly SudachiPiece[], at: number, surfaces: readonly string[]): boolean {
  return surfaces.every((surface, i) => {
    const piece = pieces[at + i];
    return piece !== undefined && piece.surface === surface && (i === 0 || piece.start === pieces[at + i - 1]!.end);
  });
}

/** The pieces with each word of JOINED found among them made into one piece. */
function joinListed(text: string, pieces: readonly SudachiPiece[]): SudachiPiece[] {
  const out: SudachiPiece[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const first = pieces[i]!;
    const clauseStart = first.start === 0 || !/\p{L}/u.test(text[first.start - 1]!);
    const found = JOINED.find(({ kind, pieces: surfaces }) => (kind !== 'conjunction' || clauseStart) && matchesAt(pieces, i, surfaces));
    if (!found) {
      out.push(first);
      continue;
    }
    const parts = pieces.slice(i, i + found.pieces.length);
    const surface = found.pieces.join('');
    out.push({
      surface,
      pos: JOINED_POS[found.kind],
      base: surface,
      reading: parts.every((part) => part.reading) ? parts.map((part) => part.reading).join('') : '',
      isUnknown: false,
      start: first.start,
      end: parts[parts.length - 1]!.end,
    });
    i += found.pieces.length - 1;
  }
  return out;
}

const CONJUNCTIVE = new Set(['て', 'で', 'ば', 'ちゃ', 'じゃ']);
/** After a continuative of an adjective or auxiliary: ない and ほしい inflect it (食べたくなかった, 高くない). */
const AFTER_ADJECTIVE = new Set(['ない', '無い', 'ほしい', '欲しい']);
const TOO = new Set(['すぎる', '過ぎる']);
/**
 * The verbs that act as helpers after て (読んでいる, 読んでしまう): the ones IPADIC tags 非自立. UniDic tags many more
 * verbs 非自立可能 (出す, 抜ける), which after て start a word of their own (従って + 抜ける).
 */
const AFTER_TE = new Set([
  ...['いる', '居る', 'いく', '行く', 'くる', '来る', 'しまう', '仕舞う', 'おく', '置く', 'みる', '見る', 'ある', '有る'],
  ...['あげる', '上げる', 'くれる', '呉れる', 'もらう', '貰う', 'やる', 'くださる', '下さる', 'いただく', '頂く', 'おる'],
  ...['みせる', '見せる', 'ちゃう', 'じゃう', 'ほしい', '欲しい', 'いらっしゃる', 'さしあげる', '差し上げる'],
]);
/** Verbs after a continuative that are not the second half of a compound (see japanese.ts). */
const NOT_SECOND_HALF = new Set([
  ...['てる', 'とく', 'どく', 'とる', 'おる', 'ちまう', 'ちゃう', 'じまう'],
  ...['なさる', 'くださる', 'できる', '出来る', '申し上げる', 'いたす', '致す', 'なる', 'いる', '居る', 'ある', '有る', 'く', 'する'],
]);
const CONTINUATIVE_NOUN = /\p{Script=Han}[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ]$/u;
const PARTICLE_START = /^[のをがにはでとも]/u;
const KANA_START = /^[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const MARKS_ONLY = /^[ー―‐－]+$/u;

const tag = (piece: SudachiPiece, level: number) => (piece.isUnknown ? undefined : piece.pos[level]);
const isVerb = (piece: SudachiPiece) => tag(piece, 0) === '動詞';
const isConjunctive = (piece: SudachiPiece) => tag(piece, 0) === '助詞' && tag(piece, 1) === '接続助詞' && CONJUNCTIVE.has(piece.surface);
const isContinuative = (piece: SudachiPiece) => tag(piece, 5)?.startsWith('連用形') === true;
const canBeDependent = (piece: SudachiPiece) => (isVerb(piece) || tag(piece, 0) === '形容詞') && tag(piece, 1) === '非自立可能';

/** A number in kanji. Sudachi reads numbers with a plugin and marks them unknown, so the tag is read either way. */
function isNumeral(piece: SudachiPiece): boolean {
  return piece.pos[0] === '名詞' && piece.pos[1] === '数詞' && /\p{Script=Han}/u.test(piece.surface);
}

/** What counts after a number: a counter suffix (一つ, 四分) or a noun that can be a counter (二三段). */
function isCounter(piece: SudachiPiece): boolean {
  return (tag(piece, 0) === '接尾辞' && tag(piece, 1) === '名詞的') || (tag(piece, 0) === '名詞' && tag(piece, 2) === '助数詞可能');
}

function isContinuativeNoun(piece: SudachiPiece): boolean {
  return tag(piece, 0) === '名詞' && tag(piece, 1) === '普通名詞' && CONTINUATIVE_NOUN.test(piece.surface);
}

function startsRun(piece: SudachiPiece): boolean {
  const pos = tag(piece, 0);
  return pos === '動詞' || pos === '形容詞' || pos === '助動詞' || isContinuativeNoun(piece) || isNumeral(piece);
}

/** Whether `second`, right after `first`, is the second half of a compound verb that the dictionary split. */
function joinsCompound(first: SudachiPiece, second: SudachiPiece): boolean {
  if (!isVerb(second) || tag(second, 4)?.startsWith('サ行変格') || NOT_SECOND_HALF.has(second.base)) return false;
  const kana = KANA_START.test(second.surface);
  if (isVerb(first) && tag(first, 5) === '連用形-一般') return tag(second, 1) === '非自立可能' || kana;
  return isContinuativeNoun(first) && kana && !PARTICLE_START.test(second.surface);
}

/** Whether `piece` inflects the word whose last piece so far is `previous`. */
function inflects(previous: SudachiPiece, piece: SudachiPiece): boolean {
  const pos = tag(piece, 0);
  if (pos === '助動詞' || isConjunctive(piece)) return true;
  if (pos === '接尾辞') return tag(piece, 1) === '動詞的' || tag(piece, 1) === '形容詞的';
  if (!canBeDependent(piece)) return false;
  // 短すぎた, 食べすぎる: すぎる after an adjective's stem or a verb's continuative.
  if (TOO.has(piece.base)) return tag(previous, 5)?.startsWith('語幹') === true || (isVerb(previous) && isContinuative(previous));
  // である, the written copula, as IPADIC has it.
  if (piece.base === 'ある' && tag(previous, 0) === '助動詞' && previous.surface === 'で') return true;
  if (isConjunctive(previous)) return (previous.surface === 'て' || previous.surface === 'で') && AFTER_TE.has(piece.base);
  const adjectival = tag(previous, 0) === '形容詞' || tag(previous, 0) === '助動詞';
  return adjectival && isContinuative(previous) && AFTER_ADJECTIVE.has(piece.base);
}

function isGrammarPiece(piece: SudachiPiece): boolean {
  const pos = tag(piece, 0);
  return pos === '助詞' || pos === '助動詞';
}

function isWordPiece(piece: SudachiPiece): boolean {
  if (!/\p{L}/u.test(piece.surface) || MARKS_ONLY.test(piece.surface)) return false;
  const pos = tag(piece, 0);
  return pos !== '補助記号' && pos !== '空白';
}

function toHiragana(katakana: string): string {
  return katakana.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

function readingOf(pieces: readonly SudachiPiece[], text: string): string | undefined {
  // Only kanji need a reading: a word in kana is read as printed (see furigana.ts).
  if (!hasKanji(text)) return undefined;
  if (pieces.some((piece) => piece.isUnknown || !piece.reading)) return undefined;
  const reading = toHiragana(pieces.map((piece) => piece.reading).join(''));
  return reading === text ? undefined : reading;
}

/** The dictionary form; one verb is given as 感じる in one sentence and 感ずる in the next: it is 感じる, unless printed 感ずる. */
function baseOf(piece: SudachiPiece): string {
  if (piece.isUnknown || !piece.base || piece.base === '*') return piece.surface;
  const stem = piece.base.slice(0, -2);
  return piece.base.endsWith('ずる') && piece.surface.startsWith(`${stem}じ`) ? `${stem}じる` : piece.base;
}

function wordToken(text: string, pieces: readonly SudachiPiece[]): Token {
  const head = pieces[0]!;
  const second = pieces[1];
  const compound = second !== undefined && joinsCompound(head, second);
  const counted = pieces.length > 1 && isNumeral(head);
  // ように, みたいに: the copula's に standing alone is saved as printed, as IPADIC has it (a particle に).
  const printed = counted || (pieces.length === 1 && tag(head, 0) === '助動詞' && head.surface === 'に');
  const lemma = compound ? head.surface + baseOf(second) : printed ? text : baseOf(head);
  const token: Token = { text, isWord: true, lemma: normalizeWord(lemma, 'ja') };
  const reading = readingOf(pieces, text);
  if (reading) token.reading = reading;
  if (compound) token.parts = [baseOf(head), baseOf(second)];
  if (counted) token.parts = pieces.map((piece) => piece.surface);
  if (isGrammarPiece(head)) token.isGrammar = true;
  const wordClass = counted ? undefined : japaneseWordClass(tag(head, 0), tag(head, 1));
  if (wordClass) token.wordClass = wordClass;
  return token;
}

/** Turn the pieces of a text into tokens that cover the text exactly (see the rules at the top of this file). */
/**
 * Sudachi can take a reading printed in brackets after a word (干魚（ほしうお）) into the word's piece. The word
 * ends before the bracket, and the reading is left as a gap, as the app treats printed readings.
 */
const PRINTED_READING = /[（(][\p{Script=Hiragana}\p{Script=Katakana}ー]+[）)]/u;
function withoutReading(piece: SudachiPiece): SudachiPiece {
  const at = piece.surface.search(PRINTED_READING);
  if (at <= 0) return piece;
  return { ...piece, surface: piece.surface.slice(0, at), end: piece.start + at };
}

export function sudachiTokens(text: string, allPieces: readonly SudachiPiece[]): Token[] {
  const pieces = joinListed(text, allPieces.map(withoutReading));
  const tokens: Token[] = [];
  let position = 0;
  let run: SudachiPiece[] = [];
  let dependents = 0;

  const flushRun = () => {
    if (run.length === 0) return;
    tokens.push(wordToken(text.slice(run[0]!.start, run[run.length - 1]!.end), run));
    run = [];
  };

  for (const piece of pieces) {
    if (piece.start < position || piece.end <= piece.start || piece.end > text.length) continue;
    const contiguous = piece.start === position;
    const head = run[0];
    const last = run[run.length - 1];
    const compound = run.length === 1 && contiguous && joinsCompound(head!, piece);
    const nounOnly = head !== undefined && (tag(head, 0) === '名詞');
    const dependent = canBeDependent(piece) && !compound;
    const joins =
      compound ||
      (last !== undefined && !nounOnly && contiguous && inflects(last, piece) && !(dependent && isVerb(piece) && dependents >= 1)) ||
      (head !== undefined && isNumeral(head) && contiguous && run.every(isNumeral) && (isNumeral(piece) || isCounter(piece)));
    if (joins) {
      run.push(piece);
      if (dependent && isVerb(piece)) dependents++;
      position = piece.end;
      continue;
    }
    flushRun();
    if (piece.start > position) tokens.push({ text: text.slice(position, piece.start), isWord: false });
    const pieceText = text.slice(piece.start, piece.end);
    if ((!piece.isUnknown || isNumeral(piece)) && startsRun(piece)) {
      run = [piece];
      dependents = 0;
    } else if (isWordPiece(piece)) {
      tokens.push(wordToken(pieceText, [piece]));
    } else {
      tokens.push({ text: pieceText, isWord: false });
    }
    position = piece.end;
  }
  flushRun();
  if (position < text.length) tokens.push({ text: text.slice(position), isWord: false });
  return withSensesInPlace(tokens);
}

/** A synchronous analyser over Sudachi in the same thread (for tests; the app runs Sudachi in a worker). */
export function sudachiAnalyser(tagger: SudachiTagger): Analyser {
  return { tokenize: (text) => sudachiTokens(text, tagger.pieces(text)) };
}
