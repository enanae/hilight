import { describeReading } from './describe';

export const THAI = describeReading({
  code: 'th',
  phrases: {
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    measureWords: 'yes',
    prefixesAndEndings: 'not checked',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
