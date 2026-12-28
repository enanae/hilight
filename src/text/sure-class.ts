/**
 * A word class that a rule is sure of: the sentence's translation then chooses among the word's senses of that class
 * alone (dictionary/sense-fit.ts). For rules that hold nearly always, such as Thai พอ at the start of a clause, "as soon
 * as"; where a rule only guesses, the translation is right more often (28 Dec 2026).
 *
 * Pure.
 */
const SURELY = 'surely ';

/** The class, marked as sure: 'noun' as 'surely noun'. */
export const surely = (wordClass: string): string => `${SURELY}${wordClass}`;

/** The class of a sure class; undefined for a class that is only likely. */
export const sureClass = (wordClass: string | null | undefined): string | undefined =>
  wordClass?.startsWith(SURELY) ? wordClass.slice(SURELY.length) : undefined;
