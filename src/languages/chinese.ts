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
    definitionScore: { fit: 93, misleading: 5, measured: '2026-12-29' },
    phraseScore: { right: 90, misleading: 7.5, missed: 3.3, grammar: true, measured: '2026-12-29' },
  },
  writing: {
    bookFont: { family: 'Noto Serif SC', sample: '中' },
    twoSetsOfCharacters: 'yes',
    readingAboveCharacters: 'words',
    spacesBetweenWords: 'no',
    quotationMarks: ['「', '」'],
    commonWords: 'no',
    markSideInVerticalText: 'right',
    alphabet: 'Chinese characters and kana',
    headingWords: 'around the number',
  },
  words: {
    needsLanguagePack: 'yes',
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
    suggestNames: 'yes',
    smallerWords: 'its characters',
  },
  definitions: {
    nameOnWiktionary: 'Chinese',
    askForPageAtOnce: { value: 'yes', measured: '2026-11' },
  },
});
