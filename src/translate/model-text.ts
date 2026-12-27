/**
 * Text as a translation engine reads it best. An engine learnt from plain modern text, and marks that text leaves out
 * make it read words it never saw (Round 3 of the language readiness report, 14 Dec 2026):
 *  - Arabic: children's books write every vowel mark (هَذِهِ الكَنْزَةُ), news text does not. "أنا أقطع الملفوف" with
 *    its vowel marks came out as "I'm cutting the file", without them "I'm cutting cabbage": 5 of 12 sentences not
 *    used before were right with the marks, 10 of 12 without.
 *  - Every language: a soft hyphen, a zero-width space or a byte order mark inside a word splits it for the engine.
 *    A no-break space is a space.
 *  - Every language: digits of the language's own script (Hindi २००३, Arabic ٢٠٠٣, Thai ๒๐๐๓) become 0 to 9. The engine
 *    learnt numbers mostly in those, and changed them otherwise: on 60 Hindi sentences not used before, the numbers
 *    of 13 came out wrong in Devanagari digits ("२००४" as 2014, "७१३०" as 1730), of 2 in 0 to 9 (Round 14, 15 Dec 2026).
 * Only what the engine reads changes: the reader sees the text as printed.
 */
import { hasTwoSetsOfCharacters, shortVowelsLeftOut } from '../languages/writing';

/** Arabic vowel marks (fatḥa, ḍamma, kasra and their doubled forms, sukūn, shadda), the dagger alif and the stretching tatweel. */
const ARABIC_VOWEL_MARKS = /[ً-ْٰـ]/gu;
/** Characters that print nothing but split a word: soft hyphen, zero-width space, byte order mark / zero-width no-break space. */
const INVISIBLE = /[­​﻿]/gu;
/** No-break spaces: narrow and wide. */
const NO_BREAK_SPACE = /[  ]/gu;

/** The code point of zero in each run of ten digits a supported language may print instead of 0 to 9. */
const ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0e50, 0x0ed0, 0x1040, 0x17e0];
const OWN_DIGIT = /[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0e50-\u0e59\u0ed0-\u0ed9\u1040-\u1049\u17e0-\u17e9]/gu;

/** The text with every digit of another script written as 0 to 9. */
export function withPlainDigits(text: string): string {
  return text.replace(OWN_DIGIT, (digit) => {
    const code = digit.codePointAt(0)!;
    const zero = ZEROS.find((start) => code >= start && code <= start + 9)!;
    return String(code - zero);
  });
}

/**
 * The text as every translation engine should read it, for a text in `from`. Chinese goes in Simplified characters: the
 * on-device models know no others, and a browser's translator asked for "zh" is the Simplified one too (Traditional has
 * a code of its own, zh-Hant). Given Traditional characters, Mozilla's model read 老師罵了 "the teacher scolded" as "a
 * stupered by the old man" (25 Dec 2026). The table of characters is fetched for Chinese only.
 */
export async function asEngineReadsIt(text: string, from: string): Promise<string> {
  const plain = withPlainDigits(text.replace(INVISIBLE, '').replace(NO_BREAK_SPACE, ' '));
  if (shortVowelsLeftOut(from)) return plain.replace(ARABIC_VOWEL_MARKS, '');
  if (!hasTwoSetsOfCharacters(from)) return plain;
  const { simplifiedForEngine } = await import('./simplified-for-engine');
  return simplifiedForEngine(plain);
}
