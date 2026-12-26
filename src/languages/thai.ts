import { describe } from './describe';

/**
 * Thai sara am (ำ) typed as its two parts, nikhahit and sara aa (ํา), as text copied from a PDF often has it, with a
 * tone mark between them or not (ทํา, น้ํา). Unicode's NFC does not join them; Wiktionary and the word list write ำ.
 */
const THAI_AM_IN_PARTS = /\u0E4D([\u0E48-\u0E4B]?)\u0E32/gu;

export const THAI = describe({
  code: 'th',
  offered: {
    name: 'Thai',
    starterBook: { title: 'นิทานจากหลายประเทศ', author: 'มูลนิธิเอเชีย', file: 'th.epub', levels: [8, 9, 8, 0, 3] },
    fewBooksOnGutenberg: 'yes',
    sample: {
      sentence: 'สุนัขจิ้งจอกสีน้ำตาลกระโดดข้ามสุนัขขี้เกียจ',
      words: ['สุนัขจิ้งจอก', 'สุนัข'],
      letters: 'ก',
    },
    // 25 Dec 2026: 300 words of news (NTREX), after the round on names from other languages, everyday words and ได้, ให้, ตัว.
    // The version before it was 81 / 10 on the same words.
    definitionScore: { fit: 92, misleading: 4, measured: '2026-12-25' },
    phraseScore: 'not checked',
  },
  writing: {
    savedSpelling: { letterInParts: { parts: THAI_AM_IN_PARTS, whole: '$1\u0E33' } },
    bookFont: { family: 'Noto Sans Thai Looped', sample: 'ก' },
    spacesBetweenWords: 'no',
    commonWords: 'no',
    alphabet: 'Thai',
    headingWords: { chapter: ['บทที่'], part: ['ภาคที่', 'ภาค'] },
  },
  words: {
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
    afterDividing: 'join compounds',
    smallerWords: 'the words in it',
    sentenceEndsWithSpace: 'yes',
  },
  definitions: {
    nameOnWiktionary: 'Thai',
  },
  phrases: {
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    measureWords: 'yes',
    prefixesAndEndings: 'not checked',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
