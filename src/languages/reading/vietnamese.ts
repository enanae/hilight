import { VIETNAMESE_FAMILY_WORDS } from '../vietnamese-family-words';
import { describeReading } from './describe';

export const VIETNAMESE = describeReading({
  code: 'vi',
  phrases: {
    verbs: 'not checked',
    // "cũng được cấp" is "was also given"; "cũng được" that is fine too.
    notThisPhrase: { onlyAtEnd: new Set(['cũng được', 'nữa là']) },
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
