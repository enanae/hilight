import { byGender } from './by-gender';
import { describe } from './describe';

export const GERMAN = describe({
  code: 'de',
  offered: {
    name: 'German',
    starterBook: { title: 'Geschichten von Global Storybooks', author: 'African Storybook', file: 'de.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Der schnelle braune Fuchs springt über den faulen Hund.',
      words: ['Fuchs', 'Hund'],
      letters: 'Aa',
    },
  },
  writing: {
    nounsHaveCapitals: 'yes',
    commonWords: 'der die das und ist nicht ein eine zu den dem mit sich auf des von er sie es ich war auch aber',
  },
  definitions: {
    nameOnWiktionary: 'German',
    askForPageAtOnce: { value: 'no', measured: '2026-11' },
    searchFindsForm: { value: 'no', measured: '2026-11' },
  },
  phrases: {
    pronounForSeveral: {
      pronouns: new Set(['sie']),
      subjects: new Set(['ich', 'du', 'er', 'es', 'wir', 'ihr', 'man']),
      verbLast: new Set(['dass', 'daß', 'weil', 'wenn', 'ob', 'als', 'obwohl', 'bevor', 'nachdem', 'damit', 'während', 'bis', 'seit', 'seitdem', 'falls', 'sobald', 'solange', 'da', 'wie', 'wo', 'der', 'die', 'das', 'den', 'dem', 'denen', 'dessen', 'deren', 'was', 'welche', 'welcher', 'welches', 'welchen', 'welchem']),
      pluralBe: new Set(['sind', 'seien']),
      politeCapital: true,
    },
  },
  wordPage: {
    articles: { one: byGender({ m: 'der', f: 'die', n: 'das' }), several: byGender({ m: 'die', f: 'die', n: 'die' }) },
  },
});
