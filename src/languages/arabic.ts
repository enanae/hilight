import { ARABIC_MARKS } from '../text/arabic-marks';
import { describe } from './describe';

export const ARABIC = describe({
  code: 'ar',
  offered: {
    name: 'Arabic',
    starterBook: { title: 'قصص من أفريقيا', author: 'كتب القصص الأفريقية', file: 'ar.epub', levels: [5, 10, 8, 4, 2] },
    fewBooksOnGutenberg: 'yes',
    sample: {
      sentence: 'الثعلب البني السريع يقفز فوق الكلب الكسول.',
      words: ['الثعلب', 'الكلب'],
      letters: 'أب',
    },
  },
  writing: {
    savedSpelling: { marksLeftOut: { marks: ARABIC_MARKS, name: 'vowel marks' } },
    bookFont: { family: 'Scheherazade New', sample: 'ب' },
    rightToLeft: 'yes',
    commonWords: 'no',
  },
  words: {
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
  },
  definitions: {
    nameOnWiktionary: 'Arabic',
    searchFindsForm: { value: 'no', measured: '2026-11' },
  },
  practice: {
    chooseForm: 'not checked',
  },
});
