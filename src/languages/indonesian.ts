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
  },
  writing: {
    commonWords: 'yang dan di dengan untuk dari ini itu tidak dia mereka akan ke pada ada adalah juga sudah saya aku kami karena bisa seperti oleh',
  },
  words: {
    hyphenJoins: 'yes',
  },
  definitions: {
    nameOnWiktionary: 'Indonesian',
  },
  wordPage: {
    measureWords: 'not checked',
  },
  practice: {
    chooseForm: 'no',
    wordsNeverChange: 'yes',
    nounsHaveGender: 'no',
  },
});
