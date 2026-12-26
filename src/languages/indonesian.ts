import { describe } from './describe';

export const INDONESIAN = describe({
  code: 'id',
  offered: {
    name: 'Indonesian',
    starterBook: { title: 'Cerita dari Berbagai Negeri', author: 'The Asia Foundation', file: 'id.epub', levels: [9, 9, 7, 2, 2] },
    fewBooksOnGutenberg: 'yes',
    sample: {
      sentence: 'Seekor rubah cokelat yang cepat melompati anjing yang malas.',
      words: ['rubah', 'anjing'],
      letters: 'Aa',
    },
    // 24 Dec 2026, the first measurement: 551 words of three picture-book stories (Let's Read: 88 / 1) and 32 sentences of
    // news and encyclopedia text (UD Indonesian PUD: 90 / 5), judged by a reader who had not built the definitions (the one
    // who had counted 94 / 2). Names and foreign words are left out.
    definitionScore: { fit: 89, misleading: 3, measured: '2026-12-24' },
    phraseScore: 'not checked',
  },
  writing: {
    commonWords: 'yang dan di dengan untuk dari ini itu tidak dia mereka akan ke pada ada adalah juga sudah saya aku kami karena bisa seperti oleh',
    headingWords: { chapter: ['bab'], part: ['bagian'] },
  },
  words: {
    hyphenJoins: 'yes',
  },
  dictionaryForm: {
    missingFromTable: 'words with -nya, di- or said twice',
  },
  definitions: {
    nameOnWiktionary: 'Indonesian',
  },
  phrases: {
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    measureWords: 'not checked',
    prefixesAndEndings: { 'ber-': 'having, doing', 'ter-': 'most; done by chance', 'se-': 'one, the same', 'tak-': 'not' },
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
