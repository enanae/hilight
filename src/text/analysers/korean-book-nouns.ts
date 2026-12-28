/**
 * Nouns that Kiwi reads whole nearly everywhere in a book and takes apart in a few of its sentences: 지네 "centipede"
 * was 지 + 네 "oneself" three times in 25, 바나나 "banana" 바나 + 나 in a title, and the name 완가리 완 + 가리다 "to
 * cover" (Korean starter book, 28 Dec 2026). The book decides: such a word is the noun there too.
 *
 * Only readings that no ordinary word has are given up (isTakenApart), as a word may well be two: 길이 is "length" and
 * 길 "road" with a particle, 사고 "accident" and "buys and". On 5,400 sentences of the Universal Dependencies treebanks
 * GSD and PUD read as one book, the counts stand in tests/korean-book-nouns.test.ts.
 */
import type { KiwiMorpheme } from './korean-kiwi';

/** How often the book has a word, and how often Kiwi reads it as one noun, or takes it apart. */
export interface NounEvidence {
  uses: number;
  /** Read as one noun, by its tag. */
  whole: { NNG: number; NNP: number };
  takenApart: number;
}

/** The fewest times a word is read as one noun, and the least share of its uses, for it to be one everywhere. */
const LEAST_WHOLE = 3;
const LEAST_SHARE = 0.75;

type NounTag = 'NNG' | 'NNP';

const isNoun = (tag: string | undefined): tag is NounTag => tag === 'NNG' || tag === 'NNP';
const isVerb = (tag: string | undefined): boolean => tag === 'VV' || tag === 'VA' || tag === 'VX';

/** The tag of the one noun that `inside`, a word's morphemes without its particles, is; null when it is anything else. */
export function wholeNoun(inside: readonly KiwiMorpheme[], length: number): NounTag | null {
  const [only, more] = inside;
  return only && !more && isNoun(only.tag) && only.length === length ? only.tag : null;
}

/** Whether two morphemes of one word cannot stand next to each other in a word of ordinary Korean. */
function clash(first: KiwiMorpheme, second: KiwiMorpheme): boolean {
  // A noun, a pronoun with its particle, or "not" with a verb written onto it: 완 + 가리다, 너 + 에게 + 데다, 아니 + 타다.
  if (isVerb(second.tag)) return second.str !== '하' && second.str !== '가' && (isNoun(first.tag) || first.tag.startsWith('J') || first.tag === 'VCN' || first.tag === 'MAG');
  // An ending with a pronoun after it (지 + 너), and 지 "oneself" made many by the rare 네.
  return (first.tag === 'EC' && second.tag === 'NP') || (first.tag === 'NP' && second.str === '네' && second.tag === 'XSN');
}

/**
 * Whether Kiwi took a word apart wrongly, where the book has it as one noun of `length` letters. `morphemes`: the
 * word's, with whatever follows it.
 */
export function isTakenApart(morphemes: readonly KiwiMorpheme[], start: number, length: number): boolean {
  const end = start + length;
  const inside = morphemes.filter((m) => m.position < end);
  const [first, second] = inside;
  if (!first) return false;
  if (inside.length === 1) {
    // One word of another kind: a cry (아이 "oh my" for "child"), or an adverb with a particle (하마 "nearly" + 한테).
    return first.length === length && (first.tag === 'IC' || (first.tag === 'MAG' && morphemes.some((m) => m.position >= end && m.tag.startsWith('JK'))));
  }
  // 바나 + 나 "or", at the end of the word.
  if (inside.length === 2 && isNoun(first.tag) && second!.str === '나' && second!.tag === 'JC') return true;
  return morphemes.some((m, i) => i > 0 && morphemes[i - 1]!.position < end && clash(morphemes[i - 1]!, m));
}

/** The tag of a word that is one noun everywhere in the book and that Kiwi took apart somewhere; null for any other. */
export function nounOfBook({ uses, whole, takenApart }: NounEvidence): NounTag | null {
  const asNoun = whole.NNG + whole.NNP;
  if (takenApart === 0 || asNoun < LEAST_WHOLE || asNoun < uses * LEAST_SHARE) return null;
  return whole.NNG >= whole.NNP ? 'NNG' : 'NNP';
}
