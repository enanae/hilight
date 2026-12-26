import { byGender } from './by-gender';
import { describe } from './describe';

export const SWEDISH = describe({
  code: 'sv',
  offered: {
    name: 'Swedish',
    starterBook: { title: 'Berättelser från Global Storybooks', author: 'African Storybook', file: 'sv.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Den snabba bruna räven hoppar över den lata hunden.',
      words: ['räv', 'hund'],
      wordsInSentence: ['räven', 'hunden'],
      letters: 'Aa',
    },
  },
  writing: {
    commonWords: 'och att det som en är på av för med till den inte har de jag om var så han hon ett',
  },
  definitions: {
    nameOnWiktionary: 'Swedish',
  },
  dictionaryForm: {
    genitiveS: 'in the table',
  },
  wordPage: {
    articles: { one: byGender({ n: 'ett', c: 'en' }), several: 'no' },
  },
});
