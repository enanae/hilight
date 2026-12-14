/**
 * Korean words from the lindera analyser with the ko-dic dictionary.
 *
 * lindera cuts a printed Korean word (an eojeol, the text between spaces)
 * into its morphemes: 해리는 is 해리 + 는, 만났다 is 만났 + 다. A reader sees
 * one word there, so the pieces of an eojeol join into one token again: pieces
 * with no gap between them are one word, and only punctuation and symbols
 * (ko-dic tags starting with S, other than SL for Latin letters, SH for Hanja
 * and SN for digits) break it. A run with no letter in it (2024, 3.14) is not
 * a word.
 *
 * The word is saved under a dictionary form built from its first piece that
 * can carry meaning. Endings, particles and digits before it are passed over,
 * so 2024년에 is saved as 년 and a word lindera begins with an ending
 * (것이다, cut as ᆯ+것+이 + 다) as 것. A piece lindera fused from several
 * morphemes (만났 = 만나 + 았) is read through its parts.
 *
 * - A verb or adjective stem, the copula 이 and 아니 included, gets 다:
 *   가서 → 가다, 만났다 → 만나다, 아름다웠다 → 아름답다, 싶어요 → 싶다.
 * - A noun, pronoun, numeral or root keeps its form, so the particles and the
 *   copula after it fall away: 해리는, 해리가, 해리의 → 해리; 학생이다,
 *   학생입니다 → 학생; 이건 → 이거.
 * - A noun-forming suffix (XSN) stays on the noun, since the learner's
 *   dictionary lists 선생님 and 역사적 as words of their own; the productive
 *   ones that a dictionary does not list with each noun (plural 들, 씩, 쯤,
 *   째, 끼리 ...) do not: 선생님들은 → 선생님, 하나씩 → 하나.
 * - A noun or root followed by a verb- or adjective-forming suffix (하, 되,
 *   also fused as in 했) is looked up as one verb: 공부했다 → 공부하다,
 *   시작되었다 → 시작되다, 깨끗한 → 깨끗하다.
 * - A prefix (XPN, or a determiner written against a noun with no space) stays
 *   on what follows: 맏아들 → 맏아들, 맨손으로 → 맨손. Digits between a
 *   prefix and the noun drop both: 제1장 → 장.
 * - Anything else (adverbs, conjunctions, interjections, a determiner on its
 *   own) is its own form: 빨리 → 빨리.
 * - A noun followed directly by a verb or adjective stem, with no ending
 *   between, is one compound verb: 환영받지 → 환영받다.
 * - A piece the dictionary does not know counts as a noun.
 *
 * A word whose stem is more than one noun-like piece is saved under the stem
 * as printed. That is how ko-dic reads a name it does not know: it chops it
 * into known fragments, and the fragments differ with the sentence around the
 * name. 해그리드 is 해 ("sun") + 그리드, or 해 read as a form of 하다 + 그리드
 * before 의; 더즐리 is 더 ("more") + 즐 + 리; 덤블도어 is 덤블 + 도어, or
 * 덤블 + 도 + 어가. Saving the first fragment would file every name under a
 * wrong word.
 *
 * - The stem is the word's pieces up to the first verb stem, verb-forming
 *   suffix or ending, less the particles and unknown pieces at its end and a
 *   final one-syllable piece that spells a particle whatever its tag (친구의
 *   alone is 친구 + 의 tagged as a noun). An ending or particle right after a
 *   prefix, adverb, interjection or determiner stays in the stem, since those
 *   take none (before a space, 더즐리 is 더 + 즐 + 리 tagged as an ending).
 * - When a noun-like piece comes after a verb stem or ending (해[VV+EC] +
 *   그리드 + 의), which no Korean word does, the stem runs to that last
 *   noun-like piece, verb pieces included. A dependent noun (것, 수) after an
 *   ending is ordinary grammar and does not count.
 * - Noun-like pieces here are nouns, prefixes, roots, adverbs, interjections,
 *   determiners, Latin, Hanja and unknown pieces. A stem with digits is not
 *   joined (제1장 → 장), and a stem with one noun-like piece follows the rules
 *   above (일했다 → 일하다, 못했다 → 못하다).
 * - A verb-forming suffix after the stem still gives 하다 or 되다.
 * - When the stem is the whole word, its last fragment has two or more
 *   syllables ending in a particle or 네, and the stem looks chopped (a
 *   one-syllable fragment, a particle or ending inside, or a verb piece before
 *   a noun), that syllable is dropped as a particle ko-dic fused on:
 *   덤블도어가 (덤블 + 도 + 어가) → 덤블도어, 더즐리네 → 더즐리, 비밀이
 *   (비 + 밀이) → 비밀, 해리의 alone (해 + 리의) → 해리.
 *
 * So 해그리드가, 해그리드의, 해그리드였다 → 해그리드; 덤블도어는,
 * 덤블도어에게 → 덤블도어; 맥고나걸 → 맥고나걸; 그루닝스 → 그루닝스. Ordinary
 * compounds ko-dic splits are saved whole too: 학교생활은 → 학교생활, 맨손으로
 * → 맨손, 韓國語를 → 韓國語.
 *
 * A compound saved whole often has no dictionary entry of its own, so the
 * token also lists the words it is made of (`parts`), for looking those up
 * instead: 이웃사람 → 이웃 + 사람, 학교생활은 → 학교 + 생활. Parts are given
 * only when every piece of the stem is a word ko-dic knows, tagged as a noun,
 * pronoun, numeral or root, at least two syllables long, and the stem does not
 * look chopped as above; a dependent noun (것, 수) does not count. A word that
 * goes on with 하다 or 되다 gets none. A name ko-dic happens to read as two
 * real nouns (덤블도어 as 덤블 + 도어) cannot be told from a compound and gets
 * parts too.
 *
 * Books sometimes print a word's Hanja straight after it as a gloss, with no
 * space: 출창出窓을. ko-dic tags the Hanja as a noun, so it would join the
 * stem and give 출창出窓, which no dictionary has. A piece written only in Hanja
 * that comes after Hangul in the same word is left out of the lemma, so
 * 출창出窓을 → 출창 and 결정決定했다 → 결정하다; the token's text still holds the
 * Hanja. A word that starts with Hanja keeps it (韓國語를 → 韓國語). Hanja in
 * brackets, 출창(出窓)을, is broken off by the brackets and is a word of its
 * own (出窓).
 */
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import type { LoadedAnalyser } from './index';
import { download } from './download';
import { longerHeadword } from './korean-headwords';
import { field, place, readPieces, type LinderaPiece, type LinderaTokenizer, type Placed } from './lindera';

export type { LinderaPiece, LinderaTokenizer };
import wasmUrl from 'lindera-wasm-ko-dic-web/lindera_wasm_bg.wasm?url';

/** One morpheme: a piece, or a part of a piece lindera fused from several. */
export interface Morpheme {
  surface: string;
  tag: string;
}

const STEMS = new Set(['VV', 'VA', 'VX', 'VCP', 'VCN']);
const VERB_SUFFIXES = new Set(['XSV', 'XSA']);
const NOUN_LIKE = new Set(['NNG', 'NNP', 'NNB', 'NNBC', 'NR', 'NP', 'XR', 'SL', 'SH', 'UNKNOWN']);
const NOUNS = new Set(['NNG', 'NNP', 'NNB', 'NNBC', 'NR', 'NP']);
/** Noun suffixes a dictionary does not list with each noun. */
// 네 "and family, and the others" (더즐리네 "the Dursleys'", 철수네): a name with it is that name (Ane, 14 Dec 2026).
export const PRODUCTIVE_SUFFIXES = new Set(['들', '씩', '쯤', '째', '끼리', '짜리', '어치', '가량', '경', '별', '당', '내', '간', '네']);

function tagOf(piece: LinderaPiece): string {
  return field(piece, 0) ?? 'UNKNOWN';
}

/** Punctuation and symbols, and pieces with neither a letter nor a digit. */
function breaksWord(piece: LinderaPiece): boolean {
  const tag = tagOf(piece);
  if (tag.startsWith('S') && tag !== 'SL' && tag !== 'SH' && tag !== 'SN') return true;
  return !/[\p{L}\p{N}]/u.test(piece.surface);
}

/** A piece's morphemes: the parts in column 7 for a fused piece ("만나/VV/*+았/EP/*"), else the piece itself. */
export function morphemes(piece: LinderaPiece): Morpheme[] {
  const kind = field(piece, 4);
  const parts = field(piece, 7);
  if (!piece.is_unknown && parts && (kind === 'Inflect' || kind === 'Preanalysis')) {
    const read = parts.split('+').map((part) => {
      const [surface = '', tag = ''] = part.split('/');
      return { surface, tag };
    });
    if (read.every((m) => m.surface && m.tag)) return read;
  }
  return [{ surface: piece.surface, tag: tagOf(piece) }];
}

/** Endings, particles and digits: nothing a word can be looked up under. */
function passedOver(tag: string): boolean {
  return tag.startsWith('E') || tag.startsWith('J') || tag === 'SN';
}

/** Where a word's dictionary form starts: the morpheme that carries it, and the prefixes before it. */
function headOf(parts: readonly Morpheme[]): { at: number; prefix: string } {
  let i = 0;
  let prefix = '';
  for (; i < parts.length; i++) {
    const { surface, tag } = parts[i]!;
    if (passedOver(tag)) {
      prefix = '';
    } else if (tag === 'XPN' || (tag === 'MM' && NOUNS.has(parts[i + 1]?.tag ?? ''))) {
      prefix += surface;
    } else {
      break;
    }
  }
  return { at: i, prefix };
}

/** After a noun at `at` and the noun suffixes kept on it, the morpheme that turns it into a verb or adjective (공부 + 하): undefined when none does. */
function verbAfterNoun(parts: readonly Morpheme[], at: number): { j: number; verb: Morpheme | undefined } {
  let j = at + 1;
  while (parts[j]?.tag === 'XSN' && !PRODUCTIVE_SUFFIXES.has(parts[j]!.surface)) j++;
  const next = parts[j];
  const joinsVerb = next && (VERB_SUFFIXES.has(next.tag) || next.tag === 'VV' || next.tag === 'VA');
  return { j, verb: joinsVerb ? next : undefined };
}

/** The dictionary form of a word from its morphemes (see the rule at the top of this file); undefined when none can carry it. Kiwi's adapter (korean-kiwi.ts) uses it too. */
export function koreanLemma(parts: readonly Morpheme[]): string | undefined {
  const { at, prefix } = headOf(parts);
  const head = parts[at];
  if (!head) return undefined;
  if (STEMS.has(head.tag) || VERB_SUFFIXES.has(head.tag)) return `${prefix}${head.surface}다`;
  // An adverb that a verb-forming suffix makes a verb or adjective (잘 + 하: 잘하다, 캄캄 + 하: 캄캄하다); not 안, which negates the verb.
  const suffix = parts[at + 1];
  if (head.tag === 'MAG' && head.surface !== '안' && suffix && VERB_SUFFIXES.has(suffix.tag)) return `${prefix}${head.surface}${suffix.surface}다`;
  if (!NOUN_LIKE.has(head.tag)) return prefix + head.surface;
  const { j, verb } = verbAfterNoun(parts, at);
  const base = prefix + parts.slice(at, j).map((part) => part.surface).join('');
  return verb ? `${base}${verb.surface}다` : base;
}

/**
 * The word's dictionary form as a reader looks it up: a headword the dictionary lists whole that starts at the word's
 * first stem (듯싶은 is 듯싶다, not 듯; korean-headwords.ts), else koreanLemma's. The prefix kept before the stem stays.
 */
export function koreanDictionaryLemma(parts: readonly Morpheme[]): string | undefined {
  return longerAtHead(parts)?.word ?? koreanLemma(parts);
}

/**
 * The listed headword that starts at the word's first stem, with the prefix kept before it; or one that starts at a
 * piece passed over before the stem: ko-dic reads 듯싶은 as the ending 듯 + 싶 + 은, and 듯 + 싶 is 듯싶다.
 */
function longerAtHead(parts: readonly Morpheme[]): { word: string; wordClass: string } | undefined {
  const { at, prefix } = headOf(parts);
  for (let start = 0; start <= at; start++) {
    const longer = longerHeadword(parts.slice(start));
    if (longer) return { word: (start === at ? prefix : '') + longer.word, wordClass: longer.wordClass };
  }
  return undefined;
}

/** The word class of each Sejong tag that carries a word, as Wiktionary names its sections (see Token.wordClass). */
const WORD_CLASSES: Record<string, string> = {
  NNG: 'Noun', NNP: 'Noun', NNB: 'Noun', NNBC: 'Noun', NP: 'Pronoun', NR: 'Numeral',
  VV: 'Verb', VX: 'Verb', VA: 'Adjective', XSV: 'Verb', XSA: 'Adjective',
  MAG: 'Adverb', MAJ: 'Conjunction', MM: 'Determiner', IC: 'Interjection',
};

/**
 * The class of the word the morphemes make, as the analyser read it in its sentence (Token.wordClass): 이 before a
 * noun is a determiner ("this"), 그 alone a pronoun ("he"). Undefined when its tags do not say.
 */
export function koreanWordClass(parts: readonly Morpheme[]): string | undefined {
  const longer = longerAtHead(parts);
  if (longer) return longer.wordClass;
  const { at } = headOf(parts);
  const head = parts[at];
  if (!head) return parts.length > 0 && parts.every((part) => part.tag.startsWith('J')) ? 'Particle' : undefined;
  const suffix = parts[at + 1];
  if (head.tag === 'MAG' && head.surface !== '안' && suffix && VERB_SUFFIXES.has(suffix.tag)) return WORD_CLASSES[suffix.tag];
  if (!NOUN_LIKE.has(head.tag)) return WORD_CLASSES[head.tag];
  const { verb } = verbAfterNoun(parts, at);
  return WORD_CLASSES[verb ? verb.tag : head.tag];
}

/**
 * The noun under a noun-forming suffix that koreanLemma keeps on it: 해 for 해님 (해 + 님), 선생 for 선생님. The learner's
 * dictionary lists some such words whole and not others, so this is looked up when the whole has no entry (see
 * Token.head). Undefined when the word has no such suffix, or goes on as a verb.
 */
export function koreanHead(parts: readonly Morpheme[]): string | undefined {
  if (longerAtHead(parts)) return undefined;
  const lemma = koreanLemma(parts);
  const at = parts.findIndex((part, i) => part.tag === 'XSN' && i > 0 && NOUN_LIKE.has(parts[i - 1]!.tag));
  if (!lemma || at < 0 || lemma.endsWith('다')) return undefined;
  const suffixes = parts.slice(at).filter((part) => part.tag === 'XSN' && !PRODUCTIVE_SUFFIXES.has(part.surface)).map((part) => part.surface).join('');
  return suffixes && lemma.endsWith(suffixes) && lemma.length > suffixes.length ? lemma.slice(0, -suffixes.length) : undefined;
}

/** A piece's tag, or for a fused piece the tag of its first part. */
function headTag(piece: LinderaPiece): string {
  return tagOf(piece).split('+')[0]!;
}

const VERBAL = new Set([...STEMS, ...VERB_SUFFIXES]);
/** Pieces that take no ending or particle, so one lindera puts after them is a fragment of a name. */
const UNINFLECTED = new Set(['XPN', 'MAG', 'IC', 'MM']);
const CONTENT = new Set([...NOUNS, ...UNINFLECTED, 'XR', 'SL', 'SH', 'UNKNOWN']);
/** Particles and suffixes lindera leaves fused onto the last fragment of a chopped name (덤블도어가, 더즐리네). */
const SWALLOWED = new Set(['이', '가', '은', '는', '을', '를', '의', '에', '도', '와', '과', '로', '네']);
const isParticle = (tag: string) => tag.startsWith('J');

/** Tags a piece needs to count as a dictionary word in a compound's parts. */
const PART_TAGS = new Set(['NNG', 'NNP', 'NR', 'NP', 'XR']);

/**
 * The lemma of a word whose stem lindera chopped into fragments, with the
 * parts of a compound, or undefined when it was not chopped (see the rule at
 * the top of this file).
 */
function choppedLemma(pieces: readonly LinderaPiece[]): { lemma: string; parts?: string[] } | undefined {
  // A verb stem, verb-forming suffix or ending; not an ending after a piece that takes none.
  const inflects = (i: number) => {
    const tag = headTag(pieces[i]!);
    if (VERBAL.has(tag)) return true;
    return tag.startsWith('E') && !(i > 0 && UNINFLECTED.has(headTag(pieces[i - 1]!)));
  };
  const isContent = (p: LinderaPiece) => CONTENT.has(headTag(p)) || (p.is_unknown && /\p{L}/u.test(p.surface));

  let firstInflecting = pieces.findIndex((_, i) => inflects(i));
  if (firstInflecting < 0) firstInflecting = pieces.length;
  // Content after an inflecting piece: no Korean word has that shape (해[VV+EC] + 그리드 in 해그리드의).
  let lastStranded = -1;
  for (let i = firstInflecting + 1; i < pieces.length; i++) {
    if (!inflects(i) && isContent(pieces[i]!) && headTag(pieces[i]!) !== 'NNB') lastStranded = i;
  }
  const stranded = lastStranded >= 0;
  const end = stranded ? lastStranded + 1 : firstInflecting;

  let start = 0;
  // A misread start (an ending or particle) is passed over, unless the inflecting pieces are part of the name.
  while (start < end && (stranded ? isParticle(headTag(pieces[start]!)) : /^[JE]/.test(headTag(pieces[start]!)))) start++;
  let last = end;
  while (last > start && (isParticle(headTag(pieces[last - 1]!)) || pieces[last - 1]!.is_unknown)) last--;
  // A particle ko-dic read as a one-syllable noun (친구의 alone is 친구 + 의 tagged NNG).
  if (last - start > 1 && SWALLOWED.has(pieces[last - 1]!.surface)) last--;
  const stem = pieces.slice(start, last);
  if (stem.length === 0 || stem.some((p) => headTag(p) === 'SN')) return undefined;
  if (!stranded && stem.filter(isContent).length < 2) return undefined;

  let lemma = stem.map((p) => p.surface).join('');
  const short = stem.some((p) => isContent(p) && [...p.surface].length === 1);
  const inner = stem.some((p, i) => i > 0 && i < stem.length - 1 && /^[JE]/.test(headTag(p)));
  const tail = [...stem[stem.length - 1]!.surface];
  const swallowed = tail.length > 1 && SWALLOWED.has(tail[tail.length - 1]!);
  const chopped = short || inner || stranded;
  if (chopped && start === 0 && last === pieces.length && swallowed) {
    lemma = lemma.slice(0, -tail[tail.length - 1]!.length);
  }
  const suffix = pieces[last] ? morphemes(pieces[last]!)[0] : undefined;
  if (suffix && VERB_SUFFIXES.has(suffix.tag)) return { lemma: `${lemma}${suffix.surface}다` };
  const isPart = (p: LinderaPiece) => !p.is_unknown && PART_TAGS.has(tagOf(p)) && [...p.surface].length >= 2;
  if (chopped || stem.length < 2 || !stem.every(isPart)) return { lemma };
  const parts = stem.map((p) => normalizeWord(p.surface, 'ko'));
  return parts.join('') === normalizeWord(lemma, 'ko') ? { lemma, parts } : { lemma };
}

const HANJA_ONLY = /^\p{Script=Han}+$/u;
const HANGUL = /\p{Script=Hangul}/u;

/** The pieces less any all-Hanja piece after Hangul: a gloss printed after the word (출창出窓을). */
function withoutGloss(pieces: readonly LinderaPiece[]): readonly LinderaPiece[] {
  const firstHangul = pieces.findIndex((p) => HANGUL.test(p.surface));
  if (firstHangul < 0) return pieces;
  return pieces.filter((p, i) => i <= firstHangul || !HANJA_ONLY.test(p.surface));
}

/**
 * Words ko-dic reads wrongly in the starter book's tales (checked December 2026), put right before the rules above:
 *
 * - 한 standing alone is the determiner "one" (한 사람, 한 놈), not 하다: ko-dic reads it as 하 + ᆫ.
 * - 그것이, 이것이, 저것이: ko-dic reads 그 as an interjection and 것이 as ᆯ + 것 + 이; the word is 그것.
 * - The old promising ending -ㅁ세 (줌세, "I will give"): ko-dic reads 줌세 as the noun 줌 + the adjective 세다.
 *   A one-syllable noun ending in ㅁ before 세 is read as a verb stem with it: 줌세 → 주다.
 */
function misreadLemma(text: string, pieces: readonly LinderaPiece[]): string | undefined {
  if (text === '한') return '한';
  const pronoun = /^([그이저])것/u.exec(text);
  if (pronoun && headTag(pieces[0]!) !== 'NP') return `${pronoun[1]}것`;
  const [noun, ending] = pieces;
  if (pieces.length === 2 && tagOf(noun!) === 'NNG' && ending!.surface === '세' && headTag(ending!) === 'VA' && [...noun!.surface].length === 1) {
    const code = noun!.surface.charCodeAt(0) - 0xac00;
    // A syllable's final consonant is code % 28; 16 is ㅁ.
    if (code >= 0 && code < 11172 && code % 28 === 16) return `${String.fromCharCode(code - 16 + 0xac00)}다`;
  }
  return undefined;
}

/** A verb that asks: after a quotation ending in 고 (…냐고, …라고), 물었다 is a form of 묻다 ("ask"), not 물다 ("bite"). */
function askedAfterQuote(tokens: Token[]): Token[] {
  let previous: Token | undefined;
  for (const token of tokens) {
    if (!token.isWord) {
      if (/[.!?。]/u.test(token.text)) previous = undefined;
      continue;
    }
    if (token.lemma === '물다' && previous?.text.endsWith('고')) token.lemma = '묻다';
    previous = token;
  }
  return tokens;
}

function runToken(text: string, printed: readonly LinderaPiece[]): Token {
  if (!/\p{L}/u.test(text)) return { text, isWord: false };
  const pieces = withoutGloss(printed);
  const misread = misreadLemma(text, pieces);
  const chopped = misread ? undefined : choppedLemma(pieces);
  const lemma = misread ?? chopped?.lemma ?? koreanDictionaryLemma(pieces.flatMap(morphemes)) ?? text;
  const token: Token = { text, isWord: true, lemma: normalizeWord(lemma, 'ko') };
  if (chopped?.parts) token.parts = chopped.parts;
  const head = misread || chopped ? undefined : koreanHead(pieces.flatMap(morphemes));
  if (head) token.head = normalizeWord(head, 'ko');
  const wordClass = misread || chopped ? undefined : koreanWordClass(pieces.flatMap(morphemes));
  if (wordClass) token.wordClass = wordClass;
  return token;
}

/**
 * Turn lindera's pieces for a text into tokens that cover the text exactly,
 * one word per run of touching pieces (see the rule at the top of this file).
 * Text that no piece covers becomes non-word tokens.
 */
export function koreanTokens(text: string, pieces: readonly LinderaPiece[]): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  let run: Placed[] = [];

  const flushRun = () => {
    if (run.length === 0) return;
    const start = run[0]!.start;
    const end = run[run.length - 1]!.end;
    tokens.push(runToken(text.slice(start, end), run.map((p) => p.piece)));
    run = [];
  };

  for (const placed of place(text, pieces)) {
    const contiguous = placed.start === position;
    if (!contiguous || breaksWord(placed.piece)) flushRun();
    if (placed.start > position) tokens.push({ text: text.slice(position, placed.start), isWord: false });
    if (breaksWord(placed.piece)) tokens.push({ text: text.slice(placed.start, placed.end), isWord: false });
    else run.push(placed);
    position = placed.end;
  }
  flushRun();
  if (position < text.length) tokens.push({ text: text.slice(position), isWord: false });
  return askedAfterQuote(tokens);
}

/** An analyser over a lindera tokenizer. Each call frees lindera's token objects once read. */
export function koreanAnalyser(tokenizer: LinderaTokenizer): Analyser {
  return {
    tokenize(text) {
      return koreanTokens(text, readPieces(tokenizer, text));
    },
  };
}

/** Download the dictionary (reporting progress), start lindera with it, and return the analyser. */
export async function loadKorean(onProgress: (fraction: number) => void): Promise<LoadedAnalyser> {
  const bytes = await download(wasmUrl, onProgress);
  const lindera = await import('lindera-wasm-ko-dic-web');
  await lindera.default({ module_or_path: bytes });
  const builder = new lindera.TokenizerBuilder();
  builder.setDictionary('embedded://ko-dic');
  builder.setMode('normal');
  // build() consumes the builder, so only the tokenizer needs freeing.
  const tokenizer = builder.build();
  return { analyser: koreanAnalyser(tokenizer), release: () => tokenizer.free() };
}
