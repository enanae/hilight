import { byGender } from './by-gender';
import { describe } from './describe';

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
  },
  writing: {
    commonWords: 'de het een en van ik te dat die in is niet op hij zij met voor was maar ze er aan',
  },
  words: {
    startWithApostrophe: ['t', 's', 'n', 'k', 'm', 'r', 'ns'],
    smallWordsInNames: ['van', 'der', 'de'],
  },
  dictionaryForm: {
    agreeingParticiples: {
      endings: ['e'],
      first: '',
      // erkennen, erkend, erkende; but volgend is "following", from volgen.
      isParticipleOf: (word, verb) => /n$/u.test(verb) && /(?:[td]|en)$/u.test(word) && word !== `${verb}d`,
    },
  },
  definitions: {
    nameOnWiktionary: 'Dutch',
  },
  phrases: {
    pronounForSeveral: {
      pronouns: new Set(['ze', 'zij']),
      subjects: new Set(['ik', 'jij', 'je', 'hij', 'het', 'we', 'wij', 'jullie', 'u', 'men']),
      verbLast: new Set(['dat', 'omdat', 'als', 'of', 'toen', 'wanneer', 'terwijl', 'hoewel', 'voordat', 'nadat', 'zodat', 'totdat', 'sinds', 'zodra', 'die', 'wat', 'waar']),
      pluralBe: new Set(['zijn']),
      politeCapital: false,
    },
  },
  wordPage: {
    articles: { one: byGender({ n: 'het', m: 'de', f: 'de', c: 'de' }), several: byGender({ m: 'de', f: 'de', n: 'de', c: 'de' }) },
  },
});
