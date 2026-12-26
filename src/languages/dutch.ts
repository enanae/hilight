import { byGender } from './by-gender';
import { describe } from './describe';
import { person, third } from './reflexive-pronouns';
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
    definitionScore: { fit: 96, misleading: 1, measured: '2026-12-24' },
    phraseScore: 'not checked',
    formExample: ['ging', 'gaan'],
  },
  writing: {
    commonWords: 'de het een en van ik te dat die in is niet op hij zij met voor was maar ze er aan',
    headingWords: { chapter: ['hoofdstuk'], part: ['deel'] },
  },
  words: {
    startWithApostrophe: ['t', 's', 'n', 'k', 'm', 'r', 'ns'],
    smallWordsInNames: ['van', 'der', 'de'],
    titlesWithFullStop: ['Dr', 'Drs', 'Prof'],
  },
  dictionaryForm: {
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
  phrases: {
    pronounForSeveral: {
      pronouns: new Set(['ze', 'zij']),
      subjects: new Set(['ik', 'jij', 'je', 'hij', 'het', 'we', 'wij', 'jullie', 'u', 'men']),
      verbLast: new Set(['dat', 'omdat', 'als', 'of', 'toen', 'wanneer', 'terwijl', 'hoewel', 'voordat', 'nadat', 'zodat', 'totdat', 'sinds', 'zodra', 'die', 'wat', 'waar']),
      pluralBe: new Set(['zijn']),
      politeCapital: false,
    },
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'te',
      infinitive: /en$|^(?:zijn|doen|gaan|slaan|staan|zien)$/u,
      subjects: ['ik', 'jij', 'je', 'hij', 'zij', 'ze', 'het', 'wij', 'we', 'jullie', 'u'],
      auxiliaries: ['hebben', 'zijn', 'worden'],
      reflexive: {
        // The counted list had "ons=ik": "ons" is the reflexive of wij/we.
        pronouns: { zich: third(), me: person('1s', 'ik'), mij: person('1s', 'ik'), je: person('2s', 'je'), ons: person('1p', 'we') },
        dictionary: 'zich',
        name: (verb) => `zich ${verb}`,
        verbOf: () => null,
        apart: true,
        helping: ['hebben'],
        between: [],
      },
      not: ['niet'],
      verbLast: true,
    },
    expressionMatching: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
    grammarWords: wordSet(`
      de het een en of maar want dus dat die dit deze wat wie waar als dan in op aan van voor met door bij naar uit tot om over onder tegen zonder
      ik jij je hij zij ze wij we jullie u mij me hem haar ons hen hun zich men
      mijn jouw uw zijn onze ons
      is was ben bent waren heb hebt heeft had hadden word wordt werd kan kun kunt kunnen kon zal zou wil wilt moet mag niet er
    `),
    notThisPhrase: { mostlyLiteral: /^(?:het|'t)\s\p{L}+n$/iu },
  },
  wordPage: {
    articles: { one: byGender({ n: 'het', m: 'de', f: 'de', c: 'de' }), several: byGender({ m: 'de', f: 'de', n: 'de', c: 'de' }) },
    prefixesAndEndings: { 'on-': 'not', 'her-': 'again', '-loos': 'without', '-heid': '-ness', '-tje': 'small', '-je': 'small' },
  },
});
