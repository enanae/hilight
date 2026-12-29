import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import { NEVER } from '../never';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

/** How a sentence begins that leaves out its "jag" or "vi". The verbs are seldom said there about somebody else. */
const SUBJECT_LEFT_OUT = {
  verbs: wordSet('känner kände förväntar förväntade bestämde bestämmer ångrar ångrade vänder vände använde använder gläder gladde skyndar bryr klippte klipper lärde befinner befann närmar unnade klarade anmälde förväntat väntat bestämt lärt använt klippt ångrat känt'),
  after: wordSet('och men har hade inte'),
};

export const SWEDISH = describeReading({
  code: 'sv',
  phrases: {
    // Only after "to be": a participle after "to have" is seldom written like another word here.
    participleAfterHelpingVerb: {
      have: new Set(),
      reflexiveBe: NEVER,
      be: NEVER,
      afterBe: NEVER,
      participle: NEVER,
      nouns: new Set(),
      state: { be: /^(?:är|var|blir)$/u, followedBy: wordSet('och men eller idag nu för'), anyAdjective: true },
    },
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'att',
      infinitive: /[aeiouyåäö]$/u,
      subjects: ['jag', 'du', 'han', 'hon', 'den', 'det', 'vi', 'ni', 'de'],
      auxiliaries: ['ha', 'vara', 'bli'],
      reflexive: {
        // The treebank marks none as reflexive, so the counted list was empty.
        // With the spoken spellings books also print ("mej", "dej", "sej"), as the separable-verb copy had them.
        pronouns: { sig: third(), sej: third(), mig: person('1s', 'jag', { subjectLeftOut: SUBJECT_LEFT_OUT }), mej: person('1s', 'jag', { subjectLeftOut: SUBJECT_LEFT_OUT }), dig: person('2s', 'du'), dej: person('2s', 'du'), oss: person('1p', 'vi', { subjectLeftOut: SUBJECT_LEFT_OUT }), er: person('2p', 'ni') },
        dictionary: 'sig',
        name: (verb) => `${verb} sig`,
        verbOf: () => null,
        helping: ['ha'],
        between: [],
      },
      not: ['inte', 'icke'],
    },
    expressionMatching: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
    grammarWords: wordSet(`
      och i på till av för med som att det en ett den de dem där här då nu om från men så eller när än eftersom
      jag du han hon vi ni mig dig honom henne oss er sig man
      min mitt mina din ditt dina sin sitt sina hans hennes vår vårt våra ert era deras dess
      är var varit har hade haft blir blev blivit kan kunde ska skulle vill ville måste får fick inte vid hos under över efter före utan mot
    `),
    notThisPhrase: {
      notAfter: {
        // "rädd för att falla", "risken för att": the word before asks for its "för", and no purpose is meant.
        'för att': wordSet(`
          rädd rädda risk risken stället misstänkt misstänkta åtalad åtalade dömd dömda anklagad anklagade tack tacka
          tacksam förståelse ansvar ansvaret ansvarig känd kända orolig oroliga oro ängslan ångest rädsla rädslan
          förutsättning förutsättningen förutsättningar möjlighet möjligheten bevis argument sannolikheten
        `),
      },
      notBefore: {
        // "få rätt till asyl" is to get the right to it; "med ens eget namn" is with your own name.
        'få rätt': wordSet('till att'),
        // "jag går om en minut" is in a minute; "gå om honom" to pass him.
        'gå om': wordSet('en ett två tre fyra fem tio några ungefär natten dagen morgonen kvällen'),
        'med ens': wordSet('eget egen egna'),
        // "ett skåp stod till vänster om honom": a cupboard stood on his left.
        'stå till': wordSet('vänster höger'),
      },
      passive: { by: 'av', helpers: wordSet('är var blev blir bli blivit vara varit'), participle: /(en|na|ad|ade|at|t|dd|dda)$/u },
      verbsWithOtherFirstLetter: new Set(['vara']),
      formOnlyAfter: { sätta: { satt: wordSet('har hade ha') } },
      strongParticiple: /(en|na)$/u,
    },
  },
  wordPage: {
    articles: { one: byGender({ n: 'ett', c: 'en' }), several: 'no' },
    prefixesAndEndings: { 'o-': 'not', 'åter-': 'again', 'miss-': 'wrongly', '-lös': 'without', '-are': 'person who does it', '-het': '-ness', '-inna': 'woman' },
    comparison: {
      bySpelling: { adverbs: /^(?:ofta|länge|sent|tidigt|långt|djupt|dåligt|svårt|allvarligt|gärna|fort)$/u, comparative: /re$/u, superlative: /st$/u },
      little: wordSet('lite få'),
    },
  },
});
