import { describe } from './describe';
import { VIETNAMESE_FAMILY_WORDS } from './vietnamese-family-words';

export const VIETNAMESE = describe({
  code: 'vi',
  offered: {
    name: 'Vietnamese',
    starterBook: { title: 'Truyện từ Global Storybooks', author: 'African Storybook', file: 'vi.epub', levels: [5, 10, 8, 4, 2] },
    fewBooksOnGutenberg: 'yes',
    sample: {
      sentence: 'Con cáo nâu nhanh nhẹn nhảy qua con chó lười.',
      words: ['cáo', 'chó'],
      letters: 'Aa',
    },
    // 25 Dec 2026: 283 words of news (NTREX), after short definitions of common words. Round 1 was 327 words of other text.
    definitionScore: { fit: 94, misleading: 3, measured: '2026-12-25' },
    phraseScore: { right: 79, misleading: 10, missed: 9.5, grammar: true, measured: '2026-12-17' },
  },
  writing: {
    commonWords: 'và của là có không một những được người cho trong với các này đã khi như thì mà để',
    headingWords: { chapter: ['chương'], part: ['phần'] },
  },
  words: {
    afterDividing: 'join syllables',
  },
  definitions: {
    nameOnWiktionary: 'Vietnamese',
  },
  phrases: {
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    familyWordsForYou: VIETNAMESE_FAMILY_WORDS,
    measureWords: 'yes',
    prefixesAndEndings: 'not checked',
    saidTwice: 'softer',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
