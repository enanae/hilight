import { byGender } from './by-gender';
import { describe } from './describe';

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
  },
  writing: {
    commonWords: 'og i det som en er på af for med til den ikke har de jeg om var så han hun et at',
    wordsUnlikeNeighbour: { neighbour: 'nb', words: 'af at mig dig sig nu efter noget blev havde lidt hende hvad mod' },
  },
  dictionaryForm: {
    genitiveS: 'in the table',
    // Before the reform of 1948.
    olderSpellings: {
      changes: [{ from: 'aa', to: 'å' }],
      first: { skulde: 'skulle', vilde: 'ville' },
      hallmarks: new Set(['paa', 'saa', 'naar', 'faa', 'gaa', 'staa', 'maatte', 'ogsaa', 'skulde', 'vilde', 'aar', 'haand', 'laa', 'saae', 'blaa']),
    },
  },
  definitions: {
    nameOnWiktionary: 'Danish',
  },
  wordPage: {
    articles: { one: byGender({ n: 'et', c: 'en' }), several: 'no' },
  },
});
