import { describe } from './describe';
import { NORWEGIAN_OLDER_SPELLINGS } from './norwegian-older-spellings';
import { wordSet } from './word-set';

export const NORWEGIAN = describe({
  code: 'nb',
  offered: {
    name: 'Norwegian',
    starterBook: { title: 'Fortellinger fra Global Storybooks', author: 'African Storybook', file: 'nb.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Den raske brune reven hopper over den late hunden.',
      words: ['rev', 'hund'],
      wordsInSentence: ['reven', 'hunden'],
      letters: 'Aa',
    },
    definitionScore: { fit: 93, misleading: 2, measured: '2026-12-24' },
    phraseScore: { right: 95, misleading: 2.5, missed: 6.25, grammar: true, measured: '2026-12-17' },
    formExample: ['gikk', 'gå'],
  },
  writing: {
    commonWords: 'og i det som en er på av for med til den ikke har de jeg om var så han hun et å',
    wordsUnlikeNeighbour: { neighbour: 'da', words: 'av å meg deg seg nå etter noe ble hadde litt henne hva mot' },
    headingWords: { chapter: ['kapittel'], part: ['del'] },
  },
  words: {
    titlesWithFullStop: ['Hr', 'Dr', 'Prof'],
  },
  dictionaryForm: {
    askedForAForm: 'the table first',
    genitiveS: 'not in the table',
    olderSpellings: NORWEGIAN_OLDER_SPELLINGS,
    joinedWords: {
      dividedAt: 'letters',
      linkers: ['s', 'e'],
      // Not ur, a clock: urmaker (check of each language, 18 Dec 2026).
      prefixes: new Set(['u', 'unn', 'mis', 'van', 'be', 'gjen', 'sam', 'bi']),
      suffixes: new Set(['het', 'løs']),
      linkingSAfter: ['ing', 'het', 'sjon', 'dom', 'else', 'skap', 'tet', 'nad', 'handel'],
      verbalNoun: /^else(?:n|r|rne|rna|ne)?s?$/u,
      nounEndings: ['', 'en', 'et', 'a', 'er', 'r', 'ene', 'ne', 'e', 'n'],
      nameGenitives: ['s'],
      namesLikeTwoWords: true,
      mostlyMissingFromTable: true,
      recordedSplits: true,
    },
    separateParticles: {
      stand: 'after the verb',
      particles: wordSet('av bort etter fast fra fram frem hjem igjen igjennom inn løs med ned om opp over på sammen til tilbake unna ut vekk'),
      mayStandBetween: wordSet('den ikke ikkje aldri også alltid bare jo nok vel'),
      alsoPrepositions: wordSet('av etter fra med om over på til'),
    },
  },
  definitions: {
    nameOnWiktionary: 'Norwegian Bokmål',
    secondNameOnWiktionary: { code: 'nn', name: 'Norwegian Nynorsk' },
    searchFindsForm: { value: 'no', measured: '2026-11' },
    adjectives: 'before the noun',
    // Also "et stort tre", Nynorsk "eit tre": "Under et tre sitter en rev" was "three" (26 Dec 2026).
    nounLikeNumber: { noun: 'tre', after: /(?<!\p{L})ei?t\s+(?:\p{L}+t\s+|lite\s+)?$/iu },
  },
});
