import { describeReading } from './describe';

export const INDONESIAN = describeReading({
  code: 'id',
  phrases: {
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    measureWords: 'not checked',
    prefixesAndEndings: { 'ber-': 'having, doing', 'ter-': 'most; done by chance', 'se-': 'one, the same', 'tak-': 'not' },
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
