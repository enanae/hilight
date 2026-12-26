/**
 * What each language's verbs are like, from its description (src/languages/): how a verb's dictionary form ends, its
 * subject pronouns and helping verbs, how its reflexive pronouns work, and where the verb stands. Every part of the app
 * that reads verbs asks here: the phrase lookup (phrases/dictionary.ts), the expression matcher (phrases/expressions.ts),
 * the pronominal verb before a form (dictionary/pronominal.ts), verbs with pronouns joined to their end
 * (dictionary/joined-pronouns.ts) and the grammar lists' reflexive line (tools/build-grammar-words.ts).
 */
import { readingDescriptionOf } from '../languages/reading/all';
import { known, type ExpressionMatching, type VerbFacts } from '../languages/shape';

/** The verb facts of a language or null for one with none written. */
export function verbFacts(language: string): VerbFacts | null {
  return known(readingDescriptionOf(language)?.phrases?.verbs) ?? null;
}

/** How a language's expressions are matched. */
export function expressionMatching(language: string): ExpressionMatching {
  return known(readingDescriptionOf(language)?.phrases?.expressionMatching) ?? {};
}

/**
 * The reflexive pronouns as the grammar lists write them (src/text/grammar/<lang>.txt): the dictionary's first, then
 * each other with its subject, "meg=jeg". Null for a language without reflexive facts.
 */
export function reflexiveListLine(language: string): string[] | null {
  const reflexive = verbFacts(language)?.reflexive;
  if (!reflexive) return null;
  const entries = Object.entries(reflexive.pronouns).filter(([, pronoun]) => !pronoun.pairedOnly);
  const sorted = [...entries.filter(([word]) => word === reflexive.dictionary), ...entries.filter(([word]) => word !== reflexive.dictionary)];
  return sorted.map(([word, pronoun]) => (pronoun.subject ? `${word}=${pronoun.subject}` : word));
}
