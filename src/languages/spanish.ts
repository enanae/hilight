import { describe } from './describe';

export const SPANISH = describe({
  code: 'es',
  offered: {
    name: 'Spanish',
    starterBook: { title: 'Cuentos de Global Storybooks', author: 'African Storybook', file: 'es.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'El veloz zorro marrón salta sobre el perro perezoso.',
      words: ['zorro', 'perro'],
      letters: 'Aa',
    },
    definitionScore: { fit: 97, misleading: 1, measured: '2026-12-29' },
    phraseScore: { right: 97.5, misleading: 0, missed: 2.2, grammar: true, measured: '2026-12-29' },
    formExample: ['fuimos', 'ir'],
  },
  writing: {
    commonWords: 'el la los las de que y en un una por con para del se no su al lo como más pero sus le ya era muy',
    headingWords: { chapter: ['capítulo', 'capitulo'], part: ['parte', 'libro'] },
    capitalsInLongNames: 'yes',
  },
  words: {
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    hyphenJoins: 'no',
    smallWordsInNames: ['de', 'del', 'la', 'las', 'los'],
    titlesWithFullStop: ['Sr', 'Sra', 'Srta', 'Sres', 'Dr', 'Dña', 'Dn'],
  },
  dictionaryForm: {
    joinedPronouns: {
      pronouns: [
        ['nos', 'us, to us'],
        ['les', 'them, to them'],
        ['las', 'them'],
        ['los', 'them'],
        ['os', 'you all, to you all'],
        ['le', 'him, her, to him, to her'],
        ['la', 'it, her'],
        ['lo', 'it, him'],
        ['me', 'me, to me'],
        ['te', 'you, to you'],
        ['se', 'himself, herself, themselves'],
      ],
      withHyphen: false,
      takenOffForTheTable: true,
      infinitive: /(?:ar|er|ir|ír)$/u,
    },
  },
  definitions: {
    nameOnWiktionary: 'Spanish',
    askForPageAtOnce: { value: 'no', measured: '2026-11' },
    adjectives: 'some before the noun',
    articleNotPronoun: 'after a preposition',
  },
});
