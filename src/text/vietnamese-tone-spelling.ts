/**
 * Vietnamese has two spellings for the tone mark of oa, oe and uy at the end of a syllable: on the first vowel (hòa,
 * khỏe, thủy), as most books and newspapers print it, or on the second (hoà, khoẻ, thuỷ), as schoolbooks do.
 */

/** The tone marks as Unicode takes them apart: grave, acute, tilde, hook above, dot below. */
const TONE = '[\\u0300\\u0301\\u0303\\u0309\\u0323]';
const SYLLABLE_END = '(?![\\p{L}\\p{M}])';
/** "qu" is a consonant: quý has one spelling. */
const PAIR = '(?<=o)[ae]|(?<=(?<!q)u)y';
const ON_FIRST = new RegExp(`(?<=o|(?<!q)u)(${TONE})([aey])${SYLLABLE_END}`, 'gu');
const ON_SECOND = new RegExp(`(${PAIR})(${TONE})${SYLLABLE_END}`, 'gu');
/** The pairs of vowels that have two spellings. */
const isPair = (first: string, second: string): boolean => (first === 'o' ? second !== 'y' : second === 'y');

/** The word with each such tone mark in its other place, or null where it has none. */
export function otherToneSpelling(word: string): string | null {
  const apart = word.normalize('NFD');
  const other = apart
    .replace(ON_SECOND, '\u0000$2$1')
    .replace(ON_FIRST, (all, tone: string, second: string, at: number, text: string) =>
      text[at - 1] !== '\u0000' && isPair(text[at - 1]!.toLowerCase(), second) ? `${second}${tone}` : all,
    )
    .replaceAll('\u0000', '');
  return other === apart ? null : other.normalize('NFC');
}
