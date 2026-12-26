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
    // 24 Dec 2026: 289 words of news and web text (UD Japanese GSD), after the round on words after numbers and word
    // endings. The version before it was 86 / 6 on the same words.
    definitionScore: { fit: 89, misleading: 3, measured: '2026-12-24' },
    phraseScore: { right: 84, misleading: 16, missed: 10, grammar: true, measured: '2026-12-17' },
  },
  writing: {
    bookFont: { family: 'Zen Old Mincho', sample: 'あ' },
    readingAboveCharacters: 'characters alone',
    spacesBetweenWords: 'no',
    quotationMarks: ['「', '」'],
    commonWords: 'no',
    markSideInVerticalText: 'left',
    alphabet: 'Chinese characters and kana',
    ownLetters: { letters: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, leastShare: 0.1 },
    headingWords: 'around the number',
  },
  words: {
    needsLanguagePack: 'yes',
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
    afterDividing: 'leave out printed readings',
    smallerWords: 'its characters',
  },
  dictionaryForm: {
    lastVerb: /^[\p{Script=Han}\p{Script=Hiragana}]{3,}$/u,
  },
  definitions: {
    nameOnWiktionary: 'Japanese',
  },
  phrases: {
    manyShortWords: 'yes',
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
    patternEndsInsideWord: 'yes',
  },
  wordPage: {
    historyThroughCharacters: 'as printed',
    measureWords: 'not checked',
    wholeSentenceInPanel: 'yes',
    prefixesAndEndings: 'not checked',
  },
  practice: {
    chooseForm: 'not checked',
    nounsHaveGender: 'no',
  },
});
