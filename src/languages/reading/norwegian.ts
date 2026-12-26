import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import { NEVER } from '../never';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const NORWEGIAN = describeReading({
  code: 'nb',
  phrases: {
    // Only after "to be": a participle after "to have" is seldom written like another word here.
    participleAfterHelpingVerb: {
      have: new Set(),
      reflexiveBe: NEVER,
      be: NEVER,
      afterBe: NEVER,
      participle: NEVER,
      nouns: new Set(),
      state: { be: /^(?:er|var|blir)$/u, followedBy: wordSet('og men eller nå for'), anyAdjective: true },
    },
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'å',
      infinitive: /[aeiouyæøå]$/u,
      subjects: ['jeg', 'du', 'han', 'hun', 'den', 'det', 'vi', 'dere', 'de'],
      auxiliaries: ['ha', 'være', 'bli'],
      reflexive: {
        pronouns: { seg: third(), meg: person('1s', 'jeg'), deg: person('2s', 'du'), oss: person('1p', 'vi'), dere: person('2p', 'dere') },
        dictionary: 'seg',
        name: (verb) => `${verb} seg`,
        verbOf: () => null,
        helping: ['ha'],
        between: [],
      },
      not: ['ikke'],
    },
    expressionMatching: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
    // Nynorsk's grammar words too: a book written in it is read as Norwegian.
    grammarWords: wordSet(`
      og i på til av for med som at det en et ei den de dem der her da nå om fra men så eller når enn hvis fordi
      ved under over etter før mot uten hos mellom inn ut opp ned bort hjem
      jeg du han hun vi dere meg deg seg oss ham henne
      min mitt mine din ditt dine sin sitt sine hans hennes vår vårt våre deres dens dets
      ikke også bare jo vel nok visst noe noen ingen alle hver hvert
      er var vært har hadde blir ble blitt kan kunne skal skulle vil ville må måtte bør burde
      hva hvem hvor hvordan hvorfor hvilken hvilket hvilke
      eg ein eit dei dykk ho me frå då ikkje òg berre noko nokon nokre kva kven kvar korleis kvifor vere vore
    `),
    commonestWords: wordSet(`
      være ha gjøre gå komme si se få ta gi stå ligge sitte vite tro tenke
      ting gang tid dag år mann kvinne liv verden del godt bra stor liten ny første mye mange lite annen andre samme
    `),
    notThisPhrase: {
      passive: { by: 'av', helpers: wordSet('er var ble blei blir bli blitt blev blevet vart være vært'), participle: /(et|t|d)$/u },
      verbsWithOtherFirstLetter: new Set(['være']),
    },
  },
  wordPage: {
    articles: { one: byGender({ m: 'en', f: 'ei', n: 'et' }), several: 'no' },
    prefixesAndEndings: { 'u-': 'not', 'gjen-': 'again', 'over-': 'over', 'under-': 'under', '-løs': 'without', '-het': '-ness', '-inne': 'woman' },
  },
});
