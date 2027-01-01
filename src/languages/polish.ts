import { describe } from './describe';

export const POLISH = describe({
  code: 'pl',
  offered: {
    name: 'Polish',
    starterBook: { title: 'Opowiadania z Global Storybooks', author: 'African Storybook', file: 'pl.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Szybki brązowy lis przeskakuje nad leniwym psem.',
      words: ['lis', 'pies'],
      wordsInSentence: ['lis', 'psem'],
      letters: 'Aa',
    },
    definitionScore: { fit: 88, misleading: 3, measured: '2026-12-29' },
    phraseScore: { right: 97.5, misleading: 2.5, missed: 6.5, grammar: true, measured: '2026-12-29' },
  },
  writing: {
    commonWords: 'i w nie się na z że do to jest jak a ale o co po tak od za był jego',
    headingWords: { chapter: ['rozdział'], part: ['część'] },
  },
  dictionaryForm: {
    declinedParticiples: {
      kinds: [
        // siedzącego, zbudowanych, otwartymi.
        { stem: /(?:ąc|[aeoiy]n|t)$/u, endings: ['a', 'e', 'ego', 'emu', 'ym', 'ej', 'ą', 'ych', 'ymi'], first: 'y' },
      ],
      verb: /[ćc]$/u,
    },
  },
  definitions: {
    nameOnWiktionary: 'Polish',
    searchFindsForm: { value: 'no', measured: '2026-11' },
    adjectives: 'before the noun',
  },
});
