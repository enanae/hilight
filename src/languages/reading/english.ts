import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const ENGLISH = describeReading({
  code: 'en',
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
    notThisPhrase: {
      verbAfterPreposition: { ending: /ing$/iu },
      notAfter: {
        // "is being held on a murder charge" is no holding on.
        'hold on': new Set(['is', 'are', 'was', 'were', 'be', 'been', 'being']),
        // "they had a good result in their last game".
        'result in': new Set(['the', 'a', 'this', 'that', 'good', 'great', 'bad', 'best', 'first', 'final', 'last']),
      },
    },
  },
  wordPage: {
    prefixesAndEndings: { 'un-': 'not', 're-': 'again', '-less': 'without', '-ness': '-ness', '-ful': 'full of' },
  },
  practice: {
    nounsHaveGender: 'no',
  },
});
