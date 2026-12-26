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
import { descriptionOf } from '../languages/all';
import type { AgreeingParticiples } from '../languages/shape';
import type { FormTable } from './table';

/** How the language's participles agree with a noun, where they are filed apart from their verb. */
const agreeingParticiplesOf = (language: string): AgreeingParticiples | undefined => {
  const rule = descriptionOf(language)?.dictionaryForm?.agreeingParticiples;
  return typeof rule === 'object' ? rule : undefined;
};

/** The verb a participle's agreeing form belongs to, or null. `firstOf` is the dictionary form a spelling follows. */
export function verbOfAgreeingParticiple(language: string, spelling: string, firstOf: (key: string) => string | undefined): string | null {
  const rule = agreeingParticiplesOf(language);
  const participle = rule && firstOf(spelling);
  if (!rule || participle === undefined || participle === spelling || !participle.endsWith(rule.first)) return null;
  const stem = participle.slice(0, participle.length - rule.first.length);
  if (!rule.endings.some((ending) => spelling === stem + ending)) return null;
  const verb = firstOf(participle);
  return verb !== undefined && verb !== participle && rule.isParticipleOf(participle, verb) ? verb : null;
}

/** The table with the verb first among the dictionary forms of its participles' agreeing forms, except those the list of usual words names a word for. */
export function withParticiplesUnderVerbs(table: FormTable, language: string, usual: ReadonlyMap<string, string>): FormTable {
  if (!agreeingParticiplesOf(language)) return table;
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
