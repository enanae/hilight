import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const POLISH = describeReading({
  code: 'pl',
  phrases: {
    notThisPhrase: {
      // "broń w związku z tym incydentem" is in connection with this incident; "W związku z tym zawetowała" because of that.
      onlyAtStart: new Set(['w związku z tym']),
      // "w tym samym wieku": at the same age, not "thereby".
      notAfter: {
        'tym samym': new Set(['w', 'z', 'o', 'na', 'przy', 'po', 'nad', 'pod', 'przed']),
        // "doszło do rzeczy niesłychanej": something unheard of happened.
        'do rzeczy': new Set(['doszło', 'dojść', 'dochodzi']),
      },
    },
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
    comparison: {
      // ważniejszy, ważniejszego; of men, ważniejsi.
      comparative: [{ takenOff: 1, endings: wordSet('a e ego emu ej ą ym ymi ych') }, { takenOff: 3, endings: wordSet('si') }],
      superlative: [{ takenOff: 1, endings: wordSet('a e ego emu ej ą ym ymi ych') }, { takenOff: 3, endings: wordSet('si') }],
      bySpelling: { adverbs: /[oe]$/u, comparative: /^(?!naj).+ej$/u, superlative: /^naj.+ej$/u },
      little: wordSet('mało'),
    },
  },
});
