import { describeReading } from './describe';

export const KOREAN = describeReading({
  code: 'ko',
  phrases: {
    manyShortWords: 'yes',
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    historyThroughCharacters: 'as Hanja',
    measureWords: 'not checked',
    prefixesAndEndings: 'not checked',
    besideTheWord: 'hanja',
  },
  practice: {
    chooseForm: 'not checked',
    nounsHaveGender: 'no',
  },
});
