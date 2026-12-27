/**
 * The forms of a participle that agree with a noun follow the participle's verb. Wiktionary has a page for the
 * participle, and lists Italian "considerata" and "considerate" there, as forms of considerato, and only considerato
 * itself as a form of considerare "to consider". So the table filed them under the participle, a row apart from the
 * verb: "ho considerato" showed the level of considerare, "è considerata" one of its own (24 Dec 2026: 35 in 100
 * participles of Italian text). Now they follow the word that the participle itself follows.
 *
 * A participle that is a word of its own (Italian prodotto "product", French réfugié "refugee") is named in the
 * language's list of usual words (src/forms/usual/), and its other forms stay with it.
 */
import { primaryLanguage } from '../text/word-key';
import type { FormTable } from './table';

interface AgreeingParticiple {
  /** The endings that agree with a noun, and what the participle's first form has in their place. */
  readonly endings: readonly string[];
  readonly first: string;
  /** Whether a word in its first form is this verb's participle: a noun made from a verb ends alike (Italian canto "song", cantare). */
  readonly isParticipleOf: (word: string, verb: string) => boolean;
}

const RULES: Readonly<Record<string, AgreeingParticiple>> = {
  nl: {
    endings: ['e'],
    first: '',
    // erkennen, erkend, erkende; but volgend is "following", from volgen.
    isParticipleOf: (word, verb) => /n$/u.test(verb) && /(?:[td]|en)$/u.test(word) && word !== `${verb}d`,
  },
  it: {
    endings: ['a', 'i', 'e'],
    first: 'o',
    isParticipleOf(word, reflexiveOrNot) {
      const verb = reflexiveOrNot.replace(/rsi$/u, 're');
      // amare, amato; but fare, fatto.
      if (/are$/u.test(verb) && !/fare$/u.test(verb)) return word === verb.replace(/are$/u, 'ato');
      // Not "I ...": permetto, permettere.
      return /(?:fare|[ei]re|rre)$/u.test(verb) && /[ts]o$/u.test(word) && word !== verb.replace(/re$/u, '').slice(0, -1) + 'o';
    },
  },
  fr: {
    endings: ['es', 'e', 's'],
    first: '',
    isParticipleOf: (word, verb) => (/er$/u.test(verb) ? word === verb.replace(/er$/u, 'é') : /(?:ir|re)$/u.test(verb) && /[iust]$/u.test(word) && !/ant$/u.test(word)),
  },
  pt: {
    endings: ['a', 'os', 'as'],
    first: 'o',
    isParticipleOf(word, reflexiveOrNot) {
      const verb = reflexiveOrNot.replace(/-se$/u, '');
      if (/ar$/u.test(verb)) return word === verb.replace(/ar$/u, 'ado');
      return /(?:[ei]r|[oô]r)$/u.test(verb) && /[dts]o$/u.test(word) && word !== verb.slice(0, -2) + 'o';
    },
  },
};

/** Whether the language has participles that agree with a noun and are filed apart from their verb. */
export const hasAgreeingParticiples = (language: string): boolean => primaryLanguage(language) in RULES;

/** The verb a participle's agreeing form belongs to, or null. `firstOf` is the dictionary form a spelling follows. */
export function verbOfAgreeingParticiple(language: string, spelling: string, firstOf: (key: string) => string | undefined): string | null {
  const rule = RULES[primaryLanguage(language)];
  const participle = rule && firstOf(spelling);
  if (!rule || participle === undefined || participle === spelling || !participle.endsWith(rule.first)) return null;
  const stem = participle.slice(0, participle.length - rule.first.length);
  if (!rule.endings.some((ending) => spelling === stem + ending)) return null;
  const verb = firstOf(participle);
  return verb !== undefined && verb !== participle && rule.isParticipleOf(participle, verb) ? verb : null;
}

/** The table with the verb first among the dictionary forms of its participles' agreeing forms, except those the list of usual words names a word for. */
export function withParticiplesUnderVerbs(table: FormTable, language: string, usual: ReadonlyMap<string, string>): FormTable {
  if (!hasAgreeingParticiples(language)) return table;
  return {
    ...table,
    candidates(key) {
      const found = table.candidates(key);
      if (!found?.length || found[0] === usual.get(key)) return found;
      const verb = verbOfAgreeingParticiple(language, key, (spelling) => (spelling === key ? found[0] : table.candidates(spelling)?.[0]));
      return verb === null ? found : [verb, ...found.filter((form) => form !== verb)];
    },
  };
}
