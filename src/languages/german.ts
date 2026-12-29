import { describe } from './describe';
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
    definitionScore: { fit: 92, misleading: 4, measured: '2026-12-29' },
    phraseScore: { right: 97.5, misleading: 2.5, missed: 3.3, grammar: true, measured: '2026-12-29' },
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
    // The table took Zulieferern "suppliers" for the female ones (27 Dec 2026).
    askedForAForm: 'endings first',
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
      adverbsLikeVerbs: new Set(['mal', 'besser']),
    },
  },
  definitions: {
    nameOnWiktionary: 'German',
    askForPageAtOnce: { value: 'no', measured: '2026-11' },
    searchFindsForm: { value: 'no', measured: '2026-11' },
  },
});
