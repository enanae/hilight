import { describe } from './describe';
import { STRESS_MARKS } from './stress-marks';

export const UKRAINIAN = describe({
  code: 'uk',
  offered: {
    name: 'Ukrainian',
    starterBook: { title: 'Історії з Африки', author: 'Африканська книга історій', file: 'uk.epub', levels: [5, 10, 8, 4, 2] },
    fewBooksOnGutenberg: 'yes',
    sample: {
      sentence: 'Швидка руда лисиця перестрибує через ледачого собаку.',
      words: ['лисиця', 'собака'],
      wordsInSentence: ['лисиця', 'собаку'],
      letters: 'Аа',
    },
    // 24 Dec 2026, the first measurement: 440 words of 45 sentences, each from another document (UD Ukrainian IU: news, law,
    // fiction, letters and web posts), judged by readers who had not built the definitions. Names are left out.
    // The definitions written later that day are not counted here: on other text (317 words of translated news) they went
    // from 94 / 2 to 94 / 1, but the judge was the one who had written them, who counts more kindly.
    definitionScore: { fit: 84, misleading: 4, measured: '2026-12-24' },
    phraseScore: 'not checked',
  },
  writing: {
    savedSpelling: { marksLeftOut: { marks: STRESS_MARKS, name: 'stress marks' } },
    commonWords: 'no',
    alphabet: 'Cyrillic',
    ownLetters: { letters: /[іїєґ]/iu },
    headingWords: { chapter: ['розділ'], part: ['частина'] },
  },
  words: {
    hyphenJoins: 'yes',
  },
  dictionaryForm: {
    declinedParticiples: {
      kinds: [
        // створеної, відкритих, зроблені, пов'язаного.
        { stem: /(?:[еая]н|т)$/u, endings: ['а', 'е', 'і', 'ого', 'ому', 'им', 'ім', 'ої', 'ій', 'у', 'ою', 'их', 'ими'], first: 'ий' },
      ],
      verb: /ти(?:ся|сь)?$/u,
    },
    nameEndings: [
      ['ією', 'ія'],
      ['еєю', 'ея'],
      ['ові', ''],
      ['еві', 'ь', ''],
      ['єві', 'й'],
      ['ії', 'ія', 'ій'],
      ['ію', 'ія', 'ій'],
      ['ій', 'ія'],
      ['еї', 'ея', 'ей'],
      ['зі', 'га', 'за', 'з'],
      ['ці', 'ка', 'ця', 'ць'],
      ['сі', 'са', 'с', 'ха'],
      ['ою', 'а'],
      ['ею', 'я', 'а', 'ея'],
      ['ом', '', 'о'],
      ['ем', 'ь', ''],
      ['єм', 'й'],
      ['аю', 'ай', 'ая'],
      ['ю', 'я', 'ь', 'й'],
      ['я', 'й', 'ь'],
      ['и', 'а', ''],
      ['і', 'а', '', 'ь'],
      ['лу', 'ло', 'л', 'ла'],
      ['ку', 'ка', 'ко', 'к'],
      ['у', 'а', ''],
      ['ла', 'ло', 'л'],
      ['ка', 'ко', 'к'],
      ['ва', 'в', 'во'],
      ['а', ''],
    ],
    missingFromTable: 'verbs with -ся',
  },
  definitions: {
    nameOnWiktionary: 'Ukrainian',
    adjectives: 'before the noun',
  },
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
  },
});
