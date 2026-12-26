/** The participles of Finnish, and its "more" and "most"; how they are used is in forms/participles.ts. */
import type { DeclinedParticiples, ParticipleKind } from './shape';

/** Finnish case endings after the vowel of a participle, where it is one thing and where it is several (olevasta, olevista). */
const FINNISH_CASES = ['ssa', 'sta', 'lla', 'lta', 'lle', 'ksi'];
/** The same ending after front vowels: -ssä for -ssa. */
const front = (ending: string) => ending.replace(/a/gu, 'ä').replace(/u/gu, 'y');
const bothVowels = (kind: ParticipleKind): ParticipleKind[] => [kind, { ...kind, endings: kind.endings.map(front), first: front(kind.first) }];

/**
 * Finnish participles, whose stem changes before some endings (25 Dec 2026: olevien, koskevasta, annetun, tapahtuneen
 * and tarkoitettujen were among the commonest words with no definition).
 */
export const FINNISH_PARTICIPLES: DeclinedParticiples = {
  verb: /[aä]$/u,
  kinds: [
    // olevan, koskevia, sisältävien: of oleva, "who is"; esittämät: of esittämä, "that somebody presented".
    ...bothVowels({
      stem: /[aeiouyäö][mv]$/u,
      endings: ['an', 'aa', 'at', 'aan', 'ana', ...FINNISH_CASES.map((c) => `a${c}`), 'ia', 'ien', 'iin', 'ina', ...FINNISH_CASES.map((c) => `i${c}`)],
      first: 'a',
    }),
    // annettua, tehtyjen: of annettu, "given".
    ...bothVowels({ stem: /t$/u, endings: ['ua', 'una', 'uun', 'uja', 'ujen', 'uina', 'uihin'], first: 'u' }),
    // annetun, tehdyissä, ajatellut: the same with the short stem.
    ...[
      { stem: /[aeiouyäö]t$/u, short: '' },
      { stem: /h$/u, short: 'd' },
      { stem: /l$/u, short: 'l' },
      { stem: /r$/u, short: 'r' },
      { stem: /n$/u, short: 'n' },
      { stem: /s$/u, short: 't' },
    ].flatMap(({ stem, short }) =>
      bothVowels({ stem, endings: ['un', 'ut', ...FINNISH_CASES.flatMap((c) => [`u${c}`, `ui${c}`])].map((ending) => short + ending), first: 'tu' }),
    ),
    // tapahtuneen, kuolleita: of tapahtunut, "that has happened".
    ...['ut', 'yt'].map((first) => ({
      stem: /[nlrs]$/u,
      endings: ['een', 'eet', 'eena', 'eeseen', 'eiden', 'eita', 'eina', 'eisiin', ...FINNISH_CASES.flatMap((c) => [`ee${c}`, `ei${c}`])].flatMap((e) => [e, front(e)]),
      first,
    })),
    // suurempaa, vaikeammille: of suurempi, "larger"; and suurimpia, uusimman: of suurin, "largest".
    ...bothVowels({
      stem: /[eaiouyäö]$/u,
      endings: ['mman', 'mmat', 'mpaa', 'mpaan', 'mpana', 'mpia', 'mpien', 'mpiin', 'mpina', ...FINNISH_CASES.flatMap((c) => [`mma${c}`, `mmi${c}`])],
      first: 'mpi',
      ofAdjective: true,
    }),
    ...bothVowels({
      stem: /i$/u,
      endings: ['nta', 'mman', 'mmat', 'mpaan', 'mpana', 'mpia', 'mpien', 'mpiin', 'mpina', ...FINNISH_CASES.flatMap((c) => [`mma${c}`, `mmi${c}`])],
      first: 'n',
      ofAdjective: true,
    }),
    // sovelleta after "ei" (is not applied): the table has sovelletaan.
    ...bothVowels({ stem: /[aeiouyäö]t$/u, endings: ['a'], first: 'aan' }),
  ],
};
