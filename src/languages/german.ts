import { byGender } from './by-gender';
import { describe } from './describe';
import { person, third } from './reflexive-pronouns';
import { wordSet } from './word-set';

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
    definitionScore: { fit: 92, misleading: 3, measured: '2026-12-24' },
    phraseScore: { right: 93, misleading: 8, missed: 4, grammar: true, measured: '2026-12-16' },
    formExample: ['ging', 'gehen'],
  },
  writing: {
    nounsHaveCapitals: 'yes',
    commonWords: 'der die das und ist nicht ein eine zu den dem mit sich auf des von er sie es ich war auch aber',
    headingWords: { chapter: ['kapitel'], part: ['teil', 'buch'] },
  },
  words: {
    titlesWithFullStop: ['Hr', 'Hrn', 'Fr', 'Frl', 'Dr', 'Prof'],
  },
  dictionaryForm: {
    joinedWords: {
      dividedAt: 'letters',
      linkers: ['es', 's', 'en', 'n', 'e'],
      // Haupt alone is an old word for "head": Haupteingang is the "main entrance" (24 Dec 2026).
      prefixes: new Set(['un', 'miss', 'be', 'ver', 'zer', 'ent', 'er', 'ur', 'ge', 'haupt']),
      suffixes: new Set(['heit', 'keit', 'los', 'schaft']),
      endingsAfterDouble: ['e', 'en', 'em', 'er', 'es', 'n', 's', 'ern', 'ens'],
      secondPartAsPrinted: true,
      nameGenitives: ['es', 's'],
    },
    separateParticles: {
      stand: 'at the end of the clause',
      particles: wordSet('ab an auf aus bei dar davon durch ein empor entgegen fest fort heim her herab heran herauf heraus herbei herein herum herunter hervor hin hinab hinauf hinaus hinein hinterher hinüber hinunter los mit nach nieder statt teil um vor voran voraus vorbei vorüber weg weiter wieder zu zurecht zurück zusammen hinzu zustande zugrunde dran drauf drin rein raus rüber runter rum auseinander aufeinander beisammen entlang gegenüber abhanden übrig dazwischen'),
      // "Die Tür ist zu" is sein, not "zusein".
      neverJoined: new Set(['sein']),
      // "Nehmen wir mal an" is annehmen, not anmalen.
      adverbsLikeVerbs: new Set(['mal']),
    },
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
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'zu',
      infinitive: /(?:en|ern|eln)$|^(?:sein|tun)$/u,
      subjects: ['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr'],
      auxiliaries: ['haben', 'sein', 'werden'],
      reflexive: {
        // The dative ones too ("ich habe mir das gedacht"): the phrase copy had only the accusative.
        pronouns: { sich: third(), mich: person('1s', 'ich'), mir: person('1s', 'ich'), dich: person('2s', 'du'), dir: person('2s', 'du'), uns: person('1p', 'wir'), euch: person('2p', 'ihr') },
        dictionary: 'sich',
        name: (verb) => `sich ${verb}`,
        verbOf: () => null,
        apart: true,
        helping: ['haben'],
        between: [],
      },
      not: ['nicht'],
      verbLast: true,
    },
    expressionMatching: { anyFormOfFirstWord: true, onlyVerbsInAnyForm: true, reflexiveInAnyPerson: true },
    grammarWords: wordSet(`
      der die das den dem des ein eine einen einem einer eines
      und oder aber denn sondern dass ob wenn als wie weil da damit
      an auf aus bei bis durch für gegen hinter in im ins mit nach ohne seit über um unter von vom vor zu zum zur zwischen
      ich du er sie es wir ihr mich dich sich uns euch mir dir ihm ihn ihnen
      mein meine dein deine sein seine ihre unser unsere euer eure
      nicht auch noch schon sehr nur so dann hier dort
      ist bin bist sind seid war waren hat habe hast haben hatte hatten wird werden wurde wurden kann können muss müssen soll will
    `),
    commonestWords: wordSet(`
      sein haben werden sagen gehen kommen sehen machen geben wissen können
      Ding Mal Zeit Tag Jahr Mann Frau Leben Welt gut groß klein neu erst ander viel
    `),
    notThisPhrase: {
      passive: {
        by: 'von',
        helpers: wordSet('ist sind bin bist seid war waren wird werden wurde wurden worden sein gewesen'),
        participle: /^(ge|be|er|ver|zer|ent|emp|miss).*(t|en)$/u,
      },
      notWithCapital: { 'ein paar': 'Paar' },
      politeYou: 'sie',
      particleEndsClause: true,
    },
  },
  wordPage: {
    articles: { one: byGender({ m: 'der', f: 'die', n: 'das' }), several: byGender({ m: 'die', f: 'die', n: 'die' }) },
    prefixesAndEndings: { 'un-': 'not', 'zurück-': 'back', 'wieder-': 'again', 'vor-': 'before', 'nach-': 'after', 'aus-': 'out', 'mit-': 'with', 'über-': 'over', 'unter-': 'under', '-los': 'without', '-bar': '-able', '-heit': '-ness', '-keit': '-ness', '-chen': 'small', '-lein': 'small', '-in': 'woman', '-schaft': '-ship' },
    besideTheWord: 'plural',
  },
});
