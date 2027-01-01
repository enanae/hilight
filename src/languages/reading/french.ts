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
          "s'": { ...third(), notBefore: new Set(['il', 'ils']) },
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
      // "On sort, histoire de prendre l'air" is just to; "la deuxième histoire de la série" the second story.
      onlyAtStart: new Set(['dans un sens', 'histoire de']),
      notBefore: {
        // "au lieu dit Le Temple" is at the place called so, "malgré le long travail" despite the long work, "en matière
        // plastique" of plastic, "sur le plan d'eau" on the lake, "de la part la plus animée" of the liveliest part.
        'au lieu': wordSet('dit dénommé'),
        'le long': wordSet('travail voyage chemin terme processus combat silence couloir'),
        'en matière': wordSet('plastique grasse première'),
        'sur le plan': new Set(["d'eau"]),
        'de la part': wordSet('la'),
        // "au passage de la frontière", "à la limite du village", "en prise de vue réelle", "sur le fil du rasoir".
        'au passage': wordSet('de du des'),
        'à la limite': wordSet('de du des entre'),
        'en prise': wordSet('de'),
        'sur le fil': wordSet('de du des'),
        'en puissance': wordSet('de'),
        // "au plus haut niveau": at the highest level.
        'au plus': wordSet('haut bas fort profond près loin grand petit'),
        // "j'ai mal compris": I misunderstood.
        'avoir mal': wordSet('compris entendu fait dormi pris vécu agi commencé tourné'),
        // "un chat à poil long": a long-haired cat.
        'à poil': wordSet('long longs court courts ras dur durs'),
      },
      notAfter: {
        // "la ligne de front", "une boîte de conserve", "un arbre à cames en tête".
        'de front': wordSet('ligne lignes'),
        'de conserve': wordSet('boîte boîtes boite boites'),
        'en tête': wordSet('cames'),
        'en nature': wordSet('riche riches'),
        // "très nombreux à venir": many came.
        'à venir': wordSet('nombreux nombreuses prêt prête prêts prêtes invité invitée invités invitées premier première premiers'),
        // "un certain nombre de" is a number of, "le nombre de" the number of; "nombre de" alone is quite a few.
        'nombre de': wordSet('grand certain petit le bon faible même ce'),
        // "sans pour autant dire": without saying.
        'autant dire': wordSet('pour'),
        // "aussi bien que lui": as well as him.
        'bien que': wordSet('aussi si'),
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
