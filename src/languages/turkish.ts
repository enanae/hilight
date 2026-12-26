import { describe } from './describe';

export const TURKISH = describe({
  code: 'tr',
  offered: {
    name: 'Turkish',
    starterBook: { title: "Global Storybooks'tan Hikâyeler", author: 'African Storybook', file: 'tr.epub', levels: [5, 10, 8, 4, 2] },
    fewBooksOnGutenberg: 'yes',
    sample: {
      sentence: 'Hızlı kahverengi tilki tembel köpeğin üzerinden atlar.',
      words: ['tilki', 'köpek'],
      wordsInSentence: ['tilki', 'köpeğin'],
      letters: 'Aa',
    },
    definitionScore: { fit: 88, misleading: 3, measured: '2026-12-15' },
    phraseScore: 'not checked',
  },
  writing: {
    savedSpelling: { caseLocale: 'tr' },
    commonWords: 've bir bu da de için ile ne çok gibi daha o ama var değil ben sen mi olan kadar',
    headingWords: { chapter: ['bölüm'], part: ['kısım'] },
  },
  dictionaryForm: {
    missingFromTable: 'words with several endings',
  },
  definitions: {
    nameOnWiktionary: 'Turkish',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
  },
  phrases: {
    expressionMatching: { anyFormOfFirstWord: true },
    verbs: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: { '-siz': 'without', '-sız': 'without', '-suz': 'without', '-süz': 'without' },
  },
  practice: {
    chooseForm: 'not checked',
    nounsHaveGender: 'no',
  },
});
