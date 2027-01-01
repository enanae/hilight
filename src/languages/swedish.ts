import { describe } from './describe';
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
    definitionScore: { fit: 95, misleading: 2, measured: '2026-12-29' },
    phraseScore: { right: 92.5, misleading: 7.5, missed: 1.1, grammar: true, measured: '2026-12-29' },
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
    askedForAForm: 'the table first',
    genitiveS: 'in the table',
    joinedWords: {
      dividedAt: 'letters',
      linkers: ['s', 'e'],
      droppedVowels: ['e', 'a'],
      // Not ur (a clock) or bi (a bee: bikupa).
      prefixes: new Set(['o', 'und', 'miss', 'van', 'be', 'åter', 'sam']),
      suffixes: new Set(['het', 'lös', 'skap']),
      linkingSAfter: ['ing', 'het', 'tion', 'dom', 'else', 'skap', 'tet', 'nad', 'handel'],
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
});
