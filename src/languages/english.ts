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
    definitionScore: { fit: 87, misleading: 4, measured: '2026-12-24' },
    phraseScore: 'not checked',
  },
  writing: {
    capitalsInLongNames: 'yes',
    commonWords: 'the and of to is was that with he she it you his her which this have not but are were for had they',
    headingWords: { chapter: ['chapter'], part: ['part', 'book'] },
  },
  words: {
    titlesWithFullStop: ['Mr', 'Mrs', 'Ms', 'Messrs', 'Dr', 'Prof', 'Rev'],
    surelyNames: wordSet(`
      alfredo barb bernard bob bobby carol chuck craig dick don frank gary gene glen harry jack jane jay
      jean jeff jim jimmy joan john johnny johnson kit mac mike mr mrs ms nancy nick pat paul peter rob ron sue ted thomas tim tom tommy tony wade warren
    `),
  },
  definitions: {
    nameOnWiktionary: 'English',
    adjectives: 'before the noun',
    infinitiveAfter: 'to',
  },
  phrases: {
    expressionMatching: {
      // "took place" is take place, "gave up" give up.
      anyFormOfFirstWord: true,
      onlyVerbsInAnyForm: true,
      verbFormsFromSpelling: true,
      noVerbAfter: [
        ...['the', 'a', 'an', 'my', 'your', 'his', 'its', 'our', 'their', 'this', 'these', 'those', 'every', 'each', 'another', 'some', 'any'],
        ...['of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'about', 'into', 'over', 'under', 'through', 'without', 'upon'],
      ],
    },
    grammarWords: wordSet(`
      a an the and or but nor so if as at by for from in into of off on onto out over to up with without about
      i you he she it we they me him her us them my your his its our their this that these those
      is am are was were be been being have has had do does did will would shall should can could may might must
      not no also very just than then there here what which who whom whose when where why how
    `),
    commonestWords: wordSet(`
      say go get make know think take see come want look use find give tell work call
      thing time day year man woman life world way good new first last long great little own other old big
    `),
    verbs: 'not checked',
    notThisPhrase: { verbAfterPreposition: { ending: /ing$/iu } },
  },
  wordPage: {
    prefixesAndEndings: { 'un-': 'not', 're-': 'again', '-less': 'without', '-ness': '-ness', '-ful': 'full of' },
  },
  practice: {
    nounsHaveGender: 'no',
  },
});
