import { byGender } from './by-gender';
import { describe } from './describe';
import type { ArticleFor } from './shape';

/** A vowel, or an h: the article is then written l’ (l’eau, l’homme). */
const VOWEL_START = /^[aeiouàâäéèêëîïôöùûüœæhAEIOUÀÂÄÉÈÊËÎÏÔÖÙÛÜŒÆH]/;

const frenchArticle: ArticleFor = (gender, word) => byGender(VOWEL_START.test(word) ? { m: 'l’', f: 'l’' } : { m: 'le', f: 'la' })(gender, word);

export const FRENCH = describe({
  code: 'fr',
  offered: {
    name: 'French',
    starterBook: { title: 'Histoires de Global Storybooks', author: 'African Storybook', file: 'fr.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Le renard brun rapide saute par-dessus le chien paresseux.',
      words: ['renard', 'chien'],
      letters: 'Aa',
    },
  },
  writing: {
    commonWords: 'le la les de des et est un une du que qui dans pour pas ne il elle au sur avec se ce son sa était',
  },
  words: {
    joinedByApostrophe: ['l', 'd', 'j', 'm', 't', 's', 'n', 'c', 'qu', 'jusqu', 'lorsqu', 'puisqu', 'quoiqu'],
    hyphenJoins: 'no',
    smallWordsInNames: ['de', 'du', 'des', 'la', 'le'],
  },
  dictionaryForm: {
    agreeingParticiples: {
      endings: ['es', 'e', 's'],
      first: '',
      isParticipleOf: (word, verb) => (/er$/u.test(verb) ? word === verb.replace(/er$/u, 'é') : /(?:ir|re)$/u.test(verb) && /[iust]$/u.test(word) && !/ant$/u.test(word)),
    },
  },
  definitions: {
    nameOnWiktionary: 'French',
  },
  wordPage: {
    articles: { one: frenchArticle, several: byGender({ m: 'les', f: 'les' }) },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
