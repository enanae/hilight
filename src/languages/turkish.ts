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
  },
  writing: {
    savedSpelling: { caseLocale: 'tr' },
    commonWords: 've bir bu da de için ile ne çok gibi daha o ama var değil ben sen mi olan kadar',
  },
  definitions: {
    nameOnWiktionary: 'Turkish',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
  },
  practice: {
    chooseForm: 'not checked',
    nounsHaveGender: 'no',
  },
});
