/**
 * The endings of a participle, a verb form that is declined as an adjective: Russian "построенные" (built, of several
 * things) is the participle построенный, of построить "to build", and "смотрящих" is смотрящий, of смотреть "to look".
 * The table of forms (from Wiktionary) lists a verb with the first form of each participle alone, so with any other
 * ending these were words of their own: "No definition was found", and a level apart from the verb's (24 Dec 2026:
 * about 1 word in 50 of Russian fiction and popular science). A spelling the table does not know is read as the
 * participle left once its ending is put back to the first form's, when the table has that as a verb's form. Finnish
 * declines its participles too, and its "more" and "most".
 */
import { primaryLanguage } from '../text/word-key';

/** The endings of one kind of participle, and the ending of its first form, which the table lists. */
interface ParticipleEndings {
  /** What stands before the ending ("нн" of построенные). */
  readonly stem: RegExp;
  readonly endings: readonly string[];
  readonly first: string;
  /** The fewest letters before the ending, where short words of other kinds end alike (the name "Пита" is no form of пить "to drink"). */
  readonly shortest?: number;
  /** For an adjective's "more" and "most": the first form is a word of its own, or a form of the adjective. */
  readonly ofAdjective?: true;
}

interface ParticipleRules {
  readonly kinds: readonly ParticipleEndings[];
  /** How a verb's dictionary form ends. */
  readonly verb: RegExp;
}

/** Finnish case endings after the vowel of a participle, where it is one thing and where it is several (olevasta, olevista). */
const FINNISH_CASES = ['ssa', 'sta', 'lla', 'lta', 'lle', 'ksi'];
/** The same ending after front vowels: -ssä for -ssa. */
const front = (ending: string) => ending.replace(/a/gu, 'ä').replace(/u/gu, 'y');
const bothVowels = (kind: ParticipleEndings): ParticipleEndings[] => [kind, { ...kind, endings: kind.endings.map(front), first: front(kind.first) }];

/**
 * Finnish participles, whose stem changes before some endings (25 Dec 2026: olevien, koskevasta, annetun, tapahtuneen
 * and tarkoitettujen were among the commonest words with no definition).
 */
const FINNISH: readonly ParticipleEndings[] = [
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
];

const RULES: Readonly<Record<string, ParticipleRules>> = {
  ru: {
    kinds: [
      // смотрящих, вошедшего; with -ся: отличающимся.
      { stem: /[щш]$/u, endings: ['ая', 'ее', 'ие', 'его', 'ему', 'им', 'ем', 'ей', 'ую', 'ею', 'их', 'ими'], first: 'ий' },
      { stem: /[щш]$/u, endings: ['аяся', 'ееся', 'иеся', 'егося', 'емуся', 'имся', 'емся', 'ейся', 'уюся', 'еюся', 'ихся', 'имися'], first: 'ийся' },
      // построенные, открытых, любимыми.
      { stem: /(?:нн|т|[еио]м)$/u, endings: ['ая', 'ое', 'ые', 'ого', 'ому', 'ым', 'ом', 'ой', 'ую', 'ою', 'ых', 'ыми'], first: 'ый' },
      // The short forms: построен, построена, открыто.
      { stem: /[аеёия]н$/u, endings: ['', 'а', 'о', 'ы'], first: 'ный' },
      { stem: /(?:т|[еио]м)$/u, endings: ['', 'а', 'о', 'ы'], first: 'ый', shortest: 4 },
    ],
    verb: /(?:ть|ти|чь)(?:ся|сь)?$/u,
  },
  uk: {
    kinds: [
      // створеної, відкритих, зроблені, пов'язаного.
      { stem: /(?:[еая]н|т)$/u, endings: ['а', 'е', 'і', 'ого', 'ому', 'им', 'ім', 'ої', 'ій', 'у', 'ою', 'их', 'ими'], first: 'ий' },
    ],
    verb: /ти(?:ся|сь)?$/u,
  },
  pl: {
    kinds: [
      // siedzącego, zbudowanych, otwartymi.
      { stem: /(?:ąc|[aeoiy]n|t)$/u, endings: ['a', 'e', 'ego', 'emu', 'ym', 'ej', 'ą', 'ych', 'ymi'], first: 'y' },
    ],
    verb: /[ćc]$/u,
  },
  fi: { kinds: FINNISH, verb: /[aä]$/u },
};

/** The fewest letters before the ending ("данные" is дан + ные). */
const SHORTEST_STEM = 3;

/**
 * The dictionary forms the table gives the participle a spelling is a form of, or null when it is no participle: the
 * verb, and the participle itself where the dictionary has it as a word of its own (открытый "open"), in its order.
 * `candidatesOf` is the table's answer for a spelling (null: not in it).
 */
export function verbOfParticiple(language: string, spelling: string, candidatesOf: (key: string) => string[] | null): string[] | null {
  const rules = RULES[primaryLanguage(language)];
  if (!rules) return null;
  for (const { stem, endings, first, shortest = SHORTEST_STEM, ofAdjective } of rules.kinds) {
    for (const ending of endings) {
      const start = spelling.slice(0, spelling.length - ending.length);
      if (!spelling.endsWith(ending) || start.length < shortest || !stem.test(start)) continue;
      const forms = candidatesOf(start + first);
      if (ofAdjective && forms) return forms.length > 0 ? forms : [start + first];
      if (forms?.some((form) => rules.verb.test(form))) return forms;
    }
  }
  return null;
}
