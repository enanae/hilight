import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import type { ArticleFor } from '../shape';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

/** A vowel, or an h: the article is then written l’ (l’eau, l’homme). */
const VOWEL_START = /^[aeiouàâäéèêëîïôöùûüœæhAEIOUÀÂÄÉÈÊËÎÏÔÖÙÛÜŒÆH]/;

const frenchArticle: ArticleFor = (gender, word) => byGender(VOWEL_START.test(word) ? { m: 'l’', f: 'l’' } : { m: 'le', f: 'la' })(gender, word);

export const FRENCH = describeReading({
  code: 'fr',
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
      adverbsBetween: new Set('déjà vite bien souvent enfin jamais toujours encore presque pas plus aussi'.split(' ')),
      afterBe: /^(?:allé|(?:r)?entré|(?:res)?sorti|(?:re|de|par)?venu|(?:re)?parti|arrivé|(?:re)?monté|(?:re)?descendu|(?:re)?tombé|né)e?s?$/u,
      participle: /(?:[éiu]e?s?|(?:[aiuo]i?|r|in)te?s?|[iuo]s(?:es?)?)$/u,
      nouns: new Set(['envie']),
      state: { be: /^(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient)$/u, followedBy: new Set(['et', 'mais', 'ou', 'aujourd', 'maintenant', 'parce']) },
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
      // "Elle va dans un sens": goes one way, not "in a way".
      onlyAtStart: new Set(['dans un sens']),
      notAfter: {
        // "un certain nombre de" is a number of, "le nombre de" the number of; "nombre de" alone is quite a few.
        'nombre de': wordSet('grand certain petit le bon faible même ce'),
        // "sans pour autant dire": without saying.
        'autant dire': wordSet('pour'),
        // "très en vue": prominent.
        'en vue': wordSet('très plus'),
      },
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
    startsThatChangeWordBefore: [/^[aàâæeéèêëiîïoôœuùûü]/iu, /^[hy]/iu],
  },
});
