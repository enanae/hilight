/**
 * A pronoun before a verb that makes the verb pronominal: "me acuerdo" is acordarse, "to remember", not acordar, "to
 * agree"; "se puso rojo" is ponerse, "to become" (Ane, 10 Dec 2026). The pronoun stays a word of its own and the level
 * stays on the verb: only the senses the panel offers first change. Pure.
 *
 * The pronoun counts only when it is the verb's own person: me with a first-person singular verb ("me acuerdo"), te
 * with a second-person one ("te vas"), and so on. "Que él te estropee" has te "you" before a third-person verb: te is
 * whom it is done to, and estropear keeps its senses. Se goes with any third-person verb, where it may also be passive
 * or impersonal ("se vende"), and a form of two persons may take it as an object: see needsTranslation.
 */
import type { Definition, DictionaryEntry } from '../types';
import type { Person, ReflexiveFacts } from '../languages/shape';
import { expressionMatching, verbFacts } from '../text/verbs';

/** The language's reflexive verbs (text/verbs.ts), for a language whose dictionary names them with their pronoun. */
function rulesOf(language: string): ReflexiveFacts | null {
  return expressionMatching(language).reflexiveVerbs ? (verbFacts(language)?.reflexive ?? null) : null;
}

/** The dictionary's name for the verb used with the pronoun (acordar → acordarse), for a verb's dictionary form only. */
function formOf(language: string, rules: ReflexiveFacts, lemma: string): string | null {
  return verbFacts(language)?.infinitive.test(lemma) ? rules.name(lemma) : null;
}

const isThird = (persons: readonly Person[]) => persons.every((person) => person.startsWith('3'));

/** Persons a form line names: "first-person singular present indicative of acordar", "first/third-person singular…". */
function personsOf(text: string): Person[] {
  const persons: Person[] = [];
  for (const match of text.matchAll(/\b((?:first|second|third)(?:\/(?:first|second|third))*)-person (singular|plural)\b/giu)) {
    const number = match[2]!.toLowerCase() === 'singular' ? 's' : 'p';
    for (const person of match[1]!.toLowerCase().split('/')) persons.push(`${person === 'first' ? 1 : person === 'second' ? 2 : 3}${number}` as Person);
  }
  // The formal you is a third-person verb: "se va usted", Spanish "(usted)", "(ustedes)".
  if (/\(ustedes?\)|\bformal second-person\b/iu.test(text)) persons.push('3s', '3p');
  return persons;
}

/** Words of the text before the verb, last first, as the reader sees them apart: "m'" and "s'" stay on their own. */
function wordsBackwards(before: string): string[] {
  return (before.toLowerCase().replace(/[’]/gu, "'").match(/\p{L}+'|\p{L}+/gu) ?? []).reverse();
}

export interface PronounBefore {
  /** The verb used with the pronoun, as the dictionary names it: acordarse, ricordarsi, se souvenir. */
  form: string;
  /**
   * Whether only the sentence's translation can tell: se and si may also be passive or impersonal ("se vende"), and a
   * form of two persons ("contaba") may have the pronoun as its object ("me contaba", he told me).
   */
  needsTranslation: boolean;
}

/**
 * The pronominal verb that the pronoun before this form of a verb makes it, when it is the verb's own person (see the
 * file's note); null otherwise, and for a language without such pronouns.
 */
export function pronounBefore(language: string, before: string, entry: DictionaryEntry): PronounBefore | null {
  const rules = rulesOf(language);
  if (!rules) return null;
  const words = wordsBackwards(before);
  let at = 0;
  while (at < words.length && rules.between.includes(words[at]!)) at++;
  const pronoun = words[at];
  const found = pronoun === undefined || !Object.hasOwn(rules.pronouns, pronoun) ? undefined : rules.pronouns[pronoun];
  if (!pronoun || !found) return null;
  // Italian "se", "me" before lo, la, ne only ("se ne andò"): alone, "se" is "if" ("se viene").
  if (found.pairedOnly && at === 0) return null;
  if (found.doubled && words[at + 1] !== pronoun) return null;
  const persons = found.persons;
  for (const line of entry.definitions) {
    if (!line.formOf || !line.lemma) continue;
    const named = personsOf(line.text);
    if (!named.some((person) => persons.includes(person))) continue;
    const form = formOf(language, rules, line.lemma);
    // A form of another person too ("contaba": I or he told) may have the pronoun as its object: "me contaba", he told me.
    const unsure = isThird(persons) || named.some((person) => !persons.includes(person));
    if (form && form !== entry.word) return { form, needsTranslation: unsure };
  }
  return null;
}

/** A sense the dictionary labels as the verb's reflexive or pronominal use ("(reflexive) to become, to get"). */
export const isReflexiveSense = (d: Definition): boolean => d.labels?.some((label) => /\b(?:reflexive|pronominal)\b/u.test(label)) === true;

/**
 * How much a sense belongs to the pronominal verb: 0 when it is labelled only so ("(reflexive) to leave, to go away"),
 * 1 when the verb is "also reflexive" in it (ir: "(intransitive, also reflexive) to go"), 2 when not at all.
 */
function reflexiveRank(d: Definition): number {
  if (!isReflexiveSense(d)) return 2;
  return d.labels?.some((label) => /\balso (?:reflexive|pronominal)\b/u.test(label)) ? 1 : 0;
}

/** The senses with the pronominal verb's first, those labelled only reflexive before those "also reflexive". */
export function byReflexiveRank(senses: readonly Definition[]): Definition[] {
  return [0, 1, 2].flatMap((rank) => senses.filter((d) => reflexiveRank(d) === rank));
}

/**
 * The senses of the pronominal verb's entry that are its own: lines of its own page (Italian ricordarsi "to
 * remember", French se souvenir), and those of its dictionary form labelled reflexive or pronominal (Spanish
 * acordarse is only "a form of acordar": acordar's "(reflexive) to remember"), the senses only reflexive first.
 */
export function pronominalSenses(entry: DictionaryEntry): Definition[] {
  const own = entry.definitions.filter((d) => !d.formOf);
  const labelled = byReflexiveRank((entry.lemmaDefinitions ?? []).filter((d) => !d.formOf && isReflexiveSense(d)));
  return [...own, ...labelled.filter((d) => !own.some((o) => o.text === d.text))];
}
