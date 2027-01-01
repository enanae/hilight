import { describeReading } from './describe';

export const CHINESE = describeReading({
  code: 'zh',
  phrases: {
    manyShortWords: 'yes',
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    historyThroughCharacters: 'as printed',
    measureWords: 'yes',
    wholeSentenceInPanel: 'yes',
    prefixesAndEndings: 'not checked',
    saidTwice: 'a little',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
