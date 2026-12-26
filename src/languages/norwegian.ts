import { byGender } from './by-gender';
import { describe } from './describe';
import { NORWEGIAN_OLDER_SPELLINGS } from './norwegian-older-spellings';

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
  },
  writing: {
    commonWords: 'og i det som en er på av for med til den ikke har de jeg om var så han hun et å',
    wordsUnlikeNeighbour: { neighbour: 'da', words: 'av å meg deg seg nå etter noe ble hadde litt henne hva mot' },
  },
  dictionaryForm: {
    genitiveS: 'not in the table',
    olderSpellings: NORWEGIAN_OLDER_SPELLINGS,
  },
  definitions: {
    nameOnWiktionary: 'Norwegian Bokmål',
    secondNameOnWiktionary: { code: 'nn', name: 'Norwegian Nynorsk' },
    searchFindsForm: { value: 'no', measured: '2026-11' },
  },
  wordPage: {
    articles: { one: byGender({ m: 'en', f: 'ei', n: 'et' }), several: 'no' },
  },
});
