import { describeReading } from './describe';

export const HINDI = describeReading({
  code: 'hi',
  phrases: {
    // "कहते हैं कि" is people say that; "वे कहते हैं", they say.
    notThisPhrase: {
      onlyAtStart: new Set(['कहते हैं']),
      // "कोई बात नहीं करना" is to say nothing.
      notBefore: { 'कोई बात नहीं': new Set(['करना', 'करनी', 'करते', 'करता', 'करती', 'की', 'करेंगे', 'करेगा', 'करूँगा']) },
    },
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: 'not checked',
  },
});
