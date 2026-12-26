import { byGender } from './by-gender';
import { describe } from './describe';
import { person, third } from './reflexive-pronouns';
import { NORWEGIAN_OLDER_SPELLINGS } from './norwegian-older-spellings';
import { wordSet } from './word-set';

export const NORWEGIAN = describe({
  code: 'nb',
  offered: {
    name: 'Norwegian',
    starterBook: { title: 'Fortellinger fra Global Storybooks', author: 'African Storybook', file: 'nb.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Den raske brune reven hopper over den late hunden.',
      words: ['rev', 'hund'],
      wordsInSentence: ['reven', 'hunden'],
      letters: 'Aa',
    },
    definitionScore: { fit: 93, misleading: 2, measured: '2026-12-24' },
    phraseScore: { right: 95, misleading: 2.5, missed: 6.25, grammar: true, measured: '2026-12-17' },
    formExample: ['gikk', 'gå'],
  },
  writing: {
    commonWords: 'og i det som en er på av for med til den ikke har de jeg om var så han hun et å',
    wordsUnlikeNeighbour: { neighbour: 'da', words: 'av å meg deg seg nå etter noe ble hadde litt henne hva mot' },
    headingWords: { chapter: ['kapittel'], part: ['del'] },
  },
  words: {
    titlesWithFullStop: ['Hr', 'Dr', 'Prof'],
  },
  dictionaryForm: {
    genitiveS: 'not in the table',
    olderSpellings: NORWEGIAN_OLDER_SPELLINGS,
    joinedWords: {
      dividedAt: 'letters',
      linkers: ['s', 'e'],
      // Not ur, a clock: urmaker (check of each language, 18 Dec 2026).
      prefixes: new Set(['u', 'unn', 'mis', 'van', 'be', 'gjen', 'sam', 'bi']),
      suffixes: new Set(['het', 'løs']),
      linkingSAfter: ['ing', 'het', 'sjon', 'dom', 'else', 'skap', 'tet', 'nad'],
      verbalNoun: /^else(?:n|r|rne|rna|ne)?s?$/u,
      nounEndings: ['', 'en', 'et', 'a', 'er', 'r', 'ene', 'ne', 'e', 'n'],
      nameGenitives: ['s'],
      namesLikeTwoWords: true,
      mostlyMissingFromTable: true,
      recordedSplits: true,
    },
    separateParticles: {
      stand: 'after the verb',
      particles: wordSet('av bort etter fast fra fram frem hjem igjen igjennom inn løs med ned om opp over på sammen til tilbake unna ut vekk'),
      mayStandBetween: wordSet('den ikke ikkje aldri også alltid bare jo nok vel'),
      alsoPrepositions: wordSet('av etter fra med om over på til'),
    },
  },
  definitions: {
    nameOnWiktionary: 'Norwegian Bokmål',
    secondNameOnWiktionary: { code: 'nn', name: 'Norwegian Nynorsk' },
    searchFindsForm: { value: 'no', measured: '2026-11' },
    adjectives: 'before the noun',
    // Also "et stort tre", Nynorsk "eit tre": "Under et tre sitter en rev" was "three" (26 Dec 2026).
    nounLikeNumber: { noun: 'tre', after: /(?<!\p{L})ei?t\s+(?:\p{L}+t\s+|lite\s+)?$/iu },
  },
  phrases: {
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
