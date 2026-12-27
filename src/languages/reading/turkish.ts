import { describeReading } from './describe';

export const TURKISH = describeReading({
  code: 'tr',
  phrases: {
    expressionMatching: { anyFormOfLastVerb: /\p{L} \p{L}*m[ae]k$/u },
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
