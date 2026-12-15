/**
 * Which form of a word a Produce card asks for (Ane, 10 Dec: "for words where i have seen more tenses and forms i
 * should be tested on multiple and not just one form of it all the time"; tense-hint round, picked 10 Dec).
 *
 * The forms to choose from are the ones the reader met in the chapters read. A word starts moving between them only
 * once one of its forms has been answered right, so that a beginner settles one form before meeting more. Then the
 * next card asks for:
 * 1. a form missed the last time it was asked;
 * 2. otherwise the form asked least;
 * 3. if two are equal, the one met most recently;
 * and never the form asked last time while there is another.
 *
 * Pure: the forms met and the word's record are passed in.
 */
import type { PracticeRecord } from './schedule';

/** A form of the word met in the chapters read, with a sentence it stands in, and how recently it was met (higher: later). */
export interface FormMet {
  /** The form as a word key spells it (lower case): "hablaba". */
  form: string;
  sentence: string;
  recency: number;
}

/** How many answers per form a record keeps. */
export const FORM_HISTORY = 4;

/** Whether the word has started moving between its forms: one of its forms was answered right at Produce. */
export function rotates(record: PracticeRecord | undefined): boolean {
  return Object.values(record?.forms ?? {}).some((answers) => answers.includes('r'));
}

/** The form the next Produce card asks for, from `met`; null when the word does not rotate yet or met is empty. */
export function nextForm(met: readonly FormMet[], record: PracticeRecord | undefined): FormMet | null {
  if (!rotates(record) || met.length === 0) return null;
  const forms = record?.forms ?? {};
  const others = met.filter((found) => found.form !== record?.lastForm);
  const choices = others.length > 0 ? others : met;
  const missedLast = (found: FormMet) => (forms[found.form]?.endsWith('m') ? 1 : 0);
  const asked = (found: FormMet) => forms[found.form]?.length ?? 0;
  return [...choices].sort((a, b) => missedLast(b) - missedLast(a) || asked(a) - asked(b) || b.recency - a.recency)[0]!;
}

/** The record with an answer at Produce for `form` kept: the form's last answers, and the form asked last. */
export function withFormAnswer(record: PracticeRecord, before: PracticeRecord | undefined, form: string, correct: boolean): PracticeRecord {
  const forms = { ...(before?.forms ?? {}) };
  forms[form] = `${forms[form] ?? ''}${correct ? 'r' : 'm'}`.slice(-FORM_HISTORY);
  return { ...record, forms, lastForm: form };
}
