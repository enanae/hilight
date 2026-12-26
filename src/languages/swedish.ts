import { byGender } from './by-gender';
import { describe } from './describe';
import { person, third } from './reflexive-pronouns';
import { wordSet } from './word-set';

export const SWEDISH = describe({
  code: 'sv',
  offered: {
    name: 'Swedish',
    starterBook: { title: 'Berättelser från Global Storybooks', author: 'African Storybook', file: 'sv.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Den snabba bruna räven hoppar över den lata hunden.',
      words: ['räv', 'hund'],
      wordsInSentence: ['räven', 'hunden'],
      letters: 'Aa',
    },
    definitionScore: { fit: 94, misleading: 3, measured: '2026-12-24' },
    phraseScore: { right: 91, misleading: 9, missed: 5, grammar: true, measured: '2026-12-16' },
    formExample: ['gick', 'gå'],
  },
  writing: {
    commonWords: 'och att det som en är på av för med till den inte har de jag om var så han hon ett',
    headingWords: { chapter: ['kapitel'], part: ['del'] },
  },
  definitions: {
    nameOnWiktionary: 'Swedish',
    adjectives: 'before the noun',
  },
  dictionaryForm: {
    genitiveS: 'in the table',
    joinedWords: {
      dividedAt: 'letters',
      linkers: ['s', 'e'],
      droppedVowels: ['e', 'a'],
      // Not ur (a clock) or bi (a bee: bikupa).
      prefixes: new Set(['o', 'und', 'miss', 'van', 'be', 'åter', 'sam']),
      suffixes: new Set(['het', 'lös', 'skap']),
      linkingSAfter: ['ing', 'het', 'tion', 'dom', 'else', 'skap', 'tet', 'nad'],
      verbalNoun: /^else(?:n|r|rne|rna|ne)?s?$/u,
      nounEndings: ['', 'en', 'et', 'n', 't', 'ar', 'or', 'er', 'r', 'arna', 'orna', 'erna', 'na', 'a'],
      nameGenitives: ['s'],
      namesLikeTwoWords: true,
      mostlyMissingFromTable: true,
    },
    separateParticles: {
      stand: 'after the verb',
      particles: wordSet('av bort efter emot fast fram från för hem ifrån igen ihop in iväg kvar med ner om på sönder till tillbaka undan upp ut åt över'),
      mayStandBetween: wordSet('den inte aldrig också alltid bara ju nog väl'),
      alsoPrepositions: wordSet('av efter emot från för med om på till åt över'),
    },
  },
  phrases: {
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'att',
      infinitive: /[aeiouyåäö]$/u,
      subjects: ['jag', 'du', 'han', 'hon', 'den', 'det', 'vi', 'ni', 'de'],
      auxiliaries: ['ha', 'vara', 'bli'],
      reflexive: {
        // The treebank marks none as reflexive, so the counted list was empty.
        // With the spoken spellings books also print ("mej", "dej", "sej"), as the separable-verb copy had them.
        pronouns: { sig: third(), sej: third(), mig: person('1s', 'jag'), mej: person('1s', 'jag'), dig: person('2s', 'du'), dej: person('2s', 'du'), oss: person('1p', 'vi'), er: person('2p', 'ni') },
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
      passive: { by: 'av', helpers: wordSet('är var blev blir bli blivit vara varit'), participle: /(en|na|ad|ade|at|t|dd|dda)$/u },
      verbsWithOtherFirstLetter: new Set(['vara']),
      strongParticiple: /(en|na)$/u,
    },
  },
  wordPage: {
    articles: { one: byGender({ n: 'ett', c: 'en' }), several: 'no' },
    prefixesAndEndings: { 'o-': 'not', 'åter-': 'again', 'miss-': 'wrongly', '-lös': 'without', '-are': 'person who does it', '-het': '-ness', '-inna': 'woman' },
  },
});
