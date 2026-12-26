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
    // Finnish again on two more novels after the compound and word-ending fix (Pakkala, Lassila: 87 / 5), averaged with the Linnankoski round.
    definitionScore: { fit: 88, misleading: 3, measured: '2026-12-16' },
    phraseScore: { right: 85, misleading: 10, missed: 7, grammar: true, measured: '2026-12-15' },
  },
  writing: {
    commonWords: 'ja on ei se että oli hän mutta kun niin myös ole mitä joka tämä kuin olen sen nyt vain',
    headingWords: { chapter: ['kappale', 'luku'], part: ['osa'] },
  },
  dictionaryForm: {
    declinedParticiples: FINNISH_PARTICIPLES,
    joinedWords: {
      dividedAt: 'letters',
      // syksy|päivä, kirja-n-kansi: a first part is in its dictionary form or in the genitive.
      linkers: ['n'],
      onlyPartsInTheTable: true,
      nameGenitives: ['n'],
    },
  },
  definitions: {
    nameOnWiktionary: 'Finnish',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
  },
  phrases: {
    expressionMatching: { anyFormOfFirstWord: true },
    verbs: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: { '-ton': 'without', '-tön': 'without' },
  },
  practice: {
    nounsHaveGender: 'no',
  },
});
