/** The word whose level each word shows, worked out with a table of forms that is not the one in use, or without any. */
import { lookUpForms } from '../forms/registry';
import { followedByLevels, type FormTable } from '../forms/table';
import { createFormStore, storedReadings } from '../phrases/forms';
import type { Level } from '../types';
import { createLevelForms } from '../vocab/level-forms';

/** With this table (null: none), the words saved, and the reader's own lookups and readings. */
export async function wordsFollowed(language: string, inUse: FormTable | null, saved: ReadonlyMap<string, Level>): Promise<(word: string) => string> {
  const table = inUse && followedByLevels(inUse);
  const store = createFormStore({
    write: async () => {},
    tables: table && { answer: (code, word) => lookUpForms(table, code, word), formsOf: (_code, form) => table.formsOf(form), subscribe: () => () => {} },
    readings: { read: storedReadings.read, add: () => {} },
  });
  store.useSaved({ isSaved: (_code, word) => saved.has(word), showsLevelOf: () => undefined });
  await store.load(language);
  const levels = createLevelForms(store);
  return (word) => levels.formOf(language, word);
}
