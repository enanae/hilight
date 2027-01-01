import { describe } from './describe';
import { wordSet } from './word-set';

export const DUTCH = describe({
  code: 'nl',
  offered: {
    name: 'Dutch',
    starterBook: { title: 'Verhalen van Global Storybooks', author: 'African Storybook', file: 'nl.epub', levels: [5, 5] },
    sample: {
      sentence: 'De snelle bruine vos springt over de luie hond.',
      words: ['vos', 'hond'],
      letters: 'Aa',
    },
    definitionScore: { fit: 93, misleading: 2, measured: '2026-12-29' },
    phraseScore: { right: 100, misleading: 0, missed: 3.3, grammar: true, measured: '2026-12-29' },
    formExample: ['ging', 'gaan'],
  },
  writing: {
    commonWords: 'de het een en van ik te dat die in is niet op hij zij met voor was maar ze er aan',
    headingWords: { chapter: ['hoofdstuk'], part: ['deel'] },
    capitalsInLongNames: 'yes',
  },
  words: {
    startWithApostrophe: ['t', 's', 'n', 'k', 'm', 'r', 'ns'],
    smallWordsInNames: ['van', 'der', 'de'],
    titlesWithFullStop: ['Dr', 'Drs', 'Prof'],
  },
  dictionaryForm: {
    // The table took staten "states" for staan "to stand" (27 Dec 2026).
    askedForAForm: 'endings first',
    agreeingParticiples: {
      endings: ['e'],
      first: '',
      // erkennen, erkend, erkende; but volgend is "following", from volgen.
      isParticipleOf: (word, verb) => /n$/u.test(verb) && /(?:[td]|en)$/u.test(word) && word !== `${verb}d`,
    },
    joinedWords: {
      dividedAt: 'letters',
      // enkelspel + toernooi, stad-s-park, boek-en-kast, zonn-e-bloem.
      linkers: ['s', 'en', 'e'],
      prefixes: new Set(['on', 'mis', 'be', 'ver', 'ont', 'her', 'ge']),
      suffixes: new Set(['heid', 'loos', 'schap']),
      endingsAfterDouble: ['e', 'en', 'er', 'ere', 'st', 'ste', 's'],
      nameGenitives: ['s'],
      namesLikeTwoWords: true,
    },
    separateParticles: {
      stand: 'at the end of the clause',
      particles: wordSet('aan af achter achterna bij binnen buiten dicht door in langs mee mis na neer om op open over samen tegen terug thuis toe uit vast voor voorbij weg'),
      // "Waar wacht je op?", "Ik denk er niet aan".
      prepositionLeftBehindBy: new Set(['er', 'daar', 'hier', 'waar']),
      neverJoined: new Set(['zijn']),
    },
  },
  definitions: {
    nameOnWiktionary: 'Dutch',
    adjectives: 'before the noun',
  },
});
