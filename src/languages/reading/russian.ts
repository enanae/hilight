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
    nameEndings: [
      'ией ия', 'ии ия ий', 'ию ия ий', 'ее ея ей', 'ею ея ей', 'ой а', 'ей я а',
      // Советском is an adjective, not a town (Советск).
      'ском', 'ом - о', 'ем ь й -', 'аю ай ая', 'ае ай ая', 'ю я ь й', 'я й ь', 'ы а -', 'и а я ь', 'е а - ь',
      'у а -', 'ва в во', 'а -',
    ],
    smallWordsAfterHyphen: ['ка', 'таки', 'то'],
    prefixesAndEndings: { 'не-': 'not' },
    comparison: {
      // умнее, чаще, проще; крупнейший, величайшие.
      bySpelling: { adverbs: /[ое]$/u, adjectivesToo: true, comparative: /(?:ее|ей|[шжчщ]е)$/u, superlative: /(?:ейш|айш)(?:ий|его|ему|им|ем|ая|ей|ую|ее|ие|их|ими)$/u },
      little: wordSet('мало'),
    },
  },
});
