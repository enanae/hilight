import { describeReading } from './describe';

export const FINNISH = describeReading({
  code: 'fi',
  phrases: {
    expressionMatching: { anyFormOfFirstWord: true },
    verbs: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: { '-ton': 'without', '-tön': 'without' },
  },
  practice: {
    nounsHaveGender: 'no',
  },
});
