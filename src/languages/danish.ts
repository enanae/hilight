import { describe } from './describe';
import { wordSet } from './word-set';

export const DANISH = describe({
  code: 'da',
  offered: {
    name: 'Danish',
    starterBook: { title: 'Fortællinger fra Global Storybooks', author: 'African Storybook', file: 'da.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Den hurtige brune ræv springer over den dovne hund.',
      words: ['ræv', 'hund'],
      letters: 'Aa',
    },
    definitionScore: { fit: 92, misleading: 3, measured: '2026-12-29' },
    phraseScore: { right: 95, misleading: 2.5, missed: 3.3, grammar: true, measured: '2026-12-29' },
    formExample: ['gik', 'gå'],
  },
  writing: {
    commonWords: 'og i det som en er på af for med til den ikke har de jeg om var så han hun et at',
    wordsUnlikeNeighbour: { neighbour: 'nb', words: 'af at mig dig sig nu efter noget blev havde lidt hende hvad mod' },
    headingWords: { chapter: ['kapitel'], part: ['del'] },
  },
  words: {
    titlesWithFullStop: ['Hr', 'Dr', 'Prof'],
  },
  dictionaryForm: {
    askedForAForm: 'the table first',
    genitiveS: 'in the table',
    // Before the reform of 1948.
    olderSpellings: {
      changes: [{ from: 'aa', to: 'å' }],
      first: { skulde: 'skulle', vilde: 'ville' },
      hallmarks: new Set(['paa', 'saa', 'naar', 'faa', 'gaa', 'staa', 'maatte', 'ogsaa', 'skulde', 'vilde', 'aar', 'haand', 'laa', 'saae', 'blaa']),
    },
    joinedWords: {
      dividedAt: 'letters',
      linkers: ['s', 'e'],
      // Not ur (a clock), bi (a bee: bikube) or gen (a gene: gensplejset), which start joined words as often as the prefix does.
      prefixes: new Set(['u', 'und', 'mis', 'van', 'be', 'sam']),
      suffixes: new Set(['hed', 'løs']),
      linkingSAfter: ['ing', 'hed', 'tion', 'dom', 'else', 'skab', 'tet', 'handel'],
      verbalNoun: /^else(?:n|r|rne|rna|ne)?s?$/u,
      nounEndings: ['', 'en', 'et', 'n', 'er', 'r', 'ene', 'ne', 'e'],
      nameGenitives: ['s'],
      namesLikeTwoWords: true,
      mostlyMissingFromTable: true,
    },
    separateParticles: {
      stand: 'after the verb',
      particles: wordSet('af bort efter fast fra frem hjem igen ind løs med ned om op over på sammen til tilbage ud væk'),
      mayStandBetween: wordSet('den ikke aldrig også altid bare jo nok vel'),
      alsoPrepositions: wordSet('af efter fra med om over på til'),
    },
  },
  definitions: {
    nameOnWiktionary: 'Danish',
    adjectives: 'before the noun',
  },
});
