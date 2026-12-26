import { byGender } from './by-gender';
import { describe } from './describe';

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
  },
  writing: {
    commonWords: 'o a os as de que e um uma não do da em para com se por mais no na ao foi era seu sua',
  },
  words: {
    hyphenJoins: 'no',
    smallWordsInNames: ['da', 'do', 'das', 'dos', 'de'],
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
  },
  wordPage: {
    articles: { one: byGender({ m: 'o', f: 'a' }), several: byGender({ m: 'os', f: 'as' }) },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
