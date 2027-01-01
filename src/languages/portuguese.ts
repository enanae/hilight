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
    definitionScore: { fit: 94, misleading: 2, measured: '2026-12-29' },
    phraseScore: { right: 95, misleading: 2.5, missed: 3.3, grammar: true, measured: '2026-12-29' },
    formExample: ['fomos', 'ir'],
  },
  writing: {
    commonWords: 'o a os as de que e um uma não do da em para com se por mais no na ao foi era seu sua',
    headingWords: { chapter: ['capítulo', 'capitulo'], part: ['parte'] },
    capitalsInLongNames: 'yes',
  },
  words: {
    hyphenJoins: 'no',
    smallWordsInNames: ['da', 'do', 'das', 'dos', 'de'],
    titlesWithFullStop: ['Sr', 'Sra', 'Dr'],
  },
  dictionaryForm: {
    joinedPronouns: {
      // Without -se: it is as often "is done" (vendem-se casas, "houses are sold") or a part of the verb's own meaning
      // (trata-se de, "it is about") as "himself, herself".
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
});
