/**
 * The endings of a participle, a verb form that is declined as an adjective: Russian "построенные" (built, of several
 * things) is the participle построенный, of построить "to build", and "смотрящих" is смотрящий, of смотреть "to look".
 * The table of forms (from Wiktionary) lists a verb with the first form of each participle alone, so with any other
 * ending these were words of their own: "No definition was found", and a level apart from the verb's (24 Dec 2026:
 * about 1 word in 50 of Russian fiction and popular science). A spelling the table does not know is read as the
 * participle left once its ending is put back to the first form's, when the table has that as a verb's form. Finnish
 * declines its participles too, and its "more" and "most".
 */
import { descriptionOf } from '../languages/all';

/** The fewest letters before the ending ("данные" is дан + ные). */
const SHORTEST_STEM = 3;

/**
 * The dictionary forms the table gives the participle a spelling is a form of, or null when it is no participle: the
 * verb, and the participle itself where the dictionary has it as a word of its own (открытый "open"), in its order.
 * `candidatesOf` is the table's answer for a spelling (null: not in it).
 */
export function verbOfParticiple(language: string, spelling: string, candidatesOf: (key: string) => string[] | null): string[] | null {
  const rules = descriptionOf(language)?.dictionaryForm?.declinedParticiples;
  if (typeof rules !== 'object') return null;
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
