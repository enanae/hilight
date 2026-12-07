/**
 * Books print ’ (and now and then the modifier letter ʼ, or ‘ inside a word) where a keyboard types '. In a word's
 * key they are one letter, kept as the straight ' (Wiktionary's page names have it): "don’t" and "don't", or
 * "aujourd’hui" and "aujourd'hui", are one saved word with one level, in every language.
 */

/** ’ and ʼ anywhere; ‘ only between two letters ("don‘t"), where it cannot be an opening quote. */
const TYPOGRAPHIC = /[’ʼ]|(?<=\p{L})‘(?=\p{L})/u;
const TYPOGRAPHIC_ALL = new RegExp(TYPOGRAPHIC.source, 'gu');

/** Whether the text has an apostrophe that is not the straight '. */
export function hasTypographicApostrophe(text: string): boolean {
  return TYPOGRAPHIC.test(text);
}

/** The text with every apostrophe made the straight ' (see above). */
export function straightApostrophes(text: string): string {
  return hasTypographicApostrophe(text) ? text.replace(TYPOGRAPHIC_ALL, "'") : text;
}
