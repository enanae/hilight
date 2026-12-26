import { describe } from './describe';
import { wordSet } from './word-set';

export const POLISH = describe({
  code: 'pl',
  offered: {
    name: 'Polish',
    starterBook: { title: 'Opowiadania z Global Storybooks', author: 'African Storybook', file: 'pl.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Szybki brązowy lis przeskakuje nad leniwym psem.',
      words: ['lis', 'pies'],
      wordsInSentence: ['lis', 'psem'],
      letters: 'Aa',
    },
    definitionScore: { fit: 93, misleading: 2, measured: '2026-12-15' },
    phraseScore: 'not checked',
  },
  writing: {
    commonWords: 'i w nie się na z że do to jest jak a ale o co po tak od za był jego',
    headingWords: { chapter: ['rozdział'], part: ['część'] },
  },
  dictionaryForm: {
    declinedParticiples: {
      kinds: [
        // siedzącego, zbudowanych, otwartymi.
        { stem: /(?:ąc|[aeoiy]n|t)$/u, endings: ['a', 'e', 'ego', 'emu', 'ym', 'ej', 'ą', 'ych', 'ymi'], first: 'y' },
      ],
      verb: /[ćc]$/u,
    },
  },
  definitions: {
    nameOnWiktionary: 'Polish',
    searchFindsForm: { value: 'no', measured: '2026-11' },
    adjectives: 'before the noun',
  },
  phrases: {
    verbs: {
      infinitive: /(?:ć|c)$/u,
      subjects: ['ja', 'ty', 'on', 'ona', 'ono', 'my', 'wy', 'oni', 'one'],
      auxiliaries: [],
      reflexive: {
        pronouns: { się: { persons: ['1s', '2s', '3s', '1p', '2p', '3p'] } },
        dictionary: 'się',
        name: (verb) => `${verb} się`,
        verbOf: () => null,
        helping: [],
        between: [],
      },
      allForms: true,
    },
    // "boi się" is listed as "bać się", and so is "się bał" (9 Dec).
    expressionMatching: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
    grammarWords: wordSet(`
      i a w we z ze na do że się nie to jak co ale o po za od przez dla przy bez pod nad przed między u ku czy lub albo
      ja ty on ona ono my wy oni one mnie mi cię ci go jego jej mu nam nas was wam im ich sobie siebie
      mój moja moje moi mojego mojej twój twoja twoje swój swoja swoje nasz nasza nasze wasz wasza wasze
      jest są był była było byli były będzie będą być ten ta te tego tej kto komu kogo co czego tak już też tylko
    `),
  },
  wordPage: {
    prefixesAndEndings: { 'nie-': 'not', '-ek': 'small', '-ik': 'small' },
    besideTheWord: 'gender or partner',
  },
});
