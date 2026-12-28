import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const UKRAINIAN = describeReading({
  code: 'uk',
  phrases: {
    verbs: {
      infinitive: /(?:ти|тися|тись)$/u,
      subjects: ['я', 'ти', 'він', 'вона', 'воно', 'ми', 'ви', 'вони'],
      auxiliaries: [],
    },
    // "брав участь" is брати участь, "звернула увагу" звернути увагу.
    expressionMatching: { anyFormOfFirstWord: true, onlyVerbsInAnyForm: true },
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: { 'не-': 'not' },
    comparison: {
      comparative: [{ takenOff: 2, endings: wordSet('а е і ого ої ому ій у ою им ими их ім') }],
      superlative: [{ takenOff: 2, endings: wordSet('а е і ого ої ому ій у ою им ими их ім') }],
      bySpelling: { adverbs: /[ое]$/u, comparative: /^(?!най).+(?:ш|щ|жч)е$/u, superlative: /^най.+(?:ш|щ|жч)е$/u },
      little: wordSet('мало'),
    },
  },
});
