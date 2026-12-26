import { ARABIC_MARKS } from '../text/arabic-marks';
import { describe } from './describe';
import { wordSet } from './word-set';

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
    // 24 Dec 2026: 347 words of 18 news articles from this summer, after the second round (plain definitions of common
    // words, and words cut in the wrong place). The version before it was 87 / 6 on the same words. The first round
    // measured 84 / 5 on other text.
    definitionScore: { fit: 93, misleading: 4, measured: '2026-12-25' },
    phraseScore: 'not checked',
  },
  writing: {
    savedSpelling: { marksLeftOut: { marks: ARABIC_MARKS, name: 'vowel marks' } },
    bookFont: { family: 'Scheherazade New', sample: 'ب' },
    rightToLeft: 'yes',
    commonWords: 'no',
    alphabet: 'Arabic',
    headingWords: { chapter: ['الفصل'], part: ['الجزء'] },
    shortVowelsLeftOut: 'yes',
  },
  words: {
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
  },
  dictionaryForm: {
    otherSpellings: 'without hamza',
  },
  definitions: {
    nameOnWiktionary: 'Arabic',
    searchFindsForm: { value: 'no', measured: '2026-11' },
    nounsForActs: 'yes',
  },
  phrases: {
    grammarWords: wordSet(`
      في من إلى الى على عن مع عند لدى منذ حتى بين نحو دون
      و ف ب ل ك أن ان إن أو او ثم بل لكن لأن إذا اذا لو كي
      لا ما لم لن قد سوف
      هو هي هم هن هما أنا انا أنت انت نحن أنتم
      هذا هذه ذلك تلك هؤلاء أولئك الذي التي الذين اللذان اللتان
      كل بعض غير
      كان كانت كانوا يكون تكون
    `),
    commonestWords: wordSet(`
      قال يقول كان يكون جاء ذهب رأى أخذ جعل
      شيء يوم سنة رجل امرأة حياة عالم كبير صغير جديد أول كثير
    `),
    verbs: 'not checked',
    expressionMatching: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: 'not checked',
    besideTheWord: 'root',
  },
  practice: {
    chooseForm: 'not checked',
  },
});
