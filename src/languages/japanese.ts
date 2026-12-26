import { describe } from './describe';

export const JAPANESE = describe({
  code: 'ja',
  offered: {
    name: 'Japanese',
    starterBook: { title: 'アフリカのお話', author: 'アフリカの絵本', file: 'ja.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: '素早い茶色の狐がのろまな犬を飛び越える。',
      words: ['狐', '犬'],
      letters: '字',
    },
  },
  writing: {
    bookFont: { family: 'Zen Old Mincho', sample: 'あ' },
    readingAboveCharacters: 'characters alone',
    spacesBetweenWords: 'no',
    quotationMarks: ['「', '」'],
    commonWords: 'no',
    markSideInVerticalText: 'left',
  },
  words: {
    needsLanguagePack: 'yes',
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
  },
  dictionaryForm: {
    lastVerb: /^[\p{Script=Han}\p{Script=Hiragana}]{3,}$/u,
  },
  definitions: {
    nameOnWiktionary: 'Japanese',
  },
  phrases: {
    manyShortWords: 'yes',
  },
  wordPage: {
    historyThroughCharacters: 'as printed',
    measureWords: 'not checked',
    wholeSentenceInPanel: 'yes',
  },
  practice: {
    chooseForm: 'not checked',
    nounsHaveGender: 'no',
  },
});
