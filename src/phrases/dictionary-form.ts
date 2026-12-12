/**
 * A saved phrase as a dictionary lists it (Ane, 10 Dec: "can the saved phrases get shown here as their dictionary
 * forms unless they're fixed expressions?"): "dejar caer" for "dejó caer", "poder soportar" for "podía soportar". The
 * dictionary's own entry for the phrase gives its form where there is one. Otherwise each verb in a form of its
 * table is written as its dictionary form, by the same form linking the page's phrases are found with (forms.ts);
 * every other word stays as read, so a phrase with no verb to change ("por supuesto", "por la que") stays as it is.
 * A participle stays too: it is often an adjective ("cansado"), not a verb.
 */
import { spellingsOf, type ParadigmTable } from '../forms/paradigms';
import type { SavedPhrase } from './db';

/** Whether `word` is a form of the verb `lemma` in its table, a participle aside. */
export function verbFormIn(table: ParadigmTable | null): (word: string, lemma: string) => boolean {
  if (!table) return () => false;
  return (word, lemma) =>
    table.of(lemma).some((paradigm) => paradigm.kind === 'verb' && [...paradigm.cells.keys()].some((cell) => !cell.startsWith('part') && spellingsOf(paradigm, cell).some((form) => form.toLowerCase() === word)));
}

/** The phrase's dictionary form; the phrase as read when nothing in it changes. */
export function dictionaryFormOf(row: SavedPhrase, formOf: (word: string) => string, verbForm: (word: string, lemma: string) => boolean): string {
  if (row.definition?.from === 'dictionary' && row.definition.head) return row.definition.head;
  const printed = row.text.split(/\s+/).filter(Boolean);
  // Only where the printed words and the saved ones line up, one to one (not in a language written without spaces).
  if (printed.length !== row.words.length) return row.text;
  let changed = false;
  const words = printed.map((as, i) => {
    const word = row.words[i]!;
    const lemma = formOf(word);
    if (lemma === word || !verbForm(word, lemma)) return as;
    changed = true;
    return lemma;
  });
  return changed ? words.join(' ') : row.text;
}

/** Whether the phrase's form needs a translation of its own: it differs from the words as read, and only a machine translation defines it. */
export function needsFormTranslation(row: SavedPhrase, form: string): boolean {
  return form !== row.text && !row.definition && row.formTranslation?.form !== form;
}

/**
 * The phrase as the list and its page head show it: its dictionary form, with the translation of that form once made
 * (until then the phrase's own), and a dictionary entry no longer headed by the form the title already shows.
 */
export function shownRow(row: SavedPhrase, form: string): SavedPhrase {
  if (form === row.text) return row;
  const shown: SavedPhrase = { ...row, text: form };
  if (row.definition?.head === form) shown.definition = { text: row.definition.text, from: row.definition.from };
  else if (!row.definition && row.formTranslation?.form === form) shown.translation = row.formTranslation.text;
  return shown;
}
