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
    // Japonii is Japonia, Londynie Londyn: of the 4,000 commonest case forms of names, these find 3,075 names and 34
    // times another one (29 Dec 2026).
    nameEndings: [
      'skiego ski', 'skiemu ski', 'ckiego cki', 'ckiemu cki', 'szech chy sze', 'czech cy', 'rzech ry', 'ńcami niec',
      'ńcach niec', 'skiej ska', 'skich ski', 'skimi ski', 'ckiej cka', 'ńcowi niec', 'anach any ana', 'ńców niec',
      'ńcom niec', 'anów anin an', 'skim ski', 'ckim cki', 'ńcem niec', 'zcem zec', 'kowi k ek', 'kiem k ek',
      'giem g go', 'niem ń nie', 'dzie d da', 'anie an ana anin', 'owie ów owo owa', 'iach ia ie io', 'iami ia ie -',
      'owem ów owo', 'ńcy niec', 'ców cy ec c', 'ków k ek', 'ską ska', 'cką cka', 'niu ń', 'ciu ć', 'ńcu niec',
      'ńca niec', 'cem iec c ec', 'owi - o', 'iem - ie', 'cie t ta', 'nie n na no', 'mie m ma', 'rze r ra rz',
      'wie w wa', 'bie b ba', 'pie p pa', 'sie s sa', 'zie z za', 'dze ga', 'śle sła', 'sze cha', 'ach y - i a',
      'ami - y i a', 'iom ia -', 'owa ów owo', 'owu ów owo', 'acy ak', 'sia ś sie', 'siu ś sie', 'nia ń', 'cia ć',
      'ów - y', 'ii ia ie', 'ji ja', 'ią ia', 'ją ja', 'ię ia', 'ję ja', 'iu - io ia', 'cu iec c ec', 'ku k ek',
      'gu g', 'em - o e', 'ce ka ca', 'le l la ł ła', 'om - y i a', 'ki ka', 'gi ga', 'li la', 'ni nia ń',
      'si sia ś', 'zi zia', 'ci cia ć', 'ny na nin', 'ka k ek', 'ca iec ec c', 'ła ł eł', 'ia - ie', 'ą a', 'ę a',
      'u - o', 'i a -', 'y a -', 'a - o',
    ],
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
