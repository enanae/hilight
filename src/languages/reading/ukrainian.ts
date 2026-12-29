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
    nameEndings: [
      'ією ія', 'еєю ея', 'ові -', 'еві ь -', 'єві й', 'ії ія ій', 'ію ія ій', 'ій ія', 'еї ея ей', 'зі га за з',
      'ці ка ця ць', 'сі са с ха', 'ою а', 'ею я а ея', 'ом - о', 'ем ь -', 'єм й', 'аю ай ая', 'ю я ь й', 'я й ь',
      'и а -', 'і а - ь', 'лу ло л ла', 'ку ка ко к', 'у а -', 'ла ло л', 'ка ко к', 'ва в во', 'а -',
    ],
    smallWordsAfterHyphen: ['но', 'таки', 'то', 'бо'],
    prefixesAndEndings: { 'не-': 'not' },
    comparison: {
      comparative: [{ takenOff: 2, endings: wordSet('а е і ого ої ому ій у ою им ими их ім') }],
      superlative: [{ takenOff: 2, endings: wordSet('а е і ого ої ому ій у ою им ими их ім') }],
      bySpelling: { adverbs: /[ое]$/u, comparative: /^(?!най).+(?:ш|щ|жч)е$/u, superlative: /^най.+(?:ш|щ|жч)е$/u },
      little: wordSet('мало'),
    },
  },
});
