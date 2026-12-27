import { describeReading } from './describe';

/** Before these words "की" is a form of करना, to do ("मदद की और", "चर्चा की गई"), and not the word for "of". */
const KI_IS_DID = new Set(['और', 'लेकिन', 'क्योंकि', 'कि', 'तो', 'पर', 'जब', 'ताकि', 'है', 'हैं', 'थी', 'थीं', 'हो', 'होगी', 'गई', 'गयी', 'गईं', 'जा', 'जाती', 'जाए', 'जाएगी', 'जानी']);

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
    expressionMatching: { anyFormOfLastVerb: /\p{L}\p{M}* [\p{L}\p{M}]+ना$/u, lastVerbOnlyBefore: { 'की': KI_IS_DID } },
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: 'not checked',
  },
});
