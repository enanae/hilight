/**
 * How much work a section is to lay out and mark, as a number comparable across scripts.
 *
 * The reader decides by it whether a section is long: shown a frame after it is read, laid out paragraph by paragraph
 * as it comes near the screen, and marked in slices (see LONG_SECTION_SIZE in reader.ts). Its HTML length alone
 * measured that for languages with spaces, where a word takes about seven characters of HTML. In Chinese and Japanese
 * a word takes about two characters, and in Thai about four, so a Chinese chapter of 7,000 characters held about
 * 3,900 words, more than a Spanish chapter of 19,000, yet counted as short: it was laid out and marked all at once,
 * about 1.5 s at a slowed phone's speed against 0.5 s for the Spanish one (22 Dec 2026).
 *
 * So a character of a script written without spaces counts as the HTML that a word takes in a language with spaces,
 * divided among the characters of a word in that script. Text in a language with spaces weighs what it always did.
 */

/** About how many characters of HTML a word takes in a language with spaces, its space and markup included. */
const HTML_PER_SPACED_WORD = 7;

/** Scripts written without spaces between words, each with about how many characters a word of it takes. */
const SPACELESS_SCRIPTS: readonly { readonly pattern: RegExp; readonly charsPerWord: number }[] = [
  // Han, with the Japanese kana and the CJK punctuation and full-width forms around it.
  { pattern: /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/g, charsPerWord: 2 },
  // Thai, Lao, Khmer and Myanmar.
  { pattern: /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff]/g, charsPerWord: 4 },
];

/** The size of a section's HTML: its length, with each character of a script without spaces weighed as a share of a word. */
export function sectionSize(html: string): number {
  let size = html.length;
  for (const { pattern, charsPerWord } of SPACELESS_SCRIPTS) {
    const count = countMatches(html, pattern);
    // Each such character is already counted once in the length.
    size += count * (HTML_PER_SPACED_WORD / charsPerWord - 1);
  }
  return Math.round(size);
}

function countMatches(text: string, pattern: RegExp): number {
  let count = 0;
  pattern.lastIndex = 0;
  while (pattern.exec(text) !== null) count++;
  return count;
}
