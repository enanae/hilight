import { describe } from './describe';
import { FINNISH_PARTICIPLES } from './finnish-participles';

export const FINNISH = describe({
  code: 'fi',
  offered: {
    name: 'Finnish',
    starterBook: { title: 'Opiskelijan hetkiä', author: 'VIERKO 2 -hanke', file: 'fi.epub', stories: 21 },
    sample: {
      sentence: 'Nopea ruskea kettu hyppää laiskan koiran yli.',
      words: ['kettu', 'koira'],
      wordsInSentence: ['kettu', 'koiran'],
      letters: 'Aa',
    },
  },
  writing: {
    commonWords: 'ja on ei se että oli hän mutta kun niin myös ole mitä joka tämä kuin olen sen nyt vain',
  },
  dictionaryForm: {
    declinedParticiples: FINNISH_PARTICIPLES,
  },
  definitions: {
    nameOnWiktionary: 'Finnish',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
  },
  practice: {
    nounsHaveGender: 'no',
  },
});
