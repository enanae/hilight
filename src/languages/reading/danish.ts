import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import { NEVER } from '../never';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

/** How a sentence begins that leaves out its "jeg" or "vi". The verbs are seldom said there about somebody else. */
const SUBJECT_LEFT_OUT = {
  verbs: wordSet('glæder glædede føler følte hygger hyggede keder kedede skammer skammede bryder befinder befandt nærmer giftede glædet'),
  after: wordSet('og men har havde ikke'),
};

export const DANISH = describeReading({
  code: 'da',
  phrases: {
    // Only after "to be": a participle after "to have" is seldom written like another word here.
    participleAfterHelpingVerb: {
      have: new Set(),
      reflexiveBe: NEVER,
      be: NEVER,
      afterBe: NEVER,
      participle: NEVER,
      nouns: new Set(),
      state: { be: /^(?:er|var|bliver)$/u, followedBy: wordSet('og men eller nu for'), anyAdjective: true },
    },
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'at',
      infinitive: /[aeiouyæøå]$/u,
      subjects: ['jeg', 'du', 'han', 'hun', 'den', 'det', 'vi', 'i', 'de'],
      auxiliaries: ['have', 'være', 'blive'],
      reflexive: {
        pronouns: { sig: third(), mig: person('1s', 'jeg', { subjectLeftOut: SUBJECT_LEFT_OUT }), dig: person('2s', 'du'), os: person('1p', 'vi', { subjectLeftOut: SUBJECT_LEFT_OUT }), jer: person('2p', 'i') },
        dictionary: 'sig',
        name: (verb) => `${verb} sig`,
        verbOf: () => null,
        helping: ['have'],
        between: [],
      },
      not: ['ikke'],
    },
    expressionMatching: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
    grammarWords: wordSet(`
      og i på til af for med som at det en et den de dem der her da nu om fra men så eller når end hvis fordi
      jeg du han hun vi mig dig ham hende os jer sig man
      min mit mine din dit dine sin sit sine hans hendes vores jeres deres dets dens
      er var været har havde haft bliver blev blevet kan kunne skal skulle vil ville må måtte ikke ved hos under over efter før uden mod
    `),
    notThisPhrase: {
      // "blev ved ulykken kvæstet" was hurt in the accident; "han blev ved" he kept on.
      onlyAtEnd: new Set(['få på', 'blive ved']),
      notAfter: {
        // "glad for at", "mulighed for at": the word before asks for its "for", and no purpose is meant.
        'for at': wordSet(`
          glad glade lykkelig lykkelige bange nervøs ked kendt ivrig ansvarlig stolt tak takke takker takkede
          mulighed muligheden muligheder risiko risikoen fare faren frygt frygten skræk angst chance chancen
          interesse ansvar ansvaret bevis garanti argument grundlag stedet sørge sørger sørgede sørget
          beskyldes beskyldt anklaget dømt sigtet tiltalt mistænkt straffet kritiseret
        `),
        // "jeg ved at du er her": I know that you are here.
        'ved at': wordSet('jeg du han hun vi i de man alle ingen nogen hvem er var været være'),
        // "et hold af efterforskere" is a team, "et tag på Violvej" a roof, "blev fundet på en skråning" was found on.
        'holde af': new Set(['et']),
        'tage på': new Set(['et']),
        'finde på': wordSet('blev bliver blevet er var'),
      },
      notBefore: {
        'tale ud': new Set(['fra', 'i', 'på', 'til']),
        // "i starten af juni" is no "at first"; "have ondt af" is to feel sorry for.
        'i starten': new Set(['af']),
        'have ondt': new Set(['af']),
        // "med mindre end en meter" is with less than a metre; "for resten af sæsonen" for the rest of it.
        'med mindre': new Set(['end']),
        'for resten': new Set(['af']),
      },
      // "helt i hegnet" is absurd; "et hul i hegnet" is a hole in the fence.
      onlyWithEarlier: { 'i hegnet': wordSet('helt fuldstændig langt') },
      passive: { by: 'af', helpers: wordSet('er var blev bliver blive blevet være været'), participle: /(et|t|d)$/u },
      verbsWithOtherFirstLetter: new Set(['være']),
      politeYou: 'de',
    },
  },
  wordPage: {
    articles: { one: byGender({ n: 'et', c: 'en' }), several: 'no' },
    prefixesAndEndings: { 'u-': 'not', 'gen-': 'again', '-løs': 'without', '-hed': '-ness', '-inde': 'woman' },
    comparison: {
      // The table often lacks smukkeste, beside smukkest.
      superlative: [{ takenOff: 0, endings: wordSet('e') }],
      bySpelling: { adverbs: /^(?:ofte|tit|længe|sent|tidligt|langt)$/u, comparative: /ere$/u, superlative: /est$/u },
      little: wordSet('lidt få'),
    },
  },
});
