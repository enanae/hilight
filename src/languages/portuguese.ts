import { byGender } from './by-gender';
import { describe } from './describe';
import { person, third } from './reflexive-pronouns';
import { wordSet } from './word-set';

export const PORTUGUESE = describe({
  code: 'pt',
  offered: {
    name: 'Portuguese',
    starterBook: { title: 'Histórias do Global Storybooks', author: 'African Storybook', file: 'pt.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'A rápida raposa marrom salta sobre o cão preguiçoso.',
      words: ['raposa', 'cão'],
      letters: 'Aa',
    },
    definitionScore: { fit: 91, misleading: 4, measured: '2026-12-15' },
    phraseScore: { right: 84, misleading: 16, missed: 5, grammar: true, measured: '2026-12-16' },
    formExample: ['fomos', 'ir'],
  },
  writing: {
    commonWords: 'o a os as de que e um uma não do da em para com se por mais no na ao foi era seu sua',
    headingWords: { chapter: ['capítulo', 'capitulo'], part: ['parte'] },
  },
  words: {
    hyphenJoins: 'no',
    smallWordsInNames: ['da', 'do', 'das', 'dos', 'de'],
    titlesWithFullStop: ['Sr', 'Sra', 'Dr'],
  },
  dictionaryForm: {
    joinedPronouns: {
      pronouns: [
        ['lhes', 'to them'],
        ['lhe', 'to him, to her, to you'],
        ['nos', 'us, to us'],
        ['vos', 'you all, to you all'],
        ['los', 'them'],
        ['las', 'them'],
        ['nas', 'them'],
        ['me', 'me, to me'],
        ['te', 'you, to you'],
        ['se', 'himself, herself, themselves'],
        ['lo', 'it, him'],
        ['la', 'it, her'],
        ['no', 'it, him'],
        ['na', 'it, her'],
        ['os', 'them'],
        ['as', 'them'],
        ['o', 'it, him'],
        ['a', 'it, her'],
      ],
      withHyphen: true,
      takenOffForTheTable: false,
      infinitive: /(?:ar|er|ir|ôr|or)$/u,
    },
    agreeingParticiples: {
      endings: ['a', 'os', 'as'],
      first: 'o',
      isParticipleOf(word, reflexiveOrNot) {
        const verb = reflexiveOrNot.replace(/-se$/u, '');
        if (/ar$/u.test(verb)) return word === verb.replace(/ar$/u, 'ado');
        return /(?:[ei]r|[oô]r)$/u.test(verb) && /[dts]o$/u.test(word) && word !== verb.slice(0, -2) + 'o';
      },
    },
  },
  definitions: {
    nameOnWiktionary: 'Portuguese',
    adjectives: 'some before the noun',
    articleNotPronoun: 'after a preposition',
  },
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
