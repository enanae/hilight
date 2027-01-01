import { describe } from './describe';
import { FINNISH_PARTICIPLES } from './finnish-participles';

/** Finnish endings, alone or one after the other, that are spelled like a word: -nsa "his, her", -kin "too", -neen. */
const ENDINGS_LIKE_WORDS =
  'isi nee ani alla ansa isiin tää taa tama tämä siin taan naan takaan säkään siä asi ien ina sia enä kaa tii tän jaan leen ineen teen silla siksi ' +
  'rikin sinkin jakin sakin tikin okin näkin täkin tokin nakin säkin kosta tuttuaan';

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
    definitionScore: { fit: 94, misleading: 2, measured: '2026-12-29' },
    phraseScore: { right: 100, misleading: 0, missed: 4.3, grammar: true, measured: '2026-12-29' },
  },
  writing: {
    commonWords: 'ja on ei se että oli hän mutta kun niin myös ole mitä joka tämä kuin olen sen nyt vain',
    headingWords: { chapter: ['kappale', 'luku'], part: ['osa'] },
  },
  dictionaryForm: {
    askedForAForm: 'the table first',
    declinedParticiples: FINNISH_PARTICIPLES,
    joinedWords: {
      dividedAt: 'letters',
      // syksy|päivä, kirja-n-kansi: a first part is in its dictionary form or in the genitive.
      linkers: ['n'],
      // Endings: tulvaansa is "into its flood", not tulva + ansa "trap". In UD Finnish TDT
      // these stood 63 times at the end of a word that is no compound, and 3 times at the end of one (27 Dec 2026).
      suffixes: new Set(ENDINGS_LIKE_WORDS.split(' ')),
      onlyPartsInTheTable: true,
      nameGenitives: ['n'],
    },
  },
  definitions: {
    nameOnWiktionary: 'Finnish',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
  },
});
