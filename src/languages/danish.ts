import { byGender } from './by-gender';
import { describe } from './describe';
import { person, third } from './reflexive-pronouns';
import { wordSet } from './word-set';

export const DANISH = describe({
  code: 'da',
  offered: {
    name: 'Danish',
    starterBook: { title: 'Fortællinger fra Global Storybooks', author: 'African Storybook', file: 'da.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Den hurtige brune ræv springer over den dovne hund.',
      words: ['ræv', 'hund'],
      letters: 'Aa',
    },
    definitionScore: { fit: 90, misleading: 3, measured: '2026-12-15' },
    phraseScore: { right: 93, misleading: 8, missed: 4, grammar: true, measured: '2026-12-16' },
    formExample: ['gik', 'gå'],
  },
  writing: {
    commonWords: 'og i det som en er på af for med til den ikke har de jeg om var så han hun et at',
    wordsUnlikeNeighbour: { neighbour: 'nb', words: 'af at mig dig sig nu efter noget blev havde lidt hende hvad mod' },
    headingWords: { chapter: ['kapitel'], part: ['del'] },
  },
  words: {
    titlesWithFullStop: ['Hr', 'Dr', 'Prof'],
  },
  dictionaryForm: {
    genitiveS: 'in the table',
    // Before the reform of 1948.
    olderSpellings: {
      changes: [{ from: 'aa', to: 'å' }],
      first: { skulde: 'skulle', vilde: 'ville' },
      hallmarks: new Set(['paa', 'saa', 'naar', 'faa', 'gaa', 'staa', 'maatte', 'ogsaa', 'skulde', 'vilde', 'aar', 'haand', 'laa', 'saae', 'blaa']),
    },
    joinedWords: {
      dividedAt: 'letters',
      linkers: ['s', 'e'],
      // Not ur (a clock), bi (a bee: bikube) or gen (a gene: gensplejset), which start joined words as often as the prefix does.
      prefixes: new Set(['u', 'und', 'mis', 'van', 'be', 'sam']),
      suffixes: new Set(['hed', 'løs']),
      linkingSAfter: ['ing', 'hed', 'tion', 'dom', 'else', 'skab', 'tet'],
      verbalNoun: /^else(?:n|r|rne|rna|ne)?s?$/u,
      nounEndings: ['', 'en', 'et', 'n', 'er', 'r', 'ene', 'ne', 'e'],
      nameGenitives: ['s'],
      namesLikeTwoWords: true,
      mostlyMissingFromTable: true,
    },
    separateParticles: {
      stand: 'after the verb',
      particles: wordSet('af bort efter fast fra frem hjem igen ind løs med ned om op over på sammen til tilbage ud væk'),
      mayStandBetween: wordSet('den ikke aldrig også altid bare jo nok vel'),
      alsoPrepositions: wordSet('af efter fra med om over på til'),
    },
  },
  definitions: {
    nameOnWiktionary: 'Danish',
    adjectives: 'before the noun',
  },
  phrases: {
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'at',
      infinitive: /[aeiouyæøå]$/u,
      subjects: ['jeg', 'du', 'han', 'hun', 'den', 'det', 'vi', 'i', 'de'],
      auxiliaries: ['have', 'være', 'blive'],
      reflexive: {
        pronouns: { sig: third(), mig: person('1s', 'jeg'), dig: person('2s', 'du'), os: person('1p', 'vi'), jer: person('2p', 'i') },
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
      onlyAtEnd: new Set(['få på']),
      notBefore: { 'tale ud': new Set(['fra', 'i', 'på', 'til']) },
      passive: { by: 'af', helpers: wordSet('er var blev bliver blive blevet være været'), participle: /(et|t|d)$/u },
      verbsWithOtherFirstLetter: new Set(['være']),
      politeYou: 'de',
    },
  },
  wordPage: {
    articles: { one: byGender({ n: 'et', c: 'en' }), several: 'no' },
    prefixesAndEndings: { 'u-': 'not', 'gen-': 'again', '-løs': 'without', '-hed': '-ness', '-inde': 'woman' },
  },
});
