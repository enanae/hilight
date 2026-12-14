/**
 * Korean verbs and adjectives the dictionary lists whole and the analysers cut short (Ane, 14 Dec 2026: 듯싶은
 * "seeming" was shown as 싶다 "to want", 크디큰 "huge" as 크다 "big"). The analysers read a printed word as morphemes and
 * the word is saved under its first stem with 다 (koreanLemma in korean.ts), which loses a headword made of several:
 *
 * - Listed headwords (korean-headwords.txt, written by tools/build-korean-headwords.ts from Wiktionary): when the
 *   word's morphemes from its first stem on start with a headword's, the word is that headword: 듯 + 싶 is 듯싶다
 *   "to seem", 가볍 + 어 + 지 is 가벼워지다 "to become lighter", 기쁘 + 어 + 하 is 기뻐하다 "to be glad". The longest
 *   such headword wins.
 * - An adjective said twice with 디 between (크디크다, 높디높다, 쓰디쓰다) means "very" and is a word of its own; the
 *   dictionary has only some, so it is read by its shape: X + 디 + X is X디X다. The app's own definitions stand in
 *   for those Wiktionary lacks (glosses-ko.txt: "to be very big"), so no head (Token.head) is given: the word said
 *   once would be found first, and "very" lost.
 */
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

/** The longest dictionary headword the morphemes start with, when it is longer than their first stem; else undefined. */
export function longerHeadword(pieces: readonly Piece[]): Headword | undefined {
  const twice = saidTwice(pieces);
  if (twice) return twice;
  const known = headwordTable();
  for (let length = Math.min(LONGEST, pieces.length); length >= 2; length--) {
    const found = known.get(pieces.slice(0, length).map((piece) => piece.surface).join('+'));
    if (found) return { ...found, length };
  }
  return undefined;
}
