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
    definitionScore: { fit: 94, misleading: 2, measured: '2026-12-29' },
    phraseScore: { right: 92.5, misleading: 2.5, missed: 5.4, grammar: true, measured: '2026-12-29' },
  },
  writing: {
    savedSpelling: { caseLocale: 'tr' },
    commonWords: 've bir bu da de için ile ne çok gibi daha o ama var değil ben sen mi olan kadar',
    headingWords: { chapter: ['bölüm'], part: ['kısım'] },
  },
  dictionaryForm: {
    // The table took tartışmalar "discussions" for the verb "to discuss" (27 Dec 2026).
    askedForAForm: 'endings first',
    missingFromTable: 'words with several endings',
  },
  definitions: {
    nameOnWiktionary: 'Turkish',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
  },
});
