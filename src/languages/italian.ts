import { byGender } from './by-gender';
import { describe } from './describe';
import type { ArticleFor, Gender } from './shape';

/** The sounds that take lo, not il: lo specchio, lo zio, lo gnomo, lo psicologo. */
const TAKES_LO = /^(?:s[^aeiou]|z|gn|ps|x|y)/iu;
const VOWEL_START = /^[aeiou]/iu;

function italianArticle(gender: Gender, word: string): string | null {
  if (VOWEL_START.test(word)) return byGender({ m: 'l’', f: 'l’' })(gender, word);
  return byGender({ m: TAKES_LO.test(word) ? 'lo' : 'il', f: 'la' })(gender, word);
}

const italianPluralArticle: ArticleFor = (gender, word) => byGender({ m: VOWEL_START.test(word) || TAKES_LO.test(word) ? 'gli' : 'i', f: 'le' })(gender, word);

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
  },
  writing: {
    commonWords: 'il lo la gli le di che e è un una per non con del della si da in al come ma era sono',
  },
  words: {
    joinedByApostrophe: ['l', 'un', 'd', 'c', 'm', 't', 's', 'v', 'n', 'gl', 'dell', 'nell', 'all', 'dall', 'sull', 'coll', 'quell', 'quest', 'bell', 'sant', 'dov', 'com', 'anch', 'tutt', 'senz'],
    smallWordsInNames: ['di', 'del', 'della', 'de'],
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
  },
  wordPage: {
    articles: { one: italianArticle, several: italianPluralArticle },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
