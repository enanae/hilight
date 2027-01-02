import { describeReading } from './describe';

export const JAPANESE = describeReading({
  code: 'ja',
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
    particlesJoinTheWordBefore: 'yes',
    prefixesAndEndings: 'not checked',
  },
  practice: {
    chooseForm: 'not checked',
    nounsHaveGender: 'no',
  },
});
