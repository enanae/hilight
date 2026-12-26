import { byGender } from './by-gender';
import { describe } from './describe';
import { person, third } from './reflexive-pronouns';
import type { ArticleFor } from './shape';
import { wordSet } from './word-set';

/** A vowel, or an h: the article is then written l’ (l’eau, l’homme). */
const VOWEL_START = /^[aeiouàâäéèêëîïôöùûüœæhAEIOUÀÂÄÉÈÊËÎÏÔÖÙÛÜŒÆH]/;

const frenchArticle: ArticleFor = (gender, word) => byGender(VOWEL_START.test(word) ? { m: 'l’', f: 'l’' } : { m: 'le', f: 'la' })(gender, word);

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
    definitionScore: { fit: 95, misleading: 2, measured: '2026-12-24' },
    phraseScore: { right: 90, misleading: 10, missed: 6, grammar: true, measured: '2026-12-16' },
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
  phrases: {
    verbs: {
      // -oir (voir, pouvoir) ends in -ir.
      infinitive: /(?:er|ir|re)$/u,
      subjects: ['je', "j'", 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles'],
      auxiliaries: ['avoir', 'être'],
      reflexive: {
        // The counted list had "lui-même" (an emphatic pronoun, no reflexive) and lacked "te".
        pronouns: {
          se: third(),
          "s'": third(),
          me: person('1s', 'je'),
          "m'": person('1s', 'je'),
          te: person('2s', 'tu'),
          "t'": person('2s', 'tu'),
          nous: person('1p', 'nous', { doubled: true }),
          vous: person('2p', 'vous', { doubled: true }),
        },
        dictionary: 'se',
        name: (verb) => (/^[aeiouhâéèêîôû]/iu.test(verb) ? `s'${verb}` : `se ${verb}`),
        verbOf: () => null,
        apart: true,
        // A reflexive verb's compound tenses take être only ("il s'est rendu compte"); other verbs avoir.
        helping: ['être'],
        between: ['le', 'la', 'les', "l'", 'en', 'y'],
      },
    },
    expressionMatching: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
    participleAfterHelpingVerb: {
      have: new Set('ai as a avons avez ont avais avait avions aviez avaient eut eurent aurai aura auront aie ait aient aurais aurait auraient ayant'.split(' ')),
      reflexiveBe: /^[mts]e? (?:suis|es|est|sont|étais|était|étaient|fut|furent|sera|seront|soit|soient|serait|seraient)$/u,
      be: /^(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|fut|furent|sera|seront|soit|soient|serait|seraient|être)$/u,
      afterBe: /^(?:allé|(?:r)?entré|(?:res)?sorti|(?:re|de|par)?venu|(?:re)?parti|arrivé|(?:re)?monté|(?:re)?descendu|(?:re)?tombé|né)e?s?$/u,
      participle: /(?:[éiu]e?s?|(?:[aiuo]i?|r|in)te?s?|[iuo]s(?:es?)?)$/u,
      nouns: new Set(['envie']),
    },
    grammarWords: wordSet(`
      à au aux de du des en dans par pour sur sous sans avec chez vers entre contre depuis pendant avant après
      le la les un une l d j m n s t c qu
      et ou mais donc or ni car que qui quoi dont où si comme quand lorsque puisque
      je tu il elle on nous vous ils elles me te se lui leur leurs eux moi toi soi y
      mon ma mes ton ta tes son sa ses notre nos votre vos
      ce cet cette ces ceci cela ça
      ne pas plus très aussi déjà encore bien
      ai as a avons avez ont avait avaient est suis es sommes êtes sont était étaient
    `),
    commonestWords: wordSet(`
      être avoir faire dire aller voir savoir pouvoir vouloir venir prendre donner
      chose fois temps jour an année homme femme vie monde bon grand petit nouveau premier autre même tout
    `),
    notThisPhrase: {
      exclamationNotBefore: new Set(['de', "d'", 'du', 'des']),
      verbAfterPreposition: { preposition: 'en', ending: /ant$/u },
    },
  },
  wordPage: {
    articles: { one: frenchArticle, several: byGender({ m: 'les', f: 'les' }) },
    // -ment is left out: it makes nouns (changement) as well as adverbs (rapidement).
    prefixesAndEndings: { 're-': 'again', 'dé-': 'reverse', 'mal-': 'badly', 'sous-': 'under', 'pré-': 'before', '-ette': 'small' },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
