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
  },
  writing: {
    savedSpelling: { marksLeftOut: { marks: STRESS_MARKS, name: 'stress marks' } },
    commonWords: 'no',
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
  },
  definitions: {
    nameOnWiktionary: 'Ukrainian',
  },
});
