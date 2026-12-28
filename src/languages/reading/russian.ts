import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const RUSSIAN = describeReading({
  code: 'ru',
  phrases: {
    verbs: {
      infinitive: /(?:ть|ться|ти|тись|чь|чься)$/u,
      subjects: ['я', 'ты', 'он', 'она', 'оно', 'мы', 'вы', 'они'],
      auxiliaries: [],
    },
    // "тем есть" is no то есть, "that is": only a verb's expression is found in another form (held-out Russian, 14 Dec).
    expressionMatching: { anyFormOfFirstWord: true, onlyVerbsInAnyForm: true },
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: { 'не-': 'not' },
    comparison: {
      // умнее, чаще, проще; крупнейший, величайшие.
      bySpelling: { adverbs: /[ое]$/u, adjectivesToo: true, comparative: /(?:ее|ей|[шжчщ]е)$/u, superlative: /(?:ейш|айш)(?:ий|его|ему|им|ем|ая|ей|ую|ее|ие|их|ими)$/u },
      little: wordSet('мало'),
    },
  },
});
