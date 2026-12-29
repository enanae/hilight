/**
 * The form tables in use, per language (primary subtag). How a table is asked about a word, with each language's rules
 * for the words it lacks, is in registry.ts, which comes with the reading screen: the saved words ask here, and are read
 * at the start, before any table is there to ask (tests/start-page-imports.test.ts).
 */
import type { KeptAnswers } from './kept-answers';
import { followedByLevels, type FormTable } from './table';
import { primaryLanguage } from '../text/word-key';

export interface TableAnswer {
  /** The word the answer is about: the word, or for a genitive its stem ("verden" for "verdens"). */
  self: string;
  /** The dictionary forms the table gives for it, in the table's order (may include `self`). */
  candidates: string[];
  /**
   * Found as a genitive (`self` is the stem), or as an older spelling (`self` is the modern spelling: "gaa" is "gå"), or
   * as Arabic written without its hamza (`self` is the spelling with it: "الى" is "إلى").
   * Either way `self` is the word the answer is about, not the printed spelling.
   */
  genitive?: true;
  /** Found as a verb with pronouns joined to it ("devolviéndosela"): the candidates are the verb's. */
  pronouns?: true;
  /** The first candidate is the word the spelling usually is, counted in real text (usual.ts), not only the table's order. */
  counted?: true;
  /** The first candidate is the word whose level this one has by the list of words that share a level (word-pairs.ts): looking the word up changes nothing. */
  paired?: true;
}

/** What a table says about a word: lookUpForms in registry.ts. */
type LookUp = (table: FormTable, language: string, word: string) => TableAnswer | null;

/** Each language's table in use, and how it is asked. */
const tables = new Map<string, { table: FormTable; lookUp: LookUp }>();
/** Languages whose table is in use, or will not come in this session (none, turned off, or its load ended without one). */
const settled = new Set<string>();
/** What a language's table said the last time it was in use (kept-answers.ts), until it is settled again. */
const kept = new Map<string, KeptAnswers>();
const listeners = new Set<(language: string) => void>();

/** Tell the listeners that the language's answers may have changed. */
export function tellFormTable(language: string): void {
  for (const listener of [...listeners]) listener(language);
}

/** The table in use for a language, or null. */
export function formTable(language: string): FormTable | null {
  return tables.get(primaryLanguage(language))?.table ?? null;
}

/** Which of the language's tables is in use (for text/splitting-key.ts), by its size: a rebuilt table comes without a new version of the app. */
export function formTableKey(language: string): string {
  const table = formTable(language);
  return table ? JSON.stringify(table.size) : '';
}

/** The table's own answers, or none, take the place of those kept. */
function settle(key: string): void {
  settled.add(key);
  kept.delete(key);
  tellFormTable(key);
}

/** Use this table for a language from now on (null: none), asked with `lookUp`; listeners hear of it. The app calls setFormTable (registry.ts). */
export function putTableInUse(language: string, table: FormTable | null, lookUp: LookUp): void {
  const key = primaryLanguage(language);
  if (formTable(key) === table) return;
  if (table) tables.set(key, { table, lookUp });
  else tables.delete(key);
  settle(key);
}

/**
 * Whether the language's table is settled for this session: in use, or known not to come. Until then a word's
 * dictionary form is a guess from lookups alone, which the table may overrule ("los" is a dictionary form of its
 * own in the Spanish table, though a lookup gave "el"), so levels are not moved on it (see vocabulary.ts).
 */
export function formTableSettled(language: string): boolean {
  return settled.has(primaryLanguage(language));
}

/** The language's table will not come in this session (there is none, it is off, or it could not be loaded); listeners hear of it. */
export function settleFormTable(language: string): void {
  const key = primaryLanguage(language);
  if (!settled.has(key)) settle(key);
}

/**
 * Answer from these for the language until its table is settled. They are the table's own answers, but for a few words:
 * the language's dictionary forms stay unsettled, so that no level is moved on them.
 */
export function useKeptAnswers(language: string, answers: KeptAnswers): void {
  if (!formTableSettled(language)) kept.set(primaryLanguage(language), answers);
}

/** The words whose level follows this dictionary form, by the language's table. */
export function formsWithLevelOf(language: string, lemma: string): string[] {
  const table = formTable(language);
  return table ? followedByLevels(table).formsOf(lemma) : [];
}

/** What the language's table says about the word whose level a word shows (lookUpForms), or said the last time, while it is on its way; null when neither knows the word. */
export function tableAnswer(language: string, word: string): TableAnswer | null {
  const key = primaryLanguage(language);
  const inUse = tables.get(key);
  return inUse ? inUse.lookUp(followedByLevels(inUse.table), language, word) : (kept.get(key)?.get(word) ?? null);
}

/** Hear when a language's table is added or removed. */
export function onFormTable(listener: (language: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
