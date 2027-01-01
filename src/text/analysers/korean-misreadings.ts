/**
 * Short words that Kiwi reads as another word spelled alike, told by the word after them (Korean starter book,
 * 28 Dec 2026):
 *
 * - 네 before a noun is "your" (네 오렌지는), not "yes", which has a comma or a verb after it;
 * - 전 before a verb or an adverb is "I" (전 치우는 걸 도울 수 있어요), not "whole, all", which has a noun after it;
 * - 저 before a noun is "that" (저 잎사귀), not "author", which has the author's name before it and nothing after it;
 * - 문 before 뒤, 앞 or 옆 is "door" (문 뒤에), not 물다 "to bite";
 * - 큰 written onto 아빠 is "uncle", one word, not "big";
 * - 들은 and 들을 written onto a noun are the plural 들 with a particle (극장들은 "the theaters"), not 듣다 "to hear"
 *   (Ane, 30 Dec 2026), which is written apart from the noun before it.
 */
import type { KiwiMorpheme } from './korean-kiwi';

const BESIDE = new Set(['뒤', '앞', '옆', '밖']);
const PARENTS = new Set(['아빠', '엄마']);
/** The particle each of these is after the plural 들; after 듣다 they are endings. */
const PLURAL_PARTICLES: Readonly<Record<string, string>> = { 은: 'JX', 을: 'JKO' };
const SIZES: Readonly<Record<string, string>> = { 크: '큰', 작: '작은' };

/** A word in its sentence: its morphemes, and those of the word one space after it (none where a mark stands between). */
interface Place {
  word: readonly KiwiMorpheme[];
  next: readonly KiwiMorpheme[];
  /** Whether the word before stands one space away: none does at the start of a sentence. */
  follows: boolean;
}

const isNoun = (piece: KiwiMorpheme | undefined): boolean => /^NN[GP]$/u.test(piece?.tag ?? '');
const reads = (piece: KiwiMorpheme | undefined, str: string, tag: string): boolean => piece?.str === str && piece.tag === tag;

/** Whether a word is a thing: a noun, not one made a verb (감사 + 하다, 학생 + 이다), or an adjective before its noun. */
function namesThing(word: readonly KiwiMorpheme[]): boolean {
  if (isNoun(word[0])) return !word.some(({ tag }) => /^(?:XS[VA]|VC)/u.test(tag));
  return word[0]?.tag.startsWith('VA') === true && word.at(-1)?.tag === 'ETM';
}

/** The word with a noun's plural that was read as 듣다 "to hear" given back (극장 + 듣 + 은: 극장 + 들 + 은), or null where it has none. */
function pluralNotHear(word: readonly KiwiMorpheme[]): KiwiMorpheme[] | null {
  const [noun, hear, ending] = word.slice(-3);
  const particle = ending?.tag === 'ETM' ? PLURAL_PARTICLES[ending.str] : undefined;
  if (!particle || !isNoun(noun) || !hear?.tag.startsWith('VV') || hear.str !== '듣') return null;
  return [...word.slice(0, -2), { ...hear, str: '들', tag: 'XSN' }, { ...ending!, tag: particle }];
}

/** What the word is read as here, or null where Kiwi's reading stands. */
function anotherReading({ word, next, follows }: Place): KiwiMorpheme[] | null {
  const first = word[0]!;
  const as = (str: string, tag: string, length = first.length): KiwiMorpheme => ({ str, tag, position: first.position, length });
  if (word.length === 1) {
    if (reads(first, '네', 'IC') && namesThing(next)) return [as('너', 'NP'), as('의', 'JKG')];
    if (reads(first, '전', 'MM') && /^(?:V|MA)/u.test(next[0]?.tag ?? '')) return [as('저', 'NP'), as('ᆫ', 'JX')];
    if (reads(first, '저', 'NNG') && !follows && isNoun(next[0])) return [as('저', 'MM')];
  }
  if (word.length === 2 && reads(first, '물', 'VV') && word[1]!.tag === 'ETM' && isNoun(next[0]) && BESIDE.has(next[0]!.str)) return [as('문', 'NNG')];
  const plural = pluralNotHear(word);
  if (plural) return plural;
  const size = SIZES[first.str];
  if (size && first.tag.startsWith('VA') && word[1]?.tag === 'ETM' && PARENTS.has(word[2]?.str ?? '')) {
    const uncle = size + word[2]!.str;
    return [as(uncle, 'NNG', uncle.length), ...word.slice(3)];
  }
  return null;
}

/** Kiwi's morphemes for a text, in order, with these words read as they are meant. */
export function readMisreadWords(text: string, morphemes: readonly KiwiMorpheme[]): KiwiMorpheme[] {
  const sorted = [...morphemes].sort((a, b) => a.position - b.position);
  const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({ start: match.index, end: match.index + match[0].length }));
  const out: KiwiMorpheme[] = [];
  let from = 0;
  const upTo = (end: number): KiwiMorpheme[] => {
    const start = from;
    while (from < sorted.length && sorted[from]!.position < end) from++;
    return sorted.slice(start, from);
  };
  const read = words.map(({ start, end }) => ({ before: upTo(start), word: upTo(end) }));
  words.forEach(({ start, end }, i) => {
    const { before, word } = read[i]!;
    out.push(...before);
    if (word.length === 0) return;
    const spaceAfter = words[i + 1]?.start === end + 1 && text[end] === ' ';
    const follows = i > 0 && words[i - 1]!.end === start - 1 && text[start - 1] === ' ';
    out.push(...(anotherReading({ word, next: spaceAfter ? read[i + 1]!.word : [], follows }) ?? word));
  });
  return [...out, ...sorted.slice(from)];
}
