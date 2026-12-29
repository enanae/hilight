import { describe } from './describe';
import { wordSet } from './word-set';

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
    // 24 Dec 2026: 450 words of 12 news articles from October, after the second round on English (the word's class read
    // from its sentence, and everyday definitions written for HiLight). Another 450 words, from November, gave 81 / 4
    // shortly before the round was finished, and 74 / 8 before it began.
    definitionScore: { fit: 91, misleading: 5, measured: '2026-12-29' },
    phraseScore: { right: 95, misleading: 2.5, missed: 3.3, grammar: true, measured: '2026-12-29' },
  },
  writing: {
    capitalsInLongNames: 'yes',
    commonWords: 'the and of to is was that with he she it you his her which this have not but are were for had they',
    headingWords: { chapter: ['chapter'], part: ['part', 'book'] },
  },
  words: {
    titlesWithFullStop: ['Mr', 'Mrs', 'Ms', 'Messrs', 'Dr', 'Prof', 'Rev'],
    surelyNames: wordSet(`
      alfredo barb bernard bob bobby carol chuck craig dan dick don frank gary gene glen harry jack jane jay
      jean jeff jim jimmy joan john johnny johnson kit mac mike mr mrs ms nancy nick pat paul peter rob ron sue ted thomas tim tom tommy tony wade warren
    `),
  },
  dictionaryForm: {
    genitiveS: 'after an apostrophe',
  },
  definitions: {
    nameOnWiktionary: 'English',
    adjectives: 'before the noun',
    infinitiveAfter: 'to',
  },
});
