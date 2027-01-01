import { describe } from './describe';
import { wordSet } from './word-set';

export const ITALIAN = describe({
  code: 'it',
  offered: {
    name: 'Italian',
    starterBook: { title: 'Storie da Global Storybooks', author: 'African Storybook', file: 'it.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'La rapida volpe marrone salta sopra il cane pigro.',
      words: ['volpe', 'cane'],
      letters: 'Aa',
    },
    definitionScore: { fit: 95, misleading: 2, measured: '2026-12-29' },
    phraseScore: { right: 92.5, misleading: 5, missed: 3.3, grammar: true, measured: '2026-12-29' },
    formExample: ['andiamo', 'andare'],
  },
  writing: {
    commonWords: 'il lo la gli le di che e è un una per non con del della si da in al come ma era sono',
    headingWords: { chapter: ['capitolo'], part: ['parte', 'libro'] },
    capitalsInLongNames: 'yes',
  },
  words: {
    joinedByApostrophe: ['l', 'un', 'd', 'c', 'm', 't', 's', 'v', 'n', 'gl', 'dell', 'nell', 'all', 'dall', 'sull', 'coll', 'quell', 'quest', 'bell', 'sant', 'dov', 'com', 'anch', 'tutt', 'senz'],
    smallWordsInNames: ['di', 'del', 'della', 'de'],
    titlesWithFullStop: ['Sig', 'Sigg', 'Dott', 'Prof'],
  },
  dictionaryForm: {
    joinedPronouns: {
      pronouns: [
        ['glielo', 'it to him, it to her'],
        ['gliela', 'it to him, it to her'],
        ['glieli', 'them to him, them to her'],
        ['gliele', 'them to him, them to her'],
        ['gliene', 'some to him, some to her'],
        ['gli', 'to him, to them'],
        ['mi', 'me, to me'],
        ['ti', 'you, to you'],
        ['ci', 'us, to us; there'],
        ['vi', 'you all, to you all'],
        ['si', 'himself, herself, themselves'],
        ['lo', 'it, him'],
        ['la', 'it, her'],
        ['li', 'them (men)'],
        ['le', 'them (women), to her'],
        ['ne', 'of it, some'],
        // Before lo, la, li, le, ne: mi, ti, ci, vi, si are written me, te, ce, ve, se (dimmelo, portatecelo).
        ['me', 'me, to me'],
        ['te', 'you, to you'],
        ['ce', 'us, to us; there'],
        ['ve', 'you all, to you all'],
        ['se', 'himself, herself, themselves'],
      ],
      withHyphen: false,
      takenOffForTheTable: false,
      infinitive: /(?:are|ere|ire|rre)$/u,
    },
    agreeingParticiples: {
      endings: ['a', 'i', 'e'],
      first: 'o',
      feminineHasOwnPage: true,
      isParticipleOf(word, reflexiveOrNot) {
        const verb = reflexiveOrNot.replace(/rsi$/u, 're');
        // amare, amato; but fare, fatto.
        if (/are$/u.test(verb) && !/fare$/u.test(verb)) return word === verb.replace(/are$/u, 'ato');
        // Not "I ...": permetto, permettere.
        return /(?:fare|[ei]re|rre)$/u.test(verb) && /[ts]o$/u.test(word) && word !== verb.replace(/re$/u, '').slice(0, -1) + 'o';
      },
    },
  },
  definitions: {
    nameOnWiktionary: 'Italian',
    adjectives: 'some before the noun',
    articleNotPronoun: { unlessAfter: wordSet('che non me te se ce ve') },
  },
});
