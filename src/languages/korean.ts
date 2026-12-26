import { describe } from './describe';

export const KOREAN = describe({
  code: 'ko',
  offered: {
    name: 'Korean',
    starterBook: { title: '아프리카 이야기', author: '아프리카 그림책', file: 'ko.epub', levels: [5, 10, 8, 4, 2] },
    fewBooksOnGutenberg: 'yes',
    sample: {
      sentence: '빠른 갈색 여우가 게으른 개를 뛰어넘습니다.',
      words: ['여우', '개'],
      letters: '가',
    },
  },
  writing: {
    bookFont: { family: 'Noto Serif KR', sample: '한' },
    commonWords: 'no',
  },
  words: {
    needsLanguagePack: 'yes',
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
  },
  dictionaryForm: {
    // A dictionary form ends in 다: 돌아가다, 혼인하다.
    lastVerb: /^\p{Script=Hangul}{2,}다$/u,
  },
  definitions: {
    nameOnWiktionary: 'Korean',
    askForPageAtOnce: { value: 'yes', measured: '2026-11' },
  },
  phrases: {
    manyShortWords: 'yes',
  },
  wordPage: {
    historyThroughCharacters: 'as Hanja',
    measureWords: 'not checked',
  },
  practice: {
    chooseForm: 'not checked',
    nounsHaveGender: 'no',
  },
});
