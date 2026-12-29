import { describe } from './describe';
import { wordSet } from './word-set';

export const FRENCH = describe({
  code: 'fr',
  offered: {
    name: 'French',
    starterBook: { title: 'Histoires de Global Storybooks', author: 'African Storybook', file: 'fr.epub', levels: [5, 10, 8, 4, 2] },
    sample: {
      sentence: 'Le renard brun rapide saute par-dessus le chien paresseux.',
      words: ['renard', 'chien'],
      letters: 'Aa',
    },
    definitionScore: { fit: 96, misleading: 2, measured: '2026-12-29' },
    phraseScore: { right: 97.5, misleading: 2.5, missed: 6.5, grammar: true, measured: '2026-12-29' },
    formExample: ['allons', 'aller'],
  },
  writing: {
    commonWords: 'le la les de des et est un une du que qui dans pour pas ne il elle au sur avec se ce son sa était',
    headingWords: { chapter: ['chapitre'], part: ['partie', 'livre'] },
  },
  words: {
    joinedByApostrophe: ['l', 'd', 'j', 'm', 't', 's', 'n', 'c', 'qu', 'jusqu', 'lorsqu', 'puisqu', 'quoiqu'],
    hyphenJoins: 'no',
    smallWordsInNames: ['de', 'du', 'des', 'la', 'le'],
    afterDividing: 'leave out the t of a-t-il',
    titlesWithFullStop: ['Mme', 'Mlle', 'Mmes', 'Dr'],
  },
  dictionaryForm: {
    agreeingParticiples: {
      endings: ['es', 'e', 's'],
      first: '',
      feminineHasOwnPage: true,
      isParticipleOf: (word, verb) => (/er$/u.test(verb) ? word === verb.replace(/er$/u, 'é') : /(?:ir|re)$/u.test(verb) && /[iust]$/u.test(word) && !/ant$/u.test(word)),
    },
  },
  definitions: {
    nameOnWiktionary: 'French',
    adjectives: 'some before the noun',
    determinersBeforeNoun: new Set(['certain', 'certaine']),
    articleNotPronoun: { unlessAfter: wordSet('qui ne n on sans me te se nous vous je tu il elle ils elles') },
  },
});
