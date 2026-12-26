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
  },
  writing: {
    commonWords: 'và của là có không một những được người cho trong với các này đã khi như thì mà để',
  },
  definitions: {
    nameOnWiktionary: 'Vietnamese',
  },
  wordPage: {
    familyWordsForYou: VIETNAMESE_FAMILY_WORDS,
    measureWords: 'yes',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
