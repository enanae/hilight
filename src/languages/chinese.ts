import { describe } from './describe';

export const CHINESE = describe({
  code: 'zh',
  offered: {
    name: 'Chinese',
    starterBook: { title: '非洲故事集', author: '非洲故事書', file: 'zh.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: '敏捷的棕色狐狸跳过了懒惰的狗。',
      words: ['狐狸', '狗'],
      letters: '字',
    },
  },
  writing: {
    bookFont: { family: 'Noto Serif SC', sample: '中' },
    twoSetsOfCharacters: 'yes',
    readingAboveCharacters: 'words',
    spacesBetweenWords: 'no',
    quotationMarks: ['「', '」'],
    commonWords: 'no',
    markSideInVerticalText: 'right',
  },
  words: {
    needsLanguagePack: 'yes',
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
    suggestNames: 'yes',
  },
  definitions: {
    nameOnWiktionary: 'Chinese',
    askForPageAtOnce: { value: 'yes', measured: '2026-11' },
  },
  phrases: {
    manyShortWords: 'yes',
  },
  wordPage: {
    historyThroughCharacters: 'as printed',
    measureWords: 'yes',
    wholeSentenceInPanel: 'yes',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
