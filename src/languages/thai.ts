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
  },
  writing: {
    savedSpelling: { letterInParts: { parts: THAI_AM_IN_PARTS, whole: '$1\u0E33' } },
    bookFont: { family: 'Noto Sans Thai Looped', sample: 'ก' },
    spacesBetweenWords: 'no',
    commonWords: 'no',
  },
  words: {
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
  },
  definitions: {
    nameOnWiktionary: 'Thai',
  },
  wordPage: {
    measureWords: 'yes',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
