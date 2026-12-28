/**
 * Korean words from Kiwi (Korean Intelligent Word Identifier), the larger and
 * more accurate of the two Korean analysers (see index.ts).
 *
 * Kiwi cuts the text into morphemes, each with its dictionary form and tag:
 * 물었습니다 is 묻/VV-I + 었/EP + 습니다/EF, so it knows 물었다 is "asked"
 * (묻다) and not "bit" (물다). A reader sees one word between spaces, so the
 * morphemes join into one token again, as in the lindera adapter (korean.ts):
 * morphemes with no gap between them are one word, and only punctuation and
 * symbols (tags starting with S, other than SL for Latin letters, SH for
 * Hanja and SN for digits, and Kiwi's W_ tags for addresses and emoji) break
 * it. A run with no letter in it is not a word.
 *
 * The word's dictionary form comes from the same rules as the lindera
 * adapter's (koreanDictionaryLemma in korean.ts, with the headwords the
 * dictionary lists whole: 듯싶다, 크디크다), read from Kiwi's morphemes:
 *
 * - The tag's irregular-conjugation mark is dropped (VV-I is VV): Kiwi already
 *   gives the stem in its dictionary spelling (묻, 아름답).
 * - Nouns, roots, Latin and Hanja written together are one compound, saved
 *   whole and listing its parts for looking up when the whole has no entry:
 *   금도끼를 → 금도끼 (금 + 도끼). Kiwi, unlike ko-dic, does not chop names it
 *   does not know into fragments, so none of the lindera adapter's repairs
 *   for that are needed.
 * - Hanja printed after a Hangul word as a gloss (출창出窓을) is left out of the
 *   dictionary form, as in the lindera adapter.
 * - Kiwi's marks for a normalised final consonant (Z_ tags) carry no meaning
 *   and are passed over.
 * - Kiwi cuts finer than a dictionary's headwords in a few regular ways, so
 *   those pieces join again: number words (열 + 여덟 → 열여덟, 열 + 두 →
 *   열두), a counting noun after a noun (주인 + 놈 → 주인놈), a doubled
 *   adverb (가끔 + 가끔 → 가끔가끔), an adverb before 하다, 되다 or 나다
 *   (못하다, 잘나다, 두근두근하다; not 안, which negates the verb after it),
 *   아니 before 하다 (아니하다), and a noun before 없이 (두말없이).
 * - A verb whose stem ends in ㄹ drops it before some endings (알다: 아는, 아세요), and Kiwi then sometimes reads the
 *   stem left as another word: 아는 as 아 "a (the letter)" + the particle 는, 아세요 as the cry 아 + an ending. An
 *   ending can only follow a verb, and 아는 before a noun is always "who knows", so both are read as the verb
 *   (see rieulVerbs).
 */
import { boundNounGloss } from './korean-bound-nouns';
import { senseBeforeVerb } from './korean-collocations';
import { readMisreadWords } from './korean-misreadings';
import { KoreanNames, kiwiMorphemes, type KiwiAnswer } from './korean-names';
import { KeptSplits } from './kept-splits';
import list from './kiwi-files.json';
import { endingMeaning, isEndingTag, isHelpedEnding } from './korean-endings';
import { usualSense, type UsualSense } from './korean-usual-senses';
import { KOREAN_SPLITS_VERSION } from '../../stored-versions';
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import { readPackFiles } from './download';
import { analyserRefined, type LoadedAnalyser } from './index';
import type { KiwiBuildRequest } from './kiwi.worker';
import { koreanDictionaryLemma, koreanHead, koreanWordClass, PRODUCTIVE_SUFFIXES, type Morpheme } from './korean-lemma';
import { KIWI_DOWNLOAD_SHARE, KIWI_WASM, kiwiModelFiles, type KiwiFile } from './kiwi-urls';
import { ownBuffer, PreparedAnalyser, readyForBook, SleepingWorker, startAnalyserWorker, type PiecesBackend, type PreparedOptions, type Segment, type StartedWorker } from './prepared';
import type { BookSplitter } from './split-ahead';

/** What the adapter reads of one of Kiwi's morphemes; positions are in UTF-16 code units, like JavaScript's. */
export interface KiwiMorpheme {
  str: string;
  tag: string;
  position: number;
  length: number;
  /** A noun Kiwi does not know, read as one by its guess (see KIWI_FIRST_KNOWN): most often a name (korean-names.ts). */
  unknown?: true;
}

/** Tags of nouns that join into one compound when written together. */
const COMPOUNDING = new Set(['NNG', 'NNP', 'NNB', 'NR', 'XR', 'SL', 'SH', 'UNKNOWN']);
/** One-syllable verb stems that make one dictionary verb with the adverb before them. */
const ADVERB_VERBS = new Set(['하', '되', '나']);
const VERB_STEMS = new Set(['VV', 'VX', 'XSV', 'XSA']);
/** Tags a part needs to be offered for looking up on its own. */
const PART_TAGS = new Set(['NNG', 'NNP', 'XR']);
const HANJA_ONLY = /^\p{Script=Han}+$/u;
const HANGUL = /\p{Script=Hangul}/u;

/** The tag without Kiwi's marks for irregular (-I) and regular (-R) conjugation; UN, an unknown morpheme, as the lindera adapter names it. */
function plainTag(tag: string): string {
  const plain = tag.replace(/-[A-Z]$/, '');
  return plain === 'UN' ? 'UNKNOWN' : plain;
}

/** Punctuation, symbols, and Kiwi's addresses, emoji and the like: none is part of a word. */
function breaksWord(morpheme: KiwiMorpheme): boolean {
  const tag = plainTag(morpheme.tag);
  if (tag.startsWith('W_')) return true;
  return tag.startsWith('S') && tag !== 'SL' && tag !== 'SH' && tag !== 'SN';
}

/** The word's morphemes as the lemma rules read them: Z_ marks dropped, a Hanja gloss after Hangul dropped. */
function readable(morphemes: readonly KiwiMorpheme[]): Morpheme[] {
  const plain = morphemes.map((m) => ({ surface: m.str, tag: plainTag(m.tag) })).filter((m) => !m.tag.startsWith('Z'));
  const firstHangul = plain.findIndex((m) => HANGUL.test(m.surface));
  if (firstHangul < 0) return plain;
  return plain.filter((m, i) => i <= firstHangul || !(m.tag === 'SH' && HANJA_ONLY.test(m.surface)));
}

/** Stems of common verbs ending in ㄹ, by the syllable left when the ㄹ drops (알다: 아는, 아세요). */
const RIEUL_STEMS: Record<string, string> = { 아: '알', 어: '얼', 여: '열', 우: '울', 노: '놀', 사: '살', 파: '팔', 부: '불', 드: '들', 무: '물' };
/** Tags of the words Kiwi takes such a syllable for instead: the cry 아, the noun 아, the old pronoun 여. */
const MISREAD_AS = new Set(['IC', 'NNG', 'NP']);
/** Ending tags, which only ever follow a verb's stem. */
const isEnding = (tag: string) => tag === 'EP' || tag === 'EF' || tag === 'EC' || tag === 'ETM' || tag === 'ETN';
/** Words Kiwi reads as a noun with the particle 는 that are always a ㄹ verb before a noun (아는 사람 "a person who knows"). */
const RIEUL_BEFORE_NOUN = new Set(['아', '어', '여']);

/**
 * A ㄹ verb that Kiwi read as another word (see the list at the top of this file): its stem given back, with the
 * ending 는 that makes it describe a noun.
 */
function rieulVerbs(morphemes: readonly Morpheme[]): Morpheme[] {
  const [first, second] = morphemes;
  if (!first || !second || !MISREAD_AS.has(first.tag)) return [...morphemes];
  const stem = RIEUL_STEMS[first.surface];
  if (!stem) return [...morphemes];
  if (isEnding(second.tag)) return [{ surface: stem, tag: 'VV' }, ...morphemes.slice(1)];
  if (morphemes.length === 2 && second.surface === '는' && RIEUL_BEFORE_NOUN.has(first.surface)) return [{ surface: stem, tag: 'VV' }, { surface: '는', tag: 'ETM' }];
  return [...morphemes];
}

/** The stems whose -게 form is an adverb of its own (어떻게 "how"). */
const MANNER = new Set(['어떻', '이렇', '그렇', '저렇', '아무렇']);

/** The particles that only follow a noun: who does it, what it is done to, whose it is, and to whom. */
const AFTER_NOUNS_ONLY = new Set(['JKS', 'JKO', 'JKG']);
const TO_SOMEONE = new Set(['한테', '에게', '께']);

/** A word Kiwi takes for an adverb though a noun's particle follows it (하마한테 "to the hippo", not 하마 "already"): the noun. */
function nounsBeforeParticles(morphemes: readonly Morpheme[]): Morpheme[] {
  const [first, second] = morphemes;
  if (first?.tag !== 'MAG' || !second) return [...morphemes];
  const nounFollows = AFTER_NOUNS_ONLY.has(second.tag) || (second.tag === 'JKB' && TO_SOMEONE.has(second.surface));
  if (!nounFollows || !usualSense(first.surface, 'Noun')) return [...morphemes];
  return [{ surface: first.surface, tag: 'NNG' }, ...morphemes.slice(1)];
}

/** Join what Kiwi cut finer than a dictionary's headword (see the list at the top of this file), other than noun compounds. */
function joinHeadwords(morphemes: readonly Morpheme[]): Morpheme[] {
  const out: Morpheme[] = [];
  for (const morpheme of morphemes) {
    const last = out[out.length - 1];
    if (last && last.tag === 'MAG' && morpheme.tag === 'MAG' && morpheme.surface !== '없이') {
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'MAG' };
    } else if (
      last &&
      VERB_STEMS.has(morpheme.tag) &&
      ADVERB_VERBS.has(morpheme.surface) &&
      ((last.tag === 'MAG' && last.surface !== '안') || (last.tag === 'IC' && last.surface === '아니' && morpheme.surface === '하'))
    ) {
      // 하 as an adjective-forming suffix makes an adjective (캄캄 + 하: 캄캄하다 "pitch-dark").
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: morpheme.tag === 'XSA' ? 'VA' : 'VV' };
    } else if (last && last.tag === 'NR' && morpheme.tag === 'MM') {
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'NR' };
    } else if (last && last.tag === 'VA' && MANNER.has(last.surface) && morpheme.tag === 'EC' && morpheme.surface === '게') {
      // 어떻게 "how", 이렇게 "like this": adverbs in the dictionaries, not -게 forms of 어떻다 and 이렇다.
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'MAG' };
    } else {
      out.push(morpheme);
    }
  }
  return out;
}

/**
 * The morphemes with each run of compounding nouns joined into one noun, and
 * the parts of the first such run when it had more than one.
 */
function joinCompounds(morphemes: readonly Morpheme[]): { joined: Morpheme[]; parts?: string[] } {
  const joined: Morpheme[] = [];
  let parts: string[] | undefined;
  let run: Morpheme[] = [];
  const flush = () => {
    if (run.length === 0) return;
    if (run.length > 1 && parts === undefined && run.every((m) => PART_TAGS.has(m.tag))) parts = run.map((m) => normalizeWord(m.surface, 'ko'));
    joined.push({ surface: run.map((m) => m.surface).join(''), tag: run.length > 1 ? 'NNG' : run[0]!.tag });
    run = [];
  };
  for (const [i, morpheme] of morphemes.entries()) {
    const next = morphemes[i + 1];
    // A suffix between two nouns is inside the compound (저작 + 자 + 표시); one at the end is not (사람들 is 사람).
    const insideCompound = morpheme.tag === 'XSN' && run.length > 0 && next !== undefined && COMPOUNDING.has(next.tag);
    if (COMPOUNDING.has(morpheme.tag) || insideCompound) {
      run.push(morpheme);
    } else if (morpheme.tag === 'MAG' && morpheme.surface === '없이' && run.length > 0) {
      run.push(morpheme);
      // A determiner just before belongs to it too (두 + 말 + 없이 → 두말없이).
      const before = joined[joined.length - 1]?.tag === 'MM' ? joined.pop()!.surface : '';
      const surface = before + run.map((m) => m.surface).join('');
      run = [];
      joined.push({ surface, tag: 'MAG' });
    } else {
      flush();
      joined.push(morpheme);
    }
  }
  flush();
  return parts ? { joined, parts } : { joined };
}

/** A word's token, and the bound noun it is when it starts with one (진 채: 채), for boundNounGlosses. */
function runToken(text: string, morphemes: readonly KiwiMorpheme[]): { token: Token; bound?: string } {
  if (!/\p{L}/u.test(text)) return { token: { text, isWord: false } };
  const { joined, parts } = joinCompounds(joinHeadwords(nounsBeforeParticles(rieulVerbs(readable(morphemes)))));
  // A particle written apart from its word ("…" 라고) is looked up as printed, not as the copula 이다 it may hide.
  const onlyGrammar = joined.every((morpheme) => isEndingTag(morpheme.tag)) && !text.startsWith('이');
  const lemma = (onlyGrammar ? undefined : koreanDictionaryLemma(joined)) ?? text;
  const token: Token = { text, isWord: true, lemma: normalizeWord(lemma, 'ko') };
  const head = koreanHead(joined);
  if (head) token.head = normalizeWord(head, 'ko');
  const wordClass = koreanWordClass(joined);
  if (wordClass) token.wordClass = wordClass;
  // Parts only for a word saved as the compound itself, not one that goes on with 하다 or 되다.
  if (parts && normalizeWord(parts.join(''), 'ko') === token.lemma) token.parts = parts;
  const endings = endingsOf(joined);
  if (endings.length > 0) token.endings = endings;
  // A particle cut off from its word by a quote mark ("…것"도) means what the particle means, not the noun spelled the
  // same: 도 showed "degree of temperature", 로 "rho" (root-cause check, 14 Dec).
  // So does a suffix cut off by a sign (㎡당 "per square metre"), not 당 "justice".
  const particle = onlyGrammar || joined.every((morpheme) => morpheme.tag === 'XSN') ? joined.map((morpheme) => endingMeaning(morpheme.surface, morpheme.tag)) : [];
  if (particle.length > 0 && particle.every((meaning) => meaning !== undefined)) {
    token.gloss = particle.join(' + ');
    return { token };
  }
  // The usual-sense list files a proper noun Kiwi knows (한강, 태평양) with the nouns. One of a single syllable is a
  // family name (천 회장 "Chairman Cheon"), not the noun spelled like it (천 "cloth").
  const familyName = wordClass === 'Proper noun' && token.lemma!.length === 1;
  const usual = familyName ? undefined : usualSense(token.lemma!, wordClass === 'Proper noun' ? 'Noun' : wordClass);
  if (usual) {
    token.gloss = usual.english;
    if (usual.hanja) token.hanja = usual.hanja;
  }
  return joined[0]?.tag === 'NNB' && token.lemma === joined[0].surface ? { token, bound: joined[0].surface } : { token };
}

/**
 * Each bound noun's gloss in its place (korean-bound-nouns.ts): after a verb's -ㄴ/-ㄹ/-는 form (진 채 "still") it means
 * one thing, after a number (두 채 "two houses") another.
 */
function boundNounGlosses(tokens: readonly Token[], bound: ReadonlyMap<Token, string>): void {
  let before: Token | undefined;
  for (const token of tokens) {
    if (!token.isWord) {
      // A number between them: the noun counts it (어느 해 10 초 "10 seconds").
      if (/\d/u.test(token.text)) before = undefined;
      continue;
    }
    const noun = bound.get(token);
    if (noun !== undefined) {
      const afterVerb = before?.endings?.at(-1)?.endsWith('/ETM') === true;
      const gloss = boundNounGloss(noun, afterVerb, /\d/u.test(token.text) ? undefined : before?.lemma);
      // A counter the hand-made list does not have: the learners' dictionary's bound noun (한 달 "one month", not "moon").
      const counter = gloss || afterVerb ? undefined : usualSense(noun, 'Bound');
      if (gloss) token.gloss = gloss;
      else if (counter) {
        token.gloss = counter.english;
        if (counter.hanja) token.hanja = counter.hanja;
        else delete token.hanja;
      }
    }
    before = token;
  }
}

/**
 * The endings and particles after the word's dictionary word, as "form/TAG". A helping verb after an ending (읽어주지:
 * 어 + 주) and a bound noun after a verb's -ㄹ form (마실것이다: ᆯ + 것) belong to them: they are grammar written onto the
 * word, and say more about it than its last ending alone.
 */
function endingsOf(morphemes: readonly Morpheme[]): string[] {
  let start = morphemes.length;
  const grammarAt = (i: number) => {
    const { tag } = morphemes[i]!;
    if (isEndingTag(tag)) return true;
    const before = morphemes[i - 1]?.tag;
    // A suffix the dictionary form leaves off (사람들, 더즐리네) is said in the row too: -들 "plural", -네 "and family".
    if (tag === 'XSN') return i > 0 && PRODUCTIVE_SUFFIXES.has(morphemes[i]!.surface);
    return (tag === 'VX' && before === 'EC') || (tag === 'NNB' && before === 'ETM');
  };
  while (start > 0 && grammarAt(start - 1)) start--;
  if (start === 0) return [];
  return morphemes.slice(start).map((morpheme) => `${morpheme.surface}/${morpheme.tag}`);
}

/** Numbers, which count with a bound noun after them (한 마리, 세 권). */
const COUNTING = new Set(['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '몇', '여러']);
/** Determiners that stand before any noun (어느 날, 무슨 일). */
const ASKING = new Set(['어느', '어떤', '무슨', '모든', '온갖']);
/** Tags of a word's own part, as against its endings and particles: a noun, a verb, an adverb, a determiner... */
const STANDS_ALONE = new Set(['NNG', 'NNP', 'NP', 'NR', 'VV', 'VA', 'MAG', 'MM']);

/**
 * Whether the morpheme at `i` starts a new word that should have been written apart from the one before it, and so is
 * read as a word of its own:
 * - a counter after its number (한마리 is 한 마리 "one (animal)"), a noun after 어느, 무슨 and the like (어느날 is 어느 날);
 * - a determiner after an adverb (또다른 is 또 다른 "yet another");
 * - a verb after 안 or 못, which deny it (안보여 is 안 보여 "can't you see"); 안되다, 못되다 and 못하다 are words;
 * - any word after a particle or a closing ending (화가나서 is 화가 나서 "got angry", 차를보면 is 차를 보면 "on seeing a
 *   car"), and a noun, adverb or determiner after a linking ending.
 * Listed words of these shapes stay one: 한번 "once; just try" is in the dictionaries.
 */
function startsWord(run: readonly KiwiMorpheme[], i: number): boolean {
  const [before, here] = [run[i - 1]!, run[i]!];
  if (here.position !== before.position + before.length) return false;
  const [beforeTag, tag] = [plainTag(before.tag), plainTag(here.tag)];
  if (beforeTag === 'MM' || beforeTag === 'NR') {
    if (COUNTING.has(before.str) && tag === 'NNB') return !(before.str === '한' && here.str === '번');
    return ASKING.has(before.str) && (tag === 'NNG' || tag === 'NNB');
  }
  if (beforeTag === 'MAG') return tag === 'MM' || (NOT.has(before.str) && (tag === 'VV' || tag === 'VA') && here.str !== '되' && here.str !== '하');
  // A verb after a pronoun with no particle between (어디있어 is 어디 있어 "where are you"); 뭐하다 is a word of its own.
  if (beforeTag === 'NP') return (tag === 'VV' || tag === 'VA') && here.str !== '하';
  if (!STANDS_ALONE.has(tag)) return false;
  // Not after a particle shortened onto the syllable before it (날개를 misread as 나 + ᆯ + 개): one written syllable is one word.
  if (beforeTag.startsWith('J')) return !CONTRACTED.test(before.str);
  if (beforeTag === 'EF') return true;
  // A verb after a linking ending can be one word with the verb before it (크디크다, 먹고살다), so only another kind of word starts anew.
  return beforeTag === 'EC' && tag !== 'VV' && tag !== 'VA';
}

/** A particle or ending Kiwi writes as a lone final consonant, shortened onto the syllable before it (난, 날). */
const CONTRACTED = /^[\u11A8-\u11FF]$/u;

/** The adverbs that deny the verb after them. */
const NOT = new Set(['안', '못']);

/** The run cut where its words should have been written apart (see startsWord). */
function wordsOf(run: readonly KiwiMorpheme[]): KiwiMorpheme[][] {
  const words: KiwiMorpheme[][] = [[run[0]!]];
  for (let i = 1; i < run.length; i++) {
    if (startsWord(run, i)) words.push([run[i]!]);
    else words.at(-1)!.push(run[i]!);
  }
  return words;
}

/**
 * Turn Kiwi's morphemes for a text into tokens that cover the text exactly,
 * one word per run of touching morphemes (see the rule at the top of this
 * file). Text that no morpheme covers becomes non-word tokens.
 */
export function kiwiTokens(text: string, pieces: readonly KiwiMorpheme[], names?: KoreanNames): Token[] {
  const morphemes = durationSuffix(text, readMisreadWords(text, names ? names.wholeNames(text, pieces) : pieces));
  const tokens: Token[] = [];
  const bound = new Map<Token, string>();
  const helpers = new Map<Token, string>();
  let position = 0;
  let run: KiwiMorpheme[] = [];
  let runStart = 0;
  let runEnd = 0;
  const gap = (end: number) => {
    if (end > position) tokens.push({ text: text.slice(position, end), isWord: false });
    position = Math.max(position, end);
  };
  const pushWord = (from: number, to: number, morphemes: readonly KiwiMorpheme[]) => {
    const { token, bound: noun } = runToken(text.slice(from, to), morphemes);
    tokens.push(token);
    if (noun !== undefined) bound.set(token, noun);
    if (plainTag(morphemes[0]!.tag) === 'VX') helpers.set(token, morphemes[0]!.str);
  };
  const flushRun = () => {
    if (run.length === 0) return;
    gap(runStart);
    const words = wordsOf(run);
    words.forEach((morphemes, i) => {
      const next = words[i + 1];
      pushWord(i === 0 ? runStart : morphemes[0]!.position, next ? next[0]!.position : runEnd, morphemes);
    });
    position = runEnd;
    run = [];
  };
  const sorted = [...morphemes].sort((a, b) => a.position - b.position);
  for (const morpheme of sorted) {
    const start = morpheme.position;
    const end = morpheme.position + morpheme.length;
    if (start < position || end > text.length) continue;
    if (breaksWord(morpheme)) {
      flushRun();
      continue;
    }
    // Kiwi's morphemes can overlap (주 + ᆷ세 both start at 줌), so a run goes on while the next starts within it.
    if (run.length > 0 && start <= runEnd) {
      run.push(morpheme);
      runEnd = Math.max(runEnd, end);
      continue;
    }
    flushRun();
    run = [morpheme];
    runStart = start;
    runEnd = end;
  }
  flushRun();
  gap(text.length);
  boundNounGlosses(tokens, bound);
  helpersWrittenApart(tokens, helpers);
  helpersOwnMeaning(tokens, helpers);
  butAfterSpeech(tokens);
  bitesNotAsks(tokens);
  previousAndReach(tokens);
  rieulLookAlikes(tokens);
  nativeNumbers(tokens);
  countersAfterNumbers(tokens);
  ordinalsBeforeNumbers(tokens);
  sensesBeforeVerbs(tokens);
  sensesFromBefore(tokens);
  placeUnitLists(tokens);
  if (names) for (const token of tokens) if (token.isWord && token.lemma !== undefined && names.has(token.lemma)) token.isName = true;
  return tokens;
}

/** Korea's kinds of place (읍•면•동 "towns, townships and neighbourhoods"), as a list joined by middle dots names them. */
const PLACE_UNITS: ReadonlyMap<string, string> = new Map([
  ['시', 'city'],
  ['도', 'province'],
  ['군', 'county'],
  ['구', 'district (gu)'],
  ['읍', 'town (eup)'],
  ['면', 'township (myeon)'],
  ['동', 'neighbourhood (dong)'],
  ['리', 'village (ri)'],
]);

/**
 * Kinds of place listed with middle dots (읍•면•동 주민센터, 시·군·구): each one is that kind of place, not 면 "side" or
 * 동 "the", which they are spelled like (16 Dec held-out check). Only where two or more stand joined by a dot.
 */
function placeUnitLists(tokens: Token[]): void {
  const isDot = (token: Token | undefined) => token !== undefined && !token.isWord && /^[•·・ㆍ∙]$/u.test(token.text);
  const isUnit = (token: Token | undefined): token is Token => token !== undefined && token.isWord && PLACE_UNITS.has(token.text);
  tokens.forEach((token, i) => {
    if (!isUnit(token)) return;
    const joined = (isDot(tokens[i - 1]) && isUnit(tokens[i - 2])) || (isDot(tokens[i + 1]) && isUnit(tokens[i + 2]));
    if (!joined) return;
    token.gloss = PLACE_UNITS.get(token.text)!;
    token.lemma = token.text;
    delete token.hanja;
  });
}

/** Word classes a verb's dictionary form has. */
const VERB_CLASSES = new Set(['Verb', 'Adjective']);
/** Those of a noun; a counter is one after a number (countersAfterNumbers). */
const NOUN_CLASSES = new Set(['Noun', 'Proper noun', 'Counter']);

/**
 * A noun's sense picked by the verb after it, where the dictionary's examples tie that verb to one of the nouns spelled
 * the same way (벌을 줄: 罰 "punishment", not "bee"; korean-collocations.ts). The verb may stand one word further on,
 * past an adverb (벌을 크게 주다).
 */
function sensesBeforeVerbs(tokens: readonly Token[]): void {
  const words = tokens.filter((token) => token.isWord);
  words.forEach((noun, i) => {
    if (noun.wordClass !== 'Noun' || !noun.lemma) return;
    for (const verb of words.slice(i + 1, i + 3)) {
      if (NOUN_CLASSES.has(verb.wordClass ?? '') || !verb.lemma) return;
      const sense = VERB_CLASSES.has(verb.wordClass ?? '') ? senseBeforeVerb(noun.lemma, noun.wordClass, verb.lemma) : undefined;
      if (sense) {
        setSense(noun, sense);
        return;
      }
    }
  });
}

function setSense(token: Token, sense: UsualSense): void {
  token.gloss = sense.english;
  if (sense.hanja) token.hanja = sense.hanja;
  else delete token.hanja;
}

/**
 * The helping verb after a verb's ending belongs to the ending, written apart as well as together: 나오고 있어요 is
 * "-고 있다, in progress", though its first word alone said "-고, and" (24 Dec 2026). `helpers`: the words that start
 * with a helping verb, each with its stem.
 */
function helpersWrittenApart(tokens: readonly Token[], helpers: ReadonlyMap<Token, string>): void {
  tokens.forEach((token, i) => {
    const helper = helpers.get(token);
    const before = tokens[i - 2];
    const [ending, tag] = before?.endings?.at(-1)?.split('/') ?? [];
    if (helper === undefined || tokens[i - 1]?.text.trim() !== '' || !before?.isWord || !before.endings || tag !== 'EC' || !isHelpedEnding(ending!, helper)) return;
    before.endings = [...before.endings, `${helper}/VX`];
  });
}

/** What a helping verb adds to the verb before it, for those whose meaning alone is another (밟아 버렸어요 is no "threw away"). */
const HELPER_MEANINGS: ReadonlyMap<string, string> = new Map([
  ['버리', 'to do completely, to end up doing (after another verb)'],
  ['주', 'to do for someone (after another verb)'],
  ['드리', 'to do for someone, said politely (after another verb)'],
  ['보', 'to try doing (after another verb)'],
  ['놓', 'to do and leave it that way (after another verb)'],
  ['두', 'to do ahead of time, to do and keep it that way (after another verb)'],
]);

/** A helping verb written apart says what it adds, not what the verb means by itself; after -고 it adds something else (알고 보니 "it turns out"). */
function helpersOwnMeaning(tokens: readonly Token[], helpers: ReadonlyMap<Token, string>): void {
  tokens.forEach((token, i) => {
    const meaning = HELPER_MEANINGS.get(helpers.get(token) ?? '');
    const afterGo = tokens[i - 2]?.endings?.includes('고/EC');
    if (meaning && !afterGo) setSense(token, { english: meaning });
  });
}

/** The end of a sentence or of someone's words. */
const SENTENCE_END = /[.!?…"'”’」』»)]\s*$/u;

/** 하지만 at the start of a sentence is "but". Kiwi reads it as 하다 "to do" where the sentence before ends in a quote mark. */
function butAfterSpeech(tokens: readonly Token[]): void {
  tokens.forEach((token, i) => {
    if (token.text !== '하지만' || token.lemma !== '하다' || !SENTENCE_END.test(tokens[i - 1]?.text ?? '')) return;
    delete token.endings;
    reread(token, '하지만', 'Conjunction');
  });
}

/** Animals that bite. */
const BITERS = new Set(['악어', '개', '강아지', '사냥개', '들개', '뱀', '독사', '모기', '상어', '쥐', '호랑이', '사자', '늑대', '고양이', '곰', '거미', '개미', '벌레', '진드기', '빈대', '벼룩']);
/** The endings before which 묻다 "to ask" and 물다 "to bite" are spelled alike: 물어, 물었다. */
const SPELLED_ALIKE = /^(?:어|었)/u;
const QUOTE = /["'“”‘’「」『』«»]/u;

/**
 * 물었어요 is "asked" or "bit". Kiwi reads "asked" by its frequency, also in 악어가 물었어요 "the crocodile bit" (24 Dec
 * 2026). Straight after an animal that bites, with nothing said beside it, it is "bit": a character who asks does so
 * next to the question ("왜?" 악어가 물었어요), or after a word that marks what is asked (이름을, 냐고) or whom (에게).
 */
function bitesNotAsks(tokens: readonly Token[]): void {
  tokens.forEach((token, i) => {
    if (token.lemma !== '묻다' || !SPELLED_ALIKE.test(token.endings?.[0] ?? '')) return;
    const subject = tokens[i - 2];
    if (!subject?.lemma || !BITERS.has(subject.lemma) || !subject.endings?.at(-1)?.endsWith('/JKS')) return;
    const startsSentence = i === 2 || /[.!?…\n]/u.test(tokens[i - 3]!.text);
    const saidBeside = QUOTE.test(tokens[i - 3]?.text ?? '') || QUOTE.test(tokens[i + 1]?.text ?? '');
    if (!startsSentence || saidBeside) return;
    token.lemma = '물다';
    const sense = usualSense('물다', 'Verb');
    if (sense) setSense(token, sense);
  });
}

/**
 * Two words Kiwi now and then reads as another spelled alike, told by what stands there (25 Dec 2026): 이전 "previous" as
 * the family name 이 and 전 (이전 검찰에 "tooth"), and 이르다 "to reach" after 에 as the adjective "early" (수준에 이를까).
 * Not after -기에, where it is "early" (결혼하기에 이르다 "too early to marry").
 */
function previousAndReach(tokens: readonly Token[]): void {
  let before: Token | undefined;
  for (const token of tokens) {
    if (!token.isWord) continue;
    if (token.text === '이전' && token.lemma === '이') reread(token, '이전', 'Noun');
    const place = before?.endings?.length === 1 && before.endings[0] === '에/JKB';
    if (token.lemma === '이르다' && token.wordClass === 'Adjective' && place) reread(token, '이르다', 'Verb');
    before = token;
  }
}

function reread(token: Token, lemma: string, wordClass: string): void {
  token.lemma = lemma;
  token.wordClass = wordClass;
  const sense = usualSense(lemma, wordClass);
  if (sense) setSense(token, sense);
}

/** Nouns 나다 makes an event of: 화가 나다 "to get angry", 신이 나다 "to get excited". */
const COMES_OVER = new Set(['화', '신', '짜증', '겁', '열', '땀', '눈물', '생각', '소리', '냄새', '불', '소문', '사고', '고장']);

/** Whether a word ends in this ending (EC: one that joins it to the next verb). */
const endsIn = (token: Token | undefined, ending: RegExp) => ending.test(token?.endings?.at(-1) ?? '');

/**
 * Whether a word ends in this ending, or has only the helping verb after it that is written apart, which the word keeps
 * among its endings (helpersWrittenApart): 쉬워 지다 is 어/EC and 지/VX.
 */
const endsBefore = (token: Token | undefined, helper: string, ending: RegExp) =>
  endsIn(token, ending) || (token?.endings?.at(-1) === `${helper}/VX` && ending.test(token.endings.at(-2) ?? ''));

/** What 그, 이 and 저 mean with the plural's 들. */
const THEY: Readonly<Record<string, string>> = { 그: 'they, them', 이: 'these people, they', 저: 'those people, they' };

/**
 * Words whose meaning the word before them, or the plural's 들, settles (Korean starter book, 27 Dec 2026): 있다 and 없다
 * after 수 are "can" and "cannot", and 수밖에 없다 is "to have no choice"; 지다 after a verb in -어 is "to become" (쉬워
 * 지다), not "to lose"; 말다 after one in -고 is "to end up", not "not to do"; 나다 after 화가 is "to arise", not "to fly"; 지 after -는 is "whether";
 * and 그들 is "they", not "he, she".
 */
function sensesFromBefore(tokens: readonly Token[]): void {
  const words = tokens.filter((token) => token.isWord);
  words.forEach((token, i) => {
    const before = words[i - 1];
    if (before?.lemma === '수' && token.lemma === '있다') token.gloss = 'can (after 수)';
    else if (before?.text === '수밖에' && token.lemma === '없다') token.gloss = 'to have no choice but to (after 수밖에)';
    else if (before?.lemma === '수' && token.lemma === '없다') token.gloss = 'cannot (after 수)';
    else if (token.lemma === '지다' && endsBefore(before, '지', /^(?:어|아|여)\/EC/u)) token.gloss = 'to become, to get (after a verb or an adjective)';
    else if (token.lemma === '말다' && endsBefore(before, '말', /^고\/EC/u)) token.gloss = 'to end up doing (먹고 말았다: ended up eating)';
    else if (token.lemma === '나다' && COMES_OVER.has(before?.lemma ?? '') && endsIn(before, /^(?:이|가)\/JKS/u)) token.gloss = 'to come out, to arise (화가 나다: to get angry)';
    else if (token.text === '지' && endsIn(before, /^(?:는|ᆯ|을)\/ETM/u)) token.gloss = 'whether, how (어떻게 하는지: how to do it)';
    else if (token.wordClass === 'Pronoun' && token.lemma && THEY[token.lemma] && token.text.startsWith(`${token.lemma}들`)) token.gloss = THEY[token.lemma]!;
  });
}

/** Endings before which a verb's last ㄹ drops (날다 + -ㄹ is 날, as 나다 + -ㄹ is). */
const DROPS_RIEUL = /^(?:ᆫ|ᆯ|ᆸ|는|니|시|세|오)/u;

/**
 * A verb form two beginner's verbs share, one of them a ㄹ verb that dropped its ㄹ (날 수 없어요: 나다 "to come out"
 * or 날다 "to fly"; 사는: 사다 "to buy" or 살다 "to live"): Kiwi picks one by the sentence and is often wrong, so the
 * word's gloss names both (korean-usual-senses.txt, class RieulPair).
 */
function rieulLookAlikes(tokens: readonly Token[]): void {
  for (const token of tokens) {
    if (!token.isWord || !token.lemma || (token.wordClass !== 'Verb' && token.wordClass !== 'Adjective')) continue;
    const both = usualSense(token.lemma, 'RieulPair');
    if (both && DROPS_RIEUL.test(token.endings?.[0] ?? '')) token.gloss = both.english;
  }
}

/**
 * Number words said before a counter (한 달, 두 달, 몇 달), when Kiwi reads them as determiners: 한 is also 하다's
 * "did" (한 말 "what (he) said").
 */
const NUMBER_WORDS = new Set(['한', '두', '세', '석', '서', '네', '넉', '너', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '스무', '몇', '여러', '수십', '수백', '반']);

/** The tens of Korea's own numbers, said before a counter (열세 살, 스물한 명). */
const NATIVE_TENS: Readonly<Record<string, number>> = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90 };
/** Their ones, in the forms said before a counter as well as alone (세 살, 셋). */
const NATIVE_ONES: Readonly<Record<string, number>> = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 석: 3, 서: 3, 네: 4, 넷: 4, 넉: 4, 너: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
const ENGLISH_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const ENGLISH_TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const ENGLISH_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** A number made of a Korean ten and a one (열세 13, 스물한 21), in English; null for anything else. */
export function nativeNumber(text: string): string | null {
  for (const [ten, tens] of Object.entries(NATIVE_TENS)) {
    if (!text.startsWith(ten)) continue;
    const rest = text.slice(ten.length);
    const ones = rest === '' ? 0 : NATIVE_ONES[rest];
    if (ones === undefined) continue;
    const n = tens + ones;
    if (n < 20) return ENGLISH_TEENS[n - 10]!;
    return ones === 0 ? ENGLISH_TENS[n / 10]! : `${ENGLISH_TENS[Math.floor(n / 10)]}-${ENGLISH_ONES[ones]}`;
  }
  return null;
}

/**
 * Numbers of ten and more said with Korea's own words before a counter (열세 살 "thirteen years old"), which Kiwi
 * reads as one determiner the dictionaries do not have: Wiktionary's 열세 is 劣勢 "inferiority" (Ane, 14 Dec 2026).
 */
function nativeNumbers(tokens: readonly Token[]): void {
  for (const token of tokens) {
    if (!token.isWord || (token.wordClass !== 'Determiner' && token.wordClass !== 'Numeral')) continue;
    const english = nativeNumber(token.lemma ?? token.text);
    if (english) token.gloss = english;
  }
}

/** A number in digits, with or without the words for its thousands and millions (11억5천 만원 "1.15 billion won"). */
const NUMBER_IN_DIGITS = /^\p{N}[\p{N}.,십백천만억조]*$/u;

/**
 * A noun after a number is the counter spelled like it, where the learners' dictionary has one: 두 달 "two months",
 * not "two moons"; 3초 "3 seconds", not "candle". Its class says so too, so that the sentence's translation chooses
 * among a counter's senses only.
 */
function countersAfterNumbers(tokens: readonly Token[]): void {
  let before: Token | undefined;
  for (const token of tokens) {
    if (!token.isWord) continue;
    const number = /^제?\p{N}/u.test(token.text) || (before !== undefined && (((NUMBER_WORDS.has(before.text) || nativeNumber(before.text) !== null) && before.wordClass === 'Determiner') || before.wordClass === 'Numeral' || NUMBER_IN_DIGITS.test(before.text)));
    const counter = number && token.wordClass === 'Noun' && token.lemma ? (boundNounGloss(token.lemma, false) ?? usualSense(token.lemma, 'Bound')) : undefined;
    if (typeof counter === 'string') token.gloss = counter;
    else if (counter) setSense(token, counter);
    // A sentence about Japan made the 일 of 19일 "Japan", and "It was also 29 degrees" the 도 of 29도 "also".
    if (counter) token.wordClass = 'Counter';
    before = token;
  }
}

/** 제 before a number makes it an ordinal (제 5 보병사단 "the 5th infantry division"); it is not 제 "my" or 諸 "all". */
function ordinalsBeforeNumbers(tokens: readonly Token[]): void {
  const words = tokens.filter((token) => token.text.trim() !== '');
  words.forEach((token, i) => {
    if (token.text !== '제' || !/^\p{N}/u.test(words[i + 1]?.text ?? '')) return;
    setSense(token, { english: 'number ... (first, second ...)', hanja: '第' });
    token.wordClass = 'Prefix';
  });
}

/** Nouns for a span of time that -간 "for (a time)" follows: 한 달간 "for a month", 이틀간, 오랫동안 aside. */
const TIME_NOUNS = new Set(['달', '해', '년', '주', '주일', '일', '날', '시간', '개월', '분', '초', '세기', '하루', '이틀', '사흘', '나흘', '며칠', '기간', '학기', '시즌']);

/**
 * The suffix -간 "for (a time)" after a span of time, which Kiwi reads as the verb 가다 "to go" (한 달간 as 달 + 가 + -ㄴ,
 * so 달간 was saved as 달가다; Ane, 14 Dec 2026) or as the noun 간 "liver" (삼 년간): one XSN morpheme instead, so the
 * word is saved as the time word and its endings row says "for (a time)".
 */
function durationSuffix(text: string, morphemes: readonly KiwiMorpheme[]): readonly KiwiMorpheme[] {
  const sorted = [...morphemes].sort((a, b) => a.position - b.position);
  const out: KiwiMorpheme[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const time = sorted[i - 1];
    const here = sorted[i]!;
    const at = here.position;
    const isTime = time !== undefined && time.position + time.length === at && (TIME_NOUNS.has(time.str) || ((time.tag === 'NNB' || time.tag === 'NR') && /^[가-힣]+$/u.test(time.str)));
    // 간 must end the word, or come before particles only: 간 before other letters is another word (간다, 간식).
    const after = (count: number) => sorted.slice(i + count).filter((m) => m.position < wordEnd(text, at));
    if (isTime && text[at] === '간') {
      if (here.str === '가' && here.tag.startsWith('VV') && sorted[i + 1]?.str === 'ᆫ' && sorted[i + 1]!.tag === 'ETM' && after(2).every((m) => m.tag.startsWith('J'))) {
        out.push({ str: '간', tag: 'XSN', position: at, length: 1 });
        i++;
        continue;
      }
      if (here.str === '간' && here.tag === 'NNG' && after(1).every((m) => m.tag.startsWith('J'))) {
        out.push({ ...here, tag: 'XSN' });
        continue;
      }
    }
    out.push(here);
  }
  return out;
}

/** Where the word between spaces that holds `at` ends. */
function wordEnd(text: string, at: number): number {
  const space = text.slice(at).search(/[\s\p{P}]/u);
  return space < 0 ? text.length : at + space;
}

/** What the adapter needs of a built Kiwi. */
export interface KiwiTokenizer {
  tokenize(text: string): KiwiAnswer[];
}

/** Korean words from a Kiwi built in this thread (tools and tests); `book`, when given, is read first for its names. */
export function kiwiAnalyser(kiwi: KiwiTokenizer, book?: readonly string[]): Analyser {
  const names = new KoreanNames();
  if (book) names.learn(book, book.map((text) => kiwiMorphemes(kiwi, text)));
  return {
    tokenize(text) {
      return kiwiTokens(text, kiwiMorphemes(kiwi, text), names);
    },
  };
}

/** A run of letters, digits and marks: what the page splits a text it has not had back from Kiwi yet into. */
const RUN = /[\p{L}\p{N}\p{M}]+/gu;

/** The runs of letters of a Korean text: its words, as spaces part them. */
function letterRuns(text: string): Segment[] {
  return [...text.matchAll(RUN)].map((match) => ({ index: match.index, segment: match[0] }));
}

const VERSION = `kiwi-${list.version}-${KOREAN_SPLITS_VERSION}`;

/** How Kiwi's morphemes become words, with the names of the book they come from. */
function kiwiOptions(): PreparedOptions<KiwiMorpheme> {
  const names = new KoreanNames();
  return { name: 'Kiwi', version: VERSION, tokens: (text, pieces) => kiwiTokens(text, pieces, names), segments: letterRuns, book: names };
}

/** Korean words from Kiwi running in a worker (kiwi.worker.ts); see PreparedAnalyser. */
export class PreparedKiwi extends PreparedAnalyser<KiwiMorpheme> {
  constructor(backend: PiecesBackend<KiwiMorpheme>, refined: (texts: readonly string[]) => void) {
    super(backend, refined, kiwiOptions());
  }
}

/** Share of the progress bar each step takes: downloading, starting Kiwi, then splitting the shown book. */
const DOWNLOAD_SHARE = KIWI_DOWNLOAD_SHARE;
const START_SHARE = 0.1;

/** Start the worker, hand it the files, and resolve once Kiwi is built there. */
async function startWorker(wasm: Uint8Array, model: KiwiFile[], modelBytes: Uint8Array[]): Promise<StartedWorker<KiwiMorpheme>> {
  const worker = new Worker(new URL('./kiwi.worker.ts', import.meta.url), { type: 'module' });
  const files = Object.fromEntries(model.map((file, i) => [file.name, ownBuffer(modelBytes[i]!)]));
  const wasmBuffer = ownBuffer(wasm);
  const message: KiwiBuildRequest = { type: 'build', wasm: wasmBuffer, files };
  return { worker, backend: await startAnalyserWorker<KiwiMorpheme>(worker, { message, transfer: [wasmBuffer, ...Object.values(files)] }, 'Kiwi') };
}

/** Kiwi's worker, asleep until it is asked; built from its files, which are downloaded once. */
function kiwiWorker(): SleepingWorker<KiwiMorpheme> {
  const model = kiwiModelFiles();
  const worker = new SleepingWorker(async (progress: (fraction: number) => void = () => {}) => {
    const [wasm, ...modelBytes] = await readPackFiles([KIWI_WASM, ...model], progress);
    return startWorker(wasm!, model, modelBytes);
  });
  worker.what = { kind: 'pack', language: 'ko' };
  return worker;
}

const SHARES = { downloaded: DOWNLOAD_SHARE, started: DOWNLOAD_SHARE + START_SHARE };

/** Kiwi for a visit that only splits a long book (split-ahead.ts). */
export function kiwiSplitter(): BookSplitter<KiwiMorpheme> {
  return { worker: kiwiWorker(), kept: new KeptSplits<KiwiMorpheme>('ko', VERSION), options: kiwiOptions(), shares: SHARES };
}

/**
 * Download Kiwi and its model, build it in a worker, split the shown book
 * there, and return the analyser; progress covers all three steps. A book
 * whose splits were kept on the device (kept-splits.ts) needs none of them.
 * The worker ends when unused and is built again from the stored files when
 * needed (SleepingWorker).
 */
export async function loadKiwi(onProgress: (fraction: number) => void, givenUp?: AbortSignal): Promise<LoadedAnalyser> {
  const worker = kiwiWorker();
  const analyser = new PreparedKiwi(worker, (texts) => analyserRefined.notify('ko', texts));
  const kept = new KeptSplits<KiwiMorpheme>('ko', VERSION);
  return readyForBook(analyser, worker, kept, SHARES, onProgress, givenUp);
}
