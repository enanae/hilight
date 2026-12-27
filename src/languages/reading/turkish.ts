import { describeReading } from './describe';

export const TURKISH = describeReading({
  code: 'tr',
  phrases: {
    expressionMatching: { anyFormOfFirstWord: true, onlyVerbsInAnyForm: true },
    verbs: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: { '-siz': 'without', '-sız': 'without', '-suz': 'without', '-süz': 'without' },
  },
  practice: {
    chooseForm: 'not checked',
    nounsHaveGender: 'no',
  },
});
