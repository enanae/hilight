/**
 * The endings of a participle, a verb form that is declined as an adjective: Russian "построенные" (built, of several
 * things) is the participle построенный, of построить "to build", and "смотрящих" is смотрящий, of смотреть "to look".
 * The table of forms (from Wiktionary) lists a verb with the first form of each participle alone, so with any other
 * ending these were words of their own: "No definition was found", and a level apart from the verb's (24 Dec 2026:
 * about 1 word in 50 of Russian fiction and popular science). A spelling the table does not know is read as the
 * participle left once its ending is put back to the first form's, when the table has that as a verb's form.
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
}

interface ParticipleRules {
  readonly kinds: readonly ParticipleEndings[];
  /** How a verb's dictionary form ends. */
  readonly verb: RegExp;
}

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
  for (const { stem, endings, first, shortest = SHORTEST_STEM } of rules.kinds) {
    for (const ending of endings) {
      const start = spelling.slice(0, spelling.length - ending.length);
      if (!spelling.endsWith(ending) || start.length < shortest || !stem.test(start)) continue;
      const forms = candidatesOf(start + first);
      if (forms?.some((form) => rules.verb.test(form))) return forms;
    }
  }
  return null;
}
