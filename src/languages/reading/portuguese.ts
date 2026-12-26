import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const PORTUGUESE = describeReading({
  code: 'pt',
  phrases: {
    verbs: {
      // compor, propor and pôr are verbs too: one copy left out -or, another -ir; none ends in -ur.
      infinitive: /(?:ar|er|ir|or|ôr)$/u,
      subjects: ['eu', 'tu', 'você', 'ele', 'ela', 'nós', 'vós', 'vocês', 'eles', 'elas'],
      auxiliaries: ['ter', 'haver'],
      reflexive: {
        // "vos" is rare today, but books have it: one copy had it, the matcher's did not.
        pronouns: { se: third(), me: person('1s', 'eu'), te: person('2s', 'tu'), nos: person('1p', 'nós'), vos: person('2p', 'vós') },
        dictionary: 'se',
        name: (verb) => `${verb}-se`,
        verbOf: (word) => /^(.+(?:ar|er|ir|or|ôr))-se$/u.exec(word)?.[1] ?? null,
        helping: ['ter', 'haver'],
        between: ['o', 'a', 'os', 'as', 'lhe', 'lhes'],
        // "me lembro", "me lembrei", "me lembrava"; "me deram" (they gave me) is not dar-se.
        personEndings: { me: /(?:o|ei|i|va|ia)$/u, nos: /mos$/u },
      },
    },
    expressionMatching: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
    grammarWords: wordSet(`
      a ao aos à às de do da dos das em no na nos nas num numa por pelo pela pelos pelas para com sem sobre entre até
      o os as um uma uns umas
      e ou mas nem que se como quando porque embora
      eu tu ele ela nós vós eles elas me te lhe lhes
      meu minha meus minhas teu tua seu sua seus suas nosso nossa
      este esta isto estes estas esse essa isso aquele aquela aquilo
      não já muito mais menos também ainda
      há tem têm tinha foi era é são
    `),
    notThisPhrase: { onlyAtStart: new Set(['e se']), onlyBeforeVerb: { 'como se': /ss(e|es|em|emos|eis)$/u } },
  },
  wordPage: {
    articles: { one: byGender({ m: 'o', f: 'a' }), several: byGender({ m: 'os', f: 'as' }) },
    prefixesAndEndings: { 're-': 'again', 'des-': 'reverse', 'mal-': 'badly', 'pre-': 'before', '-inho': 'small', '-inha': 'small', '-mente': '-ly' },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
