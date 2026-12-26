import { describe } from './describe';

export const ENGLISH = describe({
  code: 'en',
  offered: {
    name: 'English',
    starterBook: { title: 'Stories from Global Storybooks', author: 'African Storybook', file: 'en.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'The quick brown fox jumps over the lazy dog.',
      words: ['fox', 'dog'],
      letters: 'Aa',
    },
  },
  writing: {
    capitalsInLongNames: 'yes',
    commonWords: 'the and of to is was that with he she it you his her which this have not but are were for had they',
  },
  definitions: {
    nameOnWiktionary: 'English',
  },
  practice: {
    nounsHaveGender: 'no',
  },
});
