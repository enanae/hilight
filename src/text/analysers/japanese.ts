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
 * IPADIC has most compound verbs written in kanji as one entry (取り出す,
 * 思い出す, 走り去る), but cuts others into two verbs (見 + なおし + た, 泣き +
 * 出し + た), and a few written partly in kana into a noun and a verb (振り +
 * かえっ + た). These are joined into one compound, saved under the first half
 * as printed plus the second half's dictionary form: 見なおした is 見なおす,
 * with the parts 見る and なおす to look up when the dictionary has no
 * 見なおす. Two pieces are joined when, with no gap between them:
 *
 * - a verb in its continuative form (連用形) is followed by a verb that IPADIC
 *   tags 非自立, its mark for a verb used as a second half (泣き + 出す, 眠り +
 *   続ける, 考え + なおす), or by a verb that starts with kana (歩き + まわる);
 * - a noun of that shape (a kanji and one i- or e-row kana) is followed by a
 *   verb that starts with kana (振り + かえる, 切り + ぬける).
 *
 * A following verb tagged 自立 that starts with a kanji is a word of its own,
 * since IPADIC would have had the compound as one entry: 休み取った (a dropped
 * を), 祭り行こう, 終わり飲みに行く and 振り走り出した (two clauses) stay two
 * words. This loses the compounds IPADIC lacks whose second half is such a
 * verb: 跳び上がる and 押し殺す are read as 跳ぶ + 上がる and 押す + 殺す, two
 * real words, which is better for a learner than saving an invented verb such
 * as 休み取る. A dropped particle before a verb in kana still joins
 * (笑いこらえた is 笑いこらえる). The second half does not count as the run's
 * dependent verb, so 見なおしていた is one word. Not compounds: a verb after a
 * comma (食べ、飲んだ), the contractions てる, とく, とる, ちまう (見てる is
 * 見る), polite and humble endings (読みなさい, お会いできる), and なる, いる,
 * ある.
 *
 * Not joined: other conjunctive particles (が, から, けど, ながら), nouns
 * before or after (勉強 + して, 開ける + こと), and the copula after a noun
 * (学生 + だった). An auxiliary or dependent verb with nothing to attach to
 * starts a word of its own (だった, でしょう). Everything else is one token
 * per piece. Symbols and punctuation, and pieces without a letter (digits,
 * spaces), are not words; a piece the dictionary does not know is a word if
 * it has a letter, whatever lindera guessed its class to be.
 *
 * Grammar words are words but not vocabulary (Token.isGrammar): particles
 * (は, が, を, の, から, ながら, という), an auxiliary that starts a word of its
 * own (だ, だった, です, でしょう, な), and the nouns の and ん (来たのです,
 * 知らないんだ). Conjunctions (しかし), この and その, interjections (ああ),
 * pronouns (彼, それ) and nouns such as こと, もの and ところ stay vocabulary,
 * since a learner looks them up and learns them.
 */
import { isEndingVerb, japaneseEndings } from './japanese-endings';
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import { withDrawnDashes } from './japanese-dashes';
import { keepIdioms } from './japanese-idioms';
import { keepKanaWords } from './japanese-kana-words';
import { mendMisreadings } from './japanese-misreadings';
import { withSensesInPlace } from './japanese-suffixes';
import { japaneseWordClass } from './japanese-word-class';
import { hasKanji } from '../furigana';
import { field, place, readPieces, type LinderaPiece, type LinderaTokenizer, type Placed } from './lindera';

export type { LinderaPiece, LinderaTokenizer };

const CONJUNCTIVE = new Set(['て', 'で', 'ば', 'ちゃ', 'じゃ']);
/** The nominaliser の and the explanatory ん (名詞-非自立); こと, もの, ところ stay vocabulary. */
const GRAMMAR_NOUNS = new Set(['の', 'ん']);
/**
 * Verbs after a continuative that are not the second half of a compound:
 * contractions of て + a dependent verb (見てる, しとく, 変えちまう, Hagrid's
 * しとる), polite and humble endings (読みなさい, お試しください, お会いできる,
 * お喜び申し上げます), なる, いる and ある (鼻持ちならない), and the small っ
 * that IPADIC sometimes reads as a verb く (行けっ).
 */
const NOT_SECOND_HALF = new Set([
  ...['てる', 'とく', 'どく', 'とる', 'おる', 'ちまう', 'ちゃう', 'じまう'],
  ...['なさる', 'くださる', 'できる', '申し上げる', 'いたす', '致す', 'なる', 'いる', 'ある', 'く'],
]);
/** A noun that IPADIC made of a verb's continuative: a kanji and one kana of the i or e row (振り, 切り, 考え). */
const CONTINUATIVE_NOUN = /\p{Script=Han}[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ]$/u;
/** After such a noun, a "verb" that starts with a particle is usually the particle misread (通り + のむこう). */
const PARTICLE_START = /^[のをがにはでとも]/u;
const KANA_START = /^[\p{Script=Hiragana}\p{Script=Katakana}]/u;

function startsRun(piece: LinderaPiece): boolean {
  const pos = field(piece, 0);
  return (!piece.is_unknown && (pos === '動詞' || pos === '形容詞' || pos === '助動詞' || isContinuativeNoun(piece) || isNumeral(piece) || pos === '連体詞')) || takesSuffix(piece) || isHonorificPrefix(piece);
}

/**
 * A prefix before a noun (IPADIC's 接頭詞-名詞接続) is one word with it, as a dictionary has it: the polite お and ご
 * (お婆ちゃん, お姉さん, ご案内, お元気), and 不, 再, 小, 真っ (不機嫌, 再確認, 小枝, 真っ二つ). IPADIC has the
 * common ones whole (お母さん, お茶, ご飯) and splits the rest (お + 婆ちゃん), so a reader met a lone お. A person's
 * suffix after the prefixed noun belongs to it too (お + 爺 + ちゃん, お + 客 + さん); 田中さん, with no prefix, stays
 * two words. Such a word keeps its pieces as parts, to look up when the dictionary has no entry for the whole.
 */
function isHonorificPrefix(piece: LinderaPiece): boolean {
  return !piece.is_unknown && field(piece, 0) === '接頭詞' && field(piece, 1) === '名詞接続';
}

const PREFIXED_NOUN = new Set(['一般', 'サ変接続', '形容動詞語幹']);

/** Whether `piece` continues a run that a prefix started: its noun, then a person's suffix (ちゃん, さん). */
function continuesPrefixed(run: readonly Placed[], piece: LinderaPiece): boolean {
  if (run.length === 0 || !isHonorificPrefix(run[0]!.piece) || piece.is_unknown || field(piece, 0) !== '名詞') return false;
  if (run.length === 1) return PREFIXED_NOUN.has(field(piece, 1) ?? '');
  return run.length === 2 && field(piece, 1) === '接尾' && field(piece, 2) === '人名';
}

/** An adnominal with its kana ending, which IPADIC reads as the classical り: 或る (或 + る), 然る. */
function endsAdnominal(run: readonly Placed[], piece: LinderaPiece): boolean {
  return run.length === 1 && field(run[0]!.piece, 0) === '連体詞' && !piece.is_unknown && field(piece, 0) === '助動詞' && field(piece, 6) === 'り';
}

/**
 * Suffixes that make a new noun of the noun before them, and are one word with it as a dictionary has it: 引取り手
 * (IPADIC: 引 + 取り + 手), 見張り番, 受取り人, 申込み書. IPADIC tags them 名詞-接尾-一般. Not the plural and
 * polite endings (子供たち, 田中さん), which are the noun itself, nor names' and places' suffixes (tagged otherwise).
 * A word so joined keeps its pieces as parts, to look up when the dictionary has no entry for the whole.
 */
const NOT_NOUN_SUFFIX = new Set(['たち', '達', 'ら', '等', 'ども', '共', 'がた', '方', 'さん', '様', 'さま', '君', 'くん', 'ちゃん', '氏']);

function isNounSuffix(piece: LinderaPiece): boolean {
  return !piece.is_unknown && field(piece, 0) === '名詞' && field(piece, 1) === '接尾' && field(piece, 2) === '一般' && !NOT_NOUN_SUFFIX.has(piece.surface);
}

/**
 * A noun that a suffix may follow (see isNounSuffix): a common noun, also one IPADIC does not know (the 引 of 引取り手),
 * not a pronoun, a number or a grammar noun.
 */
function takesSuffix(piece: LinderaPiece): boolean {
  const sub = field(piece, 1);
  return field(piece, 0) === '名詞' && (sub === '一般' || sub === 'サ変接続') && !isContinuativeNoun(piece) && /\p{L}/u.test(piece.surface);
}

/** A first piece a suffix may join: a noun, or a verb in its continuative form (受取り + 人, 申込み + 書). */
function suffixHead(piece: LinderaPiece): boolean {
  if (field(piece, 0) === '名詞') return !isNumeral(piece);
  return field(piece, 0) === '動詞' && field(piece, 1) === '自立' && field(piece, 5) === '連用形';
}

/** Whether every piece of a run after its first is a suffix that a noun took: 引 + 取り + 手. */
function isSuffixed(pieces: readonly LinderaPiece[]): boolean {
  return pieces.length > 1 && suffixHead(pieces[0]!) && pieces.slice(1).every(isNounSuffix);
}

/** A number written in kanji (一, 二, 三十): IPADIC's 名詞-数. */
function isNumeral(piece: LinderaPiece): boolean {
  return !piece.is_unknown && field(piece, 0) === '名詞' && field(piece, 1) === '数' && /\p{Script=Han}/u.test(piece.surface);
}

/**
 * A run of numerals takes the next numeral and then one counter (名詞-接尾-助数詞): 一人, 二三人 and 一匹 are one
 * word each, as a reader sees them, not a number and a 人 to look up on its own.
 */
function countsWith(run: readonly Placed[], piece: LinderaPiece): boolean {
  if (!run.every((placed) => isNumeral(placed.piece))) return false;
  return isNumeral(piece) || (!piece.is_unknown && field(piece, 0) === '名詞' && field(piece, 1) === '接尾' && field(piece, 2) === '助数詞');
}

function isContinuativeNoun(piece: LinderaPiece): boolean {
  return !piece.is_unknown && field(piece, 0) === '名詞' && field(piece, 1) === '一般' && CONTINUATIVE_NOUN.test(piece.surface);
}

/** Whether `second`, right after `first`, is the second half of a compound verb (見 + なおし, 振り + かえっ). */
function joinsCompound(first: LinderaPiece, second: LinderaPiece): boolean {
  if (second.is_unknown || field(second, 0) !== '動詞') return false;
  const sub = field(second, 1);
  if (sub !== '自立' && sub !== '非自立') return false;
  if (field(second, 4)?.startsWith('サ変') || NOT_SECOND_HALF.has(field(second, 6) ?? '')) return false;
  // A second half in kanji tagged 自立 is a word of its own (休み + 取っ, 振り + 走り出し): IPADIC has most kanji compounds as one entry.
  const kana = KANA_START.test(second.surface);
  const continuative = field(first, 0) === '動詞' && field(first, 1) === '自立' && field(first, 5) === '連用形';
  if (continuative) return sub === '非自立' || kana;
  return isContinuativeNoun(first) && kana && !PARTICLE_START.test(second.surface);
}

/** Particles, an auxiliary standing as its own word, and the grammar nouns: not vocabulary. */
function isGrammarPiece(piece: LinderaPiece): boolean {
  if (piece.is_unknown) return false;
  const pos = field(piece, 0);
  if (pos === '助詞' || pos === '助動詞') return true;
  return pos === '名詞' && field(piece, 1) === '非自立' && GRAMMAR_NOUNS.has(field(piece, 6) ?? '');
}

/**
 * Whether a run ends in the conditional ば (行けば, 行かなければ): what follows it is the next clause, not an ending of
 * the verb. 行かなければならない is 行かなければ + ならない, the grammar pattern 〜なければならない ("must") around 行く,
 * as 行かなきゃ + ならない already was (grammar-patterns.ts).
 */
function endsCondition(run: readonly Placed[]): boolean {
  const last = run.at(-1)!.piece;
  return field(last, 0) === '助詞' && field(last, 1) === '接続助詞' && last.surface === 'ば';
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

/** A dash drawn with the long-vowel mark (ーー), as some books print one: not a word. */
const MARKS_ONLY = /^[ー―‐－]+$/u;

function isWordPiece(piece: LinderaPiece): boolean {
  if (!/\p{L}/u.test(piece.surface) || MARKS_ONLY.test(piece.surface)) return false;
  if (piece.is_unknown) return true;
  return field(piece, 0) !== '記号' || field(piece, 1) === 'アルファベット';
}

/** Katakana to hiragana; the long-vowel mark and other characters stay. */
function toHiragana(katakana: string): string {
  return katakana.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** The pieces' readings joined, in hiragana; undefined when one has none or it would repeat the printed text. */
function readingOf(pieces: readonly LinderaPiece[], text: string): string | undefined {
  // Only kanji need a reading: a word in kana is read as printed (see furigana.ts).
  if (!hasKanji(text)) return undefined;
  let reading = '';
  for (const piece of pieces) {
    const part = piece.is_unknown ? undefined : field(piece, 7);
    if (!part) return undefined;
    reading += part;
  }
  reading = toHiragana(reading);
  return reading === text ? undefined : reading;
}

/** A number with its counter read whole, not as its parts say: 一人 is ひとり, not いちにん. */
const WHOLE_NUMBER_READINGS = new Map([
  ['一人', 'ひとり'],
  ['二人', 'ふたり'],
  ['四人', 'よにん'],
]);
/** Counters read past what the rules below cover (一日 is ついたち or いちにち, 二日 ふつか): such a word is given no reading. */
const IRREGULAR_COUNTERS = new Set(['日']);
/** A number's last sound that becomes a small っ before some sounds (一本 いっぽん), and the sounds it does so before. */
const DOUBLING: [ending: string, before: RegExp][] = [
  ['いち', /^[かきくけこさしすせそたちつてとはひふへほ]/u],
  ['はち', /^[かきくけこさしすせそたちつてとはひふへほ]/u],
  ['じゅう', /^[かきくけこさしすせそたちつてとはひふへほ]/u],
  ['ろく', /^[かきくけこはひふへほ]/u],
  ['ひゃく', /^[かきくけこはひふへほ]/u],
];
/** After a doubled sound, h becomes p: いっ + ほん is いっぽん. */
const H_TO_P: Record<string, string> = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
/** After a number ending in ん (三, 千, 何), the counters and numbers whose first sound changes: 三本 さんぼん, 三分 さんぷん. After 四 (よん) only 分 does: 四本 is よんほん. */
const AFTER_N: Record<string, string> = {
  本: 'ぼん',
  匹: 'びき',
  杯: 'ばい',
  百: 'びゃく',
  千: 'ぜん',
  分: 'ぷん',
  泊: 'ぱく',
  階: 'がい',
  軒: 'げん',
};

/** Two readings of a number and what follows it (a number or its counter) joined with the sound change between them. */
function joinNumberSounds(before: string, piece: LinderaPiece, after: string): string {
  if (before.endsWith('よん')) return before + (piece.surface === '分' ? 'ぷん' : after);
  if (before.endsWith('ん')) return before + (AFTER_N[piece.surface] ?? after);
  for (const [ending, sounds] of DOUBLING) {
    if (!before.endsWith(ending) || !sounds.test(after)) continue;
    const doubled = before.slice(0, -1) + 'っ';
    return doubled + (H_TO_P[after[0]!] ?? after[0]!) + after.slice(1);
  }
  return before + after;
}

/** The reading of a number written in kanji with its counter (一匹 いっぴき, 三本 さんぼん); undefined when it cannot be told. */
function numberReading(pieces: readonly LinderaPiece[], text: string): string | undefined {
  const whole = WHOLE_NUMBER_READINGS.get(text);
  if (whole) return whole;
  if (IRREGULAR_COUNTERS.has(pieces.at(-1)!.surface)) return undefined;
  let reading = '';
  for (const piece of pieces) {
    const part = piece.is_unknown ? undefined : field(piece, 7);
    if (!part) return undefined;
    reading = reading ? joinNumberSounds(reading, piece, toHiragana(part)) : toHiragana(part);
  }
  return reading;
}

/** The kinds of word whose endings the word panel explains. */
const INFLECTS_HEAD = new Set(['動詞', '形容詞']);

function wordToken(text: string, pieces: readonly LinderaPiece[]): Token {
  const head = pieces[0]!;
  const second = pieces[1];
  const compound = second !== undefined && joinsCompound(head, second);
  // A compound's form is its first half as printed and the second half's dictionary form: 見なおした, 見なおす.
  const secondForm = second && (field(second, 6) ?? second.surface);
  // A number with its counter (一人) is saved as printed.
  const counted = pieces.length > 1 && isNumeral(head);
  // A noun with a suffix (引取り手) is saved as printed, with its pieces as parts.
  const prefixed = pieces.length > 1 && isHonorificPrefix(head);
  const suffixed = !compound && (isSuffixed(pieces) || (pieces.length === 2 && field(head, 0) === '連体詞') || prefixed);
  const lemma = compound ? head.surface + secondForm : counted || suffixed ? text : (!head.is_unknown && field(head, 6) !== '*' && field(head, 6)) || text;
  const token: Token = { text, isWord: true, lemma: normalizeWord(lemma, 'ja') };
  const reading = counted ? numberReading(pieces, text) : readingOf(pieces, text);
  if (reading) token.reading = reading;
  if (compound) token.parts = [field(head, 6) ?? head.surface, secondForm!];
  // 二三人 and 四五日 have no entry of their own: the panel then shows each number and the counter.
  if (counted || suffixed) token.parts = pieces.map((piece) => piece.surface);
  if (isGrammarPiece(head)) token.isGrammar = true;
  // What the endings joined to a verb or adjective add (寝ている: -ている "is doing"), for the word panel's row.
  if (!counted && !suffixed && INFLECTS_HEAD.has(field(head, 0) ?? '')) {
    // A second half that works as an ending (受けやすい, し始めた) is explained in the row as well.
    const endings = japaneseEndings(pieces, compound && !isEndingVerb(second!) ? 2 : 1);
    if (endings.length > 0) token.endings = endings;
  }
  // A prefixed word is of its noun's class.
  const classed = prefixed ? pieces[1]! : head;
  const wordClass = counted || classed.is_unknown ? undefined : japaneseWordClass(field(classed, 0), field(classed, 1));
  if (wordClass) token.wordClass = wordClass;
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
    const head = run[0]?.piece;
    // The second half of a compound verb is not a dependent; a noun takes nothing else.
    const compound = run.length === 1 && contiguous && joinsCompound(head!, piece);
    const nounOnly = (run.length === 1 && field(head!, 0) === '名詞') || (run.length > 0 && isNumeral(head!)) || (run.length > 0 && isHonorificPrefix(head!));
    const suffixed = run.length > 0 && contiguous && isNounSuffix(piece) && run.every((p, k) => (k === 0 ? suffixHead(p.piece) : isNounSuffix(p.piece)));
    const joins =
      suffixed ||
      (contiguous && continuesPrefixed(run, piece)) ||
      (contiguous && endsAdnominal(run, piece)) ||
      compound || (run.length > 0 && !nounOnly && contiguous && !endsCondition(run) && inflects(piece) && !(isDependentVerb(piece) && dependents >= 1)) ||
      (run.length > 0 && contiguous && countsWith(run, piece));
    if (joins) {
      run.push(placed);
      if (!compound && isDependentVerb(piece)) dependents++;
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
  return withSensesInPlace(tokens);
}

const HIRAGANA_ONLY = /^\p{Script=Hiragana}+$/u;
/** A noun IPADIC knows, put before text that follows an unknown word, to read it as it stands in the sentence. */
const STAND_IN = '猫';
const CLINGS = /^[ぁぃぅぇぉっゃゅょゎんー]$/u;
const bytesOf = (text: string) => new TextEncoder().encode(text).length;

/** A piece for part of another's text, `from` bytes in: IPADIC's columns for a word it does not know. */
const unknownPiece = (surface: string, byteStart: number, like: LinderaPiece): LinderaPiece => ({
  surface,
  details: like.is_unknown ? like.details : ['名詞', '一般', '*', '*', '*', '*', '*'],
  byte_start: byteStart,
  byte_end: byteStart + bytesOf(surface),
  is_unknown: true,
});

/**
 * The grammar a word IPADIC does not know took into it, split off: IPADIC reads a run of hiragana it does not know as
 * one unknown word, particles and endings included (はらぺこのワニ: ぺこの; ぺこじゃありません). The shortest head of
 * two kana or more whose rest IPADIC reads as known pieces starting with a particle or an auxiliary is the word.
 */
function splitGrammarTail(piece: LinderaPiece, tokenize: (text: string) => LinderaPiece[]): LinderaPiece[] {
  if (!piece.is_unknown || !HIRAGANA_ONLY.test(piece.surface)) return [piece];
  const kana = [...piece.surface];
  for (let k = 2; k < kana.length; k++) {
    // A small kana or ん belongs to the sound before it: ざあっと is one word, not ざあ + っと.
    if (CLINGS.test(kana[k]!)) continue;
    const head = kana.slice(0, k).join('');
    // Read after a noun, as the rest stands after the unknown word: alone, じゃありません starts with the conjunction じゃ.
    const tail = tokenize(STAND_IN + kana.slice(k).join('')).slice(1);
    const first = tail[0];
    if (!first || tail.some((p) => p.is_unknown) || (field(first, 0) !== '助詞' && field(first, 0) !== '助動詞')) continue;
    const at = piece.byte_start + bytesOf(head) - bytesOf(STAND_IN);
    return [unknownPiece(head, piece.byte_start, piece), ...tail.map((p) => ({ ...p, byte_start: p.byte_start + at, byte_end: p.byte_end + at }))];
  }
  return [piece];
}

/**
 * A verb in its 未然形 needs an ending after it (ない, れる, う). One in hiragana followed straight away by a word
 * IPADIC does not know is a misreading of one unknown word: はらぺこ is not はる + ぺこ. The two are joined.
 */
function joinsUnknown(piece: LinderaPiece, next: LinderaPiece | undefined): boolean {
  return (
    next !== undefined && next.is_unknown && HIRAGANA_ONLY.test(next.surface) && next.byte_start === piece.byte_end &&
    !piece.is_unknown && HIRAGANA_ONLY.test(piece.surface) && field(piece, 0) === '動詞' && field(piece, 5) === '未然形'
  );
}

/**
 * A suffix such as ら ("-s") or さん goes with a noun or a name. One in hiragana after a conjunction or a particle, and
 * straight before a word IPADIC does not know, is a misreading: またはらぺこ is また + はらぺこ, not または + ら + ぺこ (24
 * Dec 2026). The three pieces are read again from each place where a word IPADIC knows can end, and kept so when the
 * rest makes one unknown word.
 */
function cutAnew(pieces: readonly LinderaPiece[], at: number, tokenize: (text: string) => LinderaPiece[]): LinderaPiece[] | null {
  const run = pieces.slice(at, at + 3);
  const [before, suffix, unknown] = run;
  if (!before || !suffix || !unknown?.is_unknown || before.is_unknown || !run.every((piece) => HIRAGANA_ONLY.test(piece.surface))) return null;
  if (!['接続詞', '助詞'].includes(field(before, 0) ?? '') || field(suffix, 0) !== '名詞' || field(suffix, 1) !== '接尾') return null;
  if (before.byte_end !== suffix.byte_start || suffix.byte_end !== unknown.byte_start) return null;
  const kana = [...before.surface];
  for (let k = kana.length - 1; k > 0; k--) {
    const [head, ...others] = tokenize(kana.slice(0, k).join(''));
    if (!head || others.length > 0 || head.is_unknown) continue;
    const text = kana.slice(k).join('') + suffix.surface + unknown.surface;
    const rest = tokenize(text);
    if (rest.length !== 2 || !joinsUnknown(rest[0]!, rest[1])) continue;
    const start = before.byte_start + bytesOf(head.surface);
    return [{ ...head, byte_start: before.byte_start, byte_end: start }, unknownPiece(text, start, unknown)];
  }
  return null;
}

/** lindera's pieces with what it misread around a word in hiragana that IPADIC does not know mended (see above). */
export function mendUnknownKana(pieces: readonly LinderaPiece[], tokenize: (text: string) => LinderaPiece[]): LinderaPiece[] {
  const split = pieces.flatMap((piece) => splitGrammarTail(piece, tokenize));
  const mended: LinderaPiece[] = [];
  for (let i = 0; i < split.length; i++) {
    const piece = split[i]!;
    const next = split[i + 1];
    const anew = cutAnew(split, i, tokenize);
    if (anew) {
      mended.push(...anew);
      i += 2;
    } else if (joinsUnknown(piece, next)) {
      mended.push(unknownPiece(piece.surface + next!.surface, piece.byte_start, next!));
      i++;
    } else mended.push(piece);
  }
  return mended;
}

/** An analyser over a lindera tokenizer. Each call frees lindera's token objects once read. */
export function japaneseAnalyser(tokenizer: LinderaTokenizer): Analyser {
  const tokenize = (text: string) => readPieces(tokenizer, text);
  return {
    tokenize(text) {
      return japaneseTokens(text, keepIdioms(keepKanaWords(mendMisreadings(mendUnknownKana(tokenize(withDrawnDashes(text)), tokenize)), tokenize)));
    },
  };
}
