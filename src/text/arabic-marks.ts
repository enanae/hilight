/**
 * Arabic vowel marks (fathatan to sukun, U+064B to U+0652), superscript alef (U+0670) and tatweel (U+0640): what a
 * word's key leaves out (src/text/word-key.ts). A module of its own, with no imports, so that the build tools can
 * read it too (tools/build-families.mjs).
 */
export const ARABIC_MARKS = /[ً-ْٰـ]/gu;

const MARK = new RegExp(ARABIC_MARKS.source, 'u');

/** Whether one character is such a mark (ARABIC_MARKS is global, and so keeps a place between tests). */
export function isArabicMark(char: string): boolean {
  return MARK.test(char);
}
