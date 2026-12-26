import { VIETNAMESE_FAMILY_WORDS } from '../vietnamese-family-words';
import { describeReading } from './describe';

export const VIETNAMESE = describeReading({
  code: 'vi',
  phrases: {
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    familyWordsForYou: VIETNAMESE_FAMILY_WORDS,
    measureWords: 'yes',
    prefixesAndEndings: 'not checked',
    saidTwice: 'softer',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
