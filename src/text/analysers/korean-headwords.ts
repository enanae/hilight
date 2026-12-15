/**
 * Korean verbs and adjectives the dictionary lists whole and the analysers cut short (Ane, 14 Dec 2026: 듯싶은
 * "seeming" was shown as 싶다 "to want", 크디큰 "huge" as 크다 "big"). The analysers read a printed word as morphemes and
 * the word is saved under its first stem with 다 (koreanLemma in korean-lemma.ts), which loses a headword made of several:
 *
 * - Listed headwords (korean-headwords.txt, written by tools/build-korean-headwords.ts from Wiktionary): when the
 *   word's morphemes from its first stem on start with a headword's, the word is that headword: 듯 + 싶 is 듯싶다
 *   "to seem", 가볍 + 어 + 지 is 가벼워지다 "to become lighter", 기쁘 + 어 + 하 is 기뻐하다 "to be glad". The longest
 *   such headword wins.
 * - An adjective said twice with 디 between (크디크다, 높디높다, 쓰디쓰다) means "very" and is a word of its own; the
 *   dictionary has only some, so it is read by its shape: X + 디 + X is X디X다. The app's own definitions stand in
 *   for those Wiktionary lacks (glosses-ko.txt: "to be very big"), so no head (Token.head) is given: the word said
 *   once would be found first, and "very" lost.
 * - A verb made of a verb's -어 form and another verb (korean-compound-verbs.txt: 뛰어다니다 "to run about",
 *   잃어버리다 "to lose", 들여다보다 "to look into"): inside a sentence Kiwi often reads it as its two verbs (뛰 + 어 +
 *   다니), and the word was saved as 뛰다 "to run". The two are put together again, by the ways a -어 form is spelled
 *   (뜨 + 어 is 떠, 고르 + 아 is 골라, 가볍 + 어 is 가벼워), and kept where the result is one of those words. Written
 *   apart, or not a word of the dictionaries (먹어버렸다, "ate it all up"), they stay two: that is grammar
 *   (-아 버리다, grammar-patterns.ts), not a word.
 */
import compoundList from './korean-compound-verbs.txt?raw';
import listed from './korean-headwords.txt?raw';

/** One morpheme: its text and its tag (korean.ts's Morpheme). */
interface Piece {
  surface: string;
  tag: string;
}

export interface Headword {
  /** The headword with 다. */
  word: string;
  /** Its class as Wiktionary names it: 'Verb' or 'Adjective'. */
  wordClass: string;
  /** How many morphemes it takes, from the first. */
  length: number;
}

const STEMS = new Set(['VV', 'VA', 'VX']);
/** The most morphemes a listed headword is made of. */
const LONGEST = 6;

let table: Map<string, { word: string; wordClass: string }> | null = null;

function headwordTable(): Map<string, { word: string; wordClass: string }> {
  if (table) return table;
  table = new Map();
  for (const line of listed.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [key, word, wordClass] = line.split('\t');
    if (key && word && wordClass) table.set(key, { word, wordClass });
  }
  return table;
}

/** The adjective said twice with 디 between that starts the morphemes (크 + 디 + 크), or undefined. */
function saidTwice(pieces: readonly Piece[]): Headword | undefined {
  const [first, between, again] = pieces;
  if (!first || !between || !again || !STEMS.has(first.tag) || !STEMS.has(again.tag)) return undefined;
  if (between.surface !== '디' || first.surface !== again.surface) return undefined;
  return { word: `${first.surface}디${again.surface}다`, wordClass: 'Adjective', length: 3 };
}

/** The endings that join a verb's -어 form to the verb after it. */
const FORM_ENDINGS = new Set(['아', '어', '여', '아다', '어다', '여다']);

let compounds: Set<string> | null = null;

function compoundVerbs(): Set<string> {
  compounds ??= new Set(compoundList.split('\n').filter((line) => line && !line.startsWith('#')));
  return compounds;
}

/** The verb of a -어 form and a verb that starts the morphemes (뛰 + 어 + 다니 is 뛰어다니다), when it is a word; else undefined. */
function compoundVerb(pieces: readonly Piece[]): Headword | undefined {
  const [first, ending, second] = pieces;
  if (!first || !ending || !second || !STEMS.has(first.tag) || !FORM_ENDINGS.has(ending.surface) || !STEMS.has(second.tag)) return undefined;
  const known = compoundVerbs();
  const tail = ending.surface.endsWith('다') ? '다' : '';
  for (const form of formsOf(first.surface, ending.surface[0]!)) {
    const word = `${form}${tail}${second.surface}다`;
    if (known.has(word)) return { word, wordClass: 'Verb', length: 3 };
  }
  return undefined;
}

const BASE = 0xac00;
const VOWELS = 21;
const FINALS = 28;
/** Vowel indices (ㅏ 0, ㅐ 1, ㅓ 4, ㅔ 5, ㅕ 6, ㅗ 8, ㅘ 9, ㅙ 10, ㅚ 11, ㅜ 13, ㅝ 14, ㅡ 18, ㅣ 20) a -어 ending merges with. */
const MERGED: Readonly<Record<number, number>> = { 0: 0, 1: 1, 4: 4, 5: 5, 8: 9, 11: 10, 13: 14, 18: 4, 20: 6 };
/** Final-consonant indices: ㄷ 7, ㄹ 8, ㅂ 17, ㅅ 19. */
const T_D = 7;
const T_L = 8;
const T_B = 17;
const T_S = 19;

function syllable(initial: number, vowel: number, final: number): string {
  return String.fromCharCode(BASE + (initial * VOWELS + vowel) * FINALS + final);
}

/** The ways a stem's -어 form may be spelled, with the ending's vowel (아 or 어; 여 after 하): 뛰 + 어 is 뛰어; 뜨, 떠; 고르, 골라; 가볍, 가벼워; 듣, 들어; 짓, 지어. */
function formsOf(stem: string, vowel: string): string[] {
  const code = stem.charCodeAt(stem.length - 1) - BASE;
  if (code < 0 || code > 11171) return [];
  const before = stem.slice(0, -1);
  const initial = Math.floor(code / (VOWELS * FINALS));
  const middle = Math.floor((code % (VOWELS * FINALS)) / FINALS);
  const final = code % FINALS;
  // The joined spelling first, as books print it: 내 + 어 + 놓 is 내놓다 before 내어놓다.
  const forms: string[] = [];
  if (final === 0) {
    const merged = MERGED[middle];
    if (merged !== undefined) forms.push(`${before}${syllable(initial, merged, 0)}`);
    // 르 doubles its ㄹ: 고르 + 아 is 골라, 부르 + 어 is 불러.
    const last = before.charCodeAt(before.length - 1) - BASE;
    if (stem.endsWith('르') && last >= 0 && last <= 11171 && last % FINALS === 0) forms.push(`${before.slice(0, -1)}${String.fromCharCode(BASE + last + T_L)}${vowel === '아' ? '라' : '러'}`);
    if (stem.endsWith('하')) forms.push(`${before}해`, `${before}하여`);
    return [...forms, `${stem}${vowel}`];
  }
  forms.push(`${stem}${vowel}`);
  const open = `${before}${syllable(initial, middle, 0)}`;
  if (final === T_B) forms.push(`${open}워`, `${open}와`);
  if (final === T_D) forms.push(`${before}${syllable(initial, middle, T_L)}${vowel}`);
  if (final === T_S) forms.push(`${open}${vowel}`);
  return forms;
}

/** The longest dictionary headword the morphemes start with, when it is longer than their first stem; else undefined. */
export function longerHeadword(pieces: readonly Piece[]): Headword | undefined {
  const twice = saidTwice(pieces);
  if (twice) return twice;
  const known = headwordTable();
  for (let length = Math.min(LONGEST, pieces.length); length >= 2; length--) {
    const found = known.get(pieces.slice(0, length).map((piece) => piece.surface).join('+'));
    if (found) return { ...found, length };
  }
  return compoundVerb(pieces);
}
