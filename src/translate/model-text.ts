/**
 * Text as a translation engine reads it best. An engine learnt from plain modern text, and marks that text leaves out
 * make it read words it never saw (Round 3 of the language readiness report, 14 Dec 2026):
 *  - Arabic: children's books write every vowel mark (هَذِهِ الكَنْزَةُ), news text does not. "أنا أقطع الملفوف" with
 *    its vowel marks came out as "I'm cutting the file", without them "I'm cutting cabbage": 5 of 12 sentences not
 *    used before were right with the marks, 10 of 12 without.
 *  - Every language: a soft hyphen, a zero-width space or a byte order mark inside a word splits it for the engine.
 *    A no-break space is a space.
 * Only what the engine reads changes: the reader sees the text as printed.
 */
import { toSimplified } from '../text/simplified';

/** Arabic vowel marks (fatḥa, ḍamma, kasra and their doubled forms, sukūn, shadda), the dagger alif and the stretching tatweel. */
const ARABIC_VOWEL_MARKS = /[ً-ْٰـ]/gu;
/** Characters that print nothing but split a word: soft hyphen, zero-width space, byte order mark / zero-width no-break space. */
const INVISIBLE = /[­​﻿]/gu;
/** No-break spaces: narrow and wide. */
const NO_BREAK_SPACE = /[  ]/gu;

/** The text as every translation engine should read it, for a text in `from`. */
export function asEngineReadsIt(text: string, from: string): string {
  const plain = text.replace(INVISIBLE, '').replace(NO_BREAK_SPACE, ' ');
  return primary(from) === 'ar' ? plain.replace(ARABIC_VOWEL_MARKS, '') : plain;
}

/** The text as the on-device models read it: also Chinese in Simplified characters, since the model knows no other. */
export function asModelReadsIt(text: string, from: string): string {
  const clean = asEngineReadsIt(text, from);
  return primary(from) === 'zh' ? toSimplified(clean) : clean;
}

const primary = (language: string) => language.toLowerCase().split('-')[0] ?? '';
