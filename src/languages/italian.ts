import { byGender } from './by-gender';
import { describe } from './describe';
import { person, third } from './reflexive-pronouns';
import type { ArticleFor, Gender } from './shape';
import { wordSet } from './word-set';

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
    definitionScore: { fit: 93, misleading: 4, measured: '2026-12-24' },
    phraseScore: { right: 81, misleading: 14, missed: 6, grammar: true, measured: '2026-12-17' },
    formExample: ['andiamo', 'andare'],
  },
  writing: {
    commonWords: 'il lo la gli le di che e è un una per non con del della si da in al come ma era sono',
    headingWords: { chapter: ['capitolo'], part: ['parte', 'libro'] },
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
  phrases: {
    verbs: {
      // The matcher's /r[ei]$/ also took words in -ri ("fuori"); porre, condurre end in -rre.
      infinitive: /(?:are|ere|ire|rre)$/u,
      subjects: ['io', 'tu', 'lui', 'lei', 'noi', 'voi', 'loro'],
      auxiliaries: ['avere', 'essere'],
      reflexive: {
        pronouns: {
          si: third(),
          mi: person('1s', 'io'),
          ti: person('2s', 'tu'),
          ci: person('1p', 'noi'),
          vi: person('2p', 'voi'),
          // The forms before lo, la, li, le, ne: one copy took "se" and "ce" alone too, where they are "if" and "there".
          se: { persons: ['3s', '3p'], pairedOnly: true },
          me: person('1s', 'io', { pairedOnly: true }),
          te: person('2s', 'tu', { pairedOnly: true }),
          ce: person('1p', 'noi', { pairedOnly: true }),
          ve: person('2p', 'voi', { pairedOnly: true }),
        },
        dictionary: 'si',
        // porre → porsi, condurre → condursi (one copy gave "porrsi"); ricordare → ricordarsi.
        name: (verb) => (verb.endsWith('rre') ? `${verb.slice(0, -2)}si` : `${verb.slice(0, -1)}si`),
        // ricordarsi → ricordare, porsi → porre (the matcher's copy gave "pore").
        verbOf: (word) => {
          const found = /^(.+)rsi$/u.exec(word);
          if (!found) return null;
          return /[aei]$/u.test(found[1]!) ? `${found[1]}re` : `${found[1]}rre`;
        },
        // A reflexive verb's compound tenses take essere only ("si è ricordato"); the matcher's copy also had avere.
        helping: ['essere'],
        between: ['lo', 'la', 'li', 'le', 'ne'],
        // "fanno", "parlano", "vedono" are the third person plural; "sono" is also "I am".
        personEndings: { mi: /^sono$|(?<!nn|an|on)o$|i$/u, ti: /i$/u, ci: /mo$/u, vi: /te$/u },
      },
    },
    expressionMatching: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
    participleAfterHelpingVerb: {
      have: new Set('ho hai ha abbiamo avete hanno avevo avevi aveva avevamo avevate avevano ebbe ebbero avrò avrà avranno abbia abbiano avessi avesse avessero avrei avresti avrebbe avrebbero avendo stato stata stati state'.split(' ')),
      reflexiveBe: /^(?:(?:mi|ti|si) (?:sono|sei|è|ero|eri|era|erano|sarà|saranno|sia|siano|fosse|fossero|sarei|sarebbe|sarebbero)|ci (?:siamo|eravamo)|vi (?:siete|eravate))$/u,
      be: /^(?:sono|sei|è|siamo|siete|ero|eri|era|eravamo|eravate|erano|sarà|saranno|sia|siano|fosse|fossero|sarebbe|sarebbero|essere)$/u,
      afterBe: /^(?:(?:ri)?(?:andat|entrat|uscit|venut|partit|salit|sces|cadut|nat)|arrivat|tornat|stat)[oaie]$/u,
      participle: /[ts][oaie]$/u,
      nouns: new Set(['torto', 'costi', 'uniti']),
    },
    grammarWords: wordSet(`
      a al alla allo ai agli alle di del della dello dei degli delle da dal dalla in nel nella con su sul sulla per tra fra
      il lo la i gli le un uno una
      e ed o ma che se come quando perché anche
      io tu lui lei noi voi loro mi ti si ci vi ne
      mio mia miei mie tuo tua suo sua nostro nostra vostro vostra
      questo questa questi queste quello quella quelli quelle
      non più molto già ancora
      ho hai ha abbiamo avete hanno è sono era erano
    `),
    notThisPhrase: { onlyAtEnd: new Set(['in tutto', 'lo stesso', 'per poco', 'a due', 'per dieci', 'sulle prime', 'ci siamo']) },
  },
  wordPage: {
    articles: { one: italianArticle, several: italianPluralArticle },
    prefixesAndEndings: { 'ri-': 'again', 'pre-': 'before', '-etto': 'small', '-etta': 'small', '-ino': 'small', '-ina': 'small', '-mente': '-ly' },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
