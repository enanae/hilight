import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import type { ArticleFor, Gender } from '../shape';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

/** The sounds that take lo, not il: lo specchio, lo zio, lo gnomo, lo psicologo. */
const TAKES_LO = /^(?:s[^aeiou]|z|gn|ps|x|y)/iu;
const VOWEL_START = /^[aeiou]/iu;

function italianArticle(gender: Gender, word: string): string | null {
  if (VOWEL_START.test(word)) return byGender({ m: 'l’', f: 'l’' })(gender, word);
  return byGender({ m: TAKES_LO.test(word) ? 'lo' : 'il', f: 'la' })(gender, word);
}

const italianPluralArticle: ArticleFor = (gender, word) => byGender({ m: VOWEL_START.test(word) || TAKES_LO.test(word) ? 'gli' : 'i', f: 'le' })(gender, word);

export const ITALIAN = describeReading({
  code: 'it',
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
    expressionMatching: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true, beforeVowel: { ad: 'a', ed: 'e', od: 'o' } },
    participleAfterHelpingVerb: {
      have: new Set('ho hai ha abbiamo avete hanno avevo avevi aveva avevamo avevate avevano ebbe ebbero avrò avrà avranno abbia abbiano avessi avesse avessero avrei avresti avrebbe avrebbero avendo stato stata stati state'.split(' ')),
      reflexiveBe: /^(?:(?:mi|ti|si) (?:sono|sei|è|ero|eri|era|erano|sarà|saranno|sia|siano|fosse|fossero|sarei|sarebbe|sarebbero)|ci (?:siamo|eravamo)|vi (?:siete|eravate))$/u,
      be: /^(?:sono|sei|è|siamo|siete|ero|eri|era|eravamo|eravate|erano|sarà|saranno|sia|siano|fosse|fossero|sarebbe|sarebbero|essere)$/u,
      adverbsBetween: new Set('già mai sempre ancora appena più quasi anche'.split(' ')),
      afterBe: /^(?:(?:ri)?(?:andat|entrat|uscit|venut|partit|salit|sces|cadut|nat)|arrivat|tornat|stat|success|accadut|diventat|rimast|piaciut|riuscit|sparit|scappat)[oaie]$/u,
      participle: /[ts][oaie]$/u,
      nouns: new Set(['torto', 'costi', 'uniti']),
      state: {
        be: /^(?:sono|sei|è|siamo|siete|ero|eri|era|eravamo|eravate|erano)$/u,
        followedBy: new Set(['e', 'ma', 'o', 'oggi', 'ora', 'adesso', 'perché']),
        butVerb: /^(?:(?:ri)?iniziat|cominciat|avvenut|accadut|success|cresciut|rimast|diventat|appars|scompars|esplos)[oaie]$/u,
      },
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
    notThisPhrase: {
      // "in forma anonima" is anonymously, "lo status di persona residente" the status of a person.
      onlyAtEnd: new Set(['in tutto', 'lo stesso', 'per poco', 'a due', 'per dieci', 'sulle prime', 'ci siamo', 'in forma', 'di persona']),
      // "Dicevano sempre che" is they always said that, "non ho fatto altro che" I did nothing but.
      onlyAtStart: new Set(['sempre che', 'altro che']),
      notBefore: {
        // "in vita mia": in my life.
        'in vita': wordSet('mia tua sua nostra vostra loro'),
        // "in serie B": in the second division.
        'in serie': wordSet('a b c d'),
        // "sul posto di lavoro": at work.
        'sul posto': wordSet('di del'),
        // "di mezzo punto": of half a point; "per forza di legge": by force of law; "del genere umano": of mankind.
        'di mezzo': wordSet('punto gruppo milione miliardo secolo chilometro metro litro chilo grado'),
        'per forza': wordSet('di'),
        'del genere': wordSet('umano'),
        // "la via da seguire": the way to follow.
        'via da': wordSet('seguire percorrere'),
      },
      notAfter: {
        // "ha ammesso che": admitted that.
        'ammesso che': wordSet('ho hai ha abbiamo avete hanno avevo avevi aveva avevamo avevano avere avendo avrebbe avrebbero'),
        // "problemi di cuore": heart trouble.
        'di cuore': wordSet('problemi problema malato malata malati malattia malattie attacco attacchi'),
      },
    },
  },
  wordPage: {
    articles: { one: italianArticle, several: italianPluralArticle },
    prefixesAndEndings: { 'ri-': 'again', 'pre-': 'before', '-etto': 'small', '-etta': 'small', '-ino': 'small', '-ina': 'small', '-mente': '-ly' },
  },
  practice: {
    infinitiveAsNoun: 'yes',
    startsThatChangeWordBefore: [/^[aàeèéiìoòuù]/iu, /^(?:s[^aàeèéiìoòuù]|z|gn|ps|pn|x|y)/iu],
  },
});
