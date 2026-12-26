import { byGender } from './by-gender';
import { describe } from './describe';
import type { ArticleFor } from './shape';

/** The parts a Spanish word is spoken in, by its vowels: a-gua, au-la, a-or-ta. */
const SPANISH_VOWELS = /[iuü]?[aeo][iuy]?|[iuü]+/g;

/** Feminine nouns with "la" before a stressed "a": two letters' names, women (la árbitra), and an English word said "eil". */
const LA_BEFORE_STRESSED_A = new Set(['hache', 'alfa', 'árbitra', 'angla', 'ale']);

/**
 * Whether a Spanish feminine noun takes "el" in the singular, because it begins with a stressed "a", also after a
 * silent h: "el agua, las aguas". Without an accent, a word that ends in a vowel, n or s is stressed on the part
 * before its last. Of a noun of several words the first counts (el arma blanca), unless it is an adjective (la alta mar).
 */
function takesElThoughFeminine(noun: string): boolean {
  const [first = '', ...rest] = noun.toLowerCase().split(' ');
  if (LA_BEFORE_STRESSED_A.has(first) || (first === 'alta' && rest.length > 0) || noun === 'alma mater') return false;
  if (/^h?á/.test(first)) return true;
  return /^h?a.*[aeouins]$/.test(first) && !/[áéíóú]/.test(first) && first.match(SPANISH_VOWELS)?.length === 2;
}

const spanishArticle: ArticleFor = (gender, noun) => byGender({ m: 'el', f: takesElThoughFeminine(noun) ? 'el' : 'la' })(gender, noun);

export const SPANISH = describe({
  code: 'es',
  offered: {
    name: 'Spanish',
    starterBook: { title: 'Cuentos de Global Storybooks', author: 'African Storybook', file: 'es.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'El veloz zorro marrón salta sobre el perro perezoso.',
      words: ['zorro', 'perro'],
      letters: 'Aa',
    },
  },
  writing: {
    commonWords: 'el la los las de que y en un una por con para del se no su al lo como más pero sus le ya era muy',
  },
  words: {
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    hyphenJoins: 'no',
    smallWordsInNames: ['de', 'del', 'la', 'las', 'los'],
  },
  dictionaryForm: {
    joinedPronouns: {
      pronouns: [
        ['nos', 'us, to us'],
        ['les', 'them, to them'],
        ['las', 'them'],
        ['los', 'them'],
        ['os', 'you all, to you all'],
        ['le', 'him, her, to him, to her'],
        ['la', 'it, her'],
        ['lo', 'it, him'],
        ['me', 'me, to me'],
        ['te', 'you, to you'],
        ['se', 'himself, herself, themselves'],
      ],
      withHyphen: false,
      takenOffForTheTable: true,
      infinitive: /(?:ar|er|ir|ír)$/u,
    },
  },
  definitions: {
    nameOnWiktionary: 'Spanish',
    askForPageAtOnce: { value: 'no', measured: '2026-11' },
  },
  wordPage: {
    articles: { one: spanishArticle, several: byGender({ m: 'los', f: 'las' }), masculineBeforeFeminine: takesElThoughFeminine },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
