import { describe } from './describe';
import { STRESS_MARKS } from './stress-marks';

export const RUSSIAN = describe({
  code: 'ru',
  offered: {
    name: 'Russian',
    starterBook: { title: 'Истории из Африки', author: 'Африканская книга историй', file: 'ru.epub', levels: [5, 8, 2, 1, 1] },
    sample: {
      sentence: 'Быстрая коричневая лиса перепрыгивает через ленивую собаку.',
      words: ['лиса', 'собака'],
      wordsInSentence: ['лиса', 'собаку'],
      letters: 'Аа',
    },
    definitionScore: { fit: 89, misleading: 4, measured: '2026-12-24' },
    phraseScore: { right: 99, misleading: 1, missed: 4, grammar: true, measured: '2026-12-15' },
  },
  writing: {
    savedSpelling: { marksLeftOut: { marks: STRESS_MARKS, name: 'stress marks' } },
    commonWords: 'no',
    alphabet: 'Cyrillic',
    ownLetters: { letters: /[ыэёъ]/iu },
    headingWords: { chapter: ['глава'], part: ['часть'] },
  },
  words: {
    hyphenJoins: 'yes',
  },
  dictionaryForm: {
    declinedParticiples: {
      kinds: [
        // смотрящих, вошедшего; with -ся: отличающимся.
        { stem: /[щш]$/u, endings: ['ая', 'ее', 'ие', 'его', 'ему', 'им', 'ем', 'ей', 'ую', 'ею', 'их', 'ими'], first: 'ий' },
        { stem: /[щш]$/u, endings: ['аяся', 'ееся', 'иеся', 'егося', 'емуся', 'имся', 'емся', 'ейся', 'уюся', 'еюся', 'ихся', 'имися'], first: 'ийся' },
        // построенные, открытых, любимыми.
        { stem: /(?:нн|т|[еио]м)$/u, endings: ['ая', 'ое', 'ые', 'ого', 'ому', 'ым', 'ом', 'ой', 'ую', 'ою', 'ых', 'ыми'], first: 'ый' },
        // The short forms: построен, построена, открыто.
        { stem: /[аеёия]н$/u, endings: ['', 'а', 'о', 'ы'], first: 'ный' },
        { stem: /(?:т|[еио]м)$/u, endings: ['', 'а', 'о', 'ы'], first: 'ый', shortest: 4 },
      ],
      verb: /(?:ть|ти|чь)(?:ся|сь)?$/u,
    },
    nameEndings: [
      ['ией', 'ия'],
      ['ии', 'ия', 'ий'],
      ['ию', 'ия', 'ий'],
      ['ее', 'ея', 'ей'],
      ['ею', 'ея', 'ей'],
      ['ой', 'а'],
      ['ей', 'я', 'а'],
      ['ом', '', 'о'],
      ['ем', 'ь', 'й', ''],
      ['аю', 'ай', 'ая'],
      ['ае', 'ай', 'ая'],
      ['ю', 'я', 'ь', 'й'],
      ['я', 'й', 'ь'],
      ['ы', 'а', ''],
      ['и', 'а', 'я', 'ь'],
      ['е', 'а', '', 'ь'],
      ['у', 'а', ''],
      ['ва', 'в', 'во'],
      ['а', ''],
    ],
    otherSpellings: 'without the dots of ё',
  },
  definitions: {
    nameOnWiktionary: 'Russian',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
    adjectives: 'before the noun',
  },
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
  },
});
