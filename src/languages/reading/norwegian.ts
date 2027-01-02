import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import { NEVER } from '../never';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

/** How a sentence begins that leaves out its "jeg" or "vi". The verbs are seldom said there about somebody else. */
const SUBJECT_LEFT_OUT = {
  verbs: wordSet('gleder gledet gledde føler følte koser koset kjeder kjedet gruer gruet skammer bryr angrer konsentrerer befinner befant nøyer nærmer fryder frydet giftet undrer'),
  after: wordSet('og men har hadde ikke'),
};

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
        pronouns: { seg: third(), meg: person('1s', 'jeg', { subjectLeftOut: SUBJECT_LEFT_OUT }), deg: person('2s', 'du'), oss: person('1p', 'vi', { subjectLeftOut: SUBJECT_LEFT_OUT }), dere: person('2p', 'dere') },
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
      formOnlyAfter: { sette: { satt: wordSet('har hadde ha blir ble bli blitt er var være vært') } },
      notAfter: {
        // "glad for at du kom", "frykt for å bli stemplet": the word before asks for its "for", and no purpose is meant.
        'for at': wordSet(`
          glad glade redd redde åpen åpne lei stolt takknemlig engstelig engstelige bekymret takk takke takker takket
          frykt frykten angst bekymring risiko risikoen fare faren trussel trusselen sjanse sjansen sannsynligheten
          mulighet muligheten muligheter potensial grunnlag bevis beviset holdepunkter uttrykk forståelse argument
          argumenter argumentere argumentert ansvar ansvaret skyld skylden vilkåret forutsetning garanti krav
          sørge sørger sørget kritisert anklaget beskyldt
        `),
        'for å': wordSet(`
          redd redde redsel frykt frykten angst kjent ansvarlig ansvar ansvaret terskel terskelen mulighet muligheten
          muligheter risiko risikoen fare faren sjanse sjansen behov behovet takk takke takker unnskyldning stedet
          dømt tiltalt siktet mistenkt anklaget beskyldt straffet bøtelagt arrestert pågrepet kritisert skryt
        `),
      },
      notBefore: {
        // "i vår tid" is in our time, not this spring.
        'i vår': wordSet('tid verden familie kultur region by bygd kommune del egen historie klasse gruppe hverdag generasjon'),
        // "på en måte som", "på toppen av moskeen", "ha rett til å gå".
        'på en måte': wordSet('som at'),
        'på toppen': wordSet('av'),
        // "i starten av november", not "at first".
        'i starten': wordSet('av'),
        // "helse betyr alt for meg": health means everything to me.
        'alt for': wordSet('meg deg ham henne oss dere dem'),
        'ha rett': wordSet('til på'),
        // "er med andre ord" is in other words; "hun er nok en av dem" is probably one of them.
        'være med': wordSet('andre stor store stort'),
        'nok en': wordSet('av'),
      },
      // "noe annet land" is any other country, "i det siste tilfellet" in the last case, "er for meg uforståelig" no pushy person.
      onlyAtEnd: new Set(['noe annet', 'i det siste', 'i det samme', 'være for seg']),
      passive: { by: 'av', helpers: wordSet('er var ble blei blir bli blitt blev blevet vart være vært'), participle: /(et|t|d)$/u },
      verbsWithOtherFirstLetter: new Set(['være']),
    },
  },
  wordPage: {
    articles: { one: byGender({ m: 'en', f: 'ei', n: 'et' }), several: 'no' },
    prefixesAndEndings: { 'u-': 'not', 'gjen-': 'again', 'over-': 'over', 'under-': 'under', '-løs': 'without', '-het': '-ness', '-inne': 'woman' },
    comparison: {
      bySpelling: { adverbs: /^(?:ofte|lenge|seint|sent|snart|tidlig|langt)$/u, comparative: /(?:er|ere)$/u, superlative: /est$/u },
      little: wordSet('lite få'),
    },
  },
});
