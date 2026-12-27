/**
 * Ukrainian verbs written with -ся "oneself, be done", which most dictionaries leave out of a verb's own page: "планується"
 * (is planned) is планується of планувати "to plan". The table of forms has only the verbs whose -ся form has a page.
 */

/** The ending -ся, or -сь after a vowel. */
const REFLEXIVE = /с[яь]$/u;
/** "He, she, it" writes -ть before -ся after е and є (планується), and without -ся does not (планує). */
const SHORT_THIRD_PERSON = /([еє])ть$/u;
const DICTIONARY_VERB = /ти(?:ся|сь)?$/u;

/**
 * The verbs a spelling with -ся belongs to, or null when it is none. `candidatesOf` is the table's answer for a
 * spelling (null: not in it).
 */
export function verbWithoutReflexive(spelling: string, candidatesOf: (key: string) => string[] | null): string[] | null {
  if (!REFLEXIVE.test(spelling)) return null;
  const bare = spelling.replace(REFLEXIVE, '');
  for (const form of [bare, bare.replace(SHORT_THIRD_PERSON, '$1')]) {
    const found = candidatesOf(form);
    const verbs = found?.length === 0 && DICTIONARY_VERB.test(form) ? [form] : found?.filter((word) => DICTIONARY_VERB.test(word));
    if (verbs && verbs.length > 0) return verbs;
  }
  return null;
}
