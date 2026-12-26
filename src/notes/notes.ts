/**
 * The app's notes on words: kept under the dictionary form a word's level
 * follows (src/vocab/level-forms.ts), so a note and a level always belong to
 * the same word.
 */
import { levelForms } from '../vocab/level-forms';
import { createNoteStore, notesVersion } from './store';

export const notes = createNoteStore(
  {
    keyOf: (language, word) => levelForms.formOf(language, word),
    load: (language) => levelForms.load(language),
    subscribe: (listener) => levelForms.subscribe(listener),
  },
  'hilight-notes',
);

notes.subscribe(() => notesVersion.value++);

/**
 * Read the language's notes, and tell the places that show them (notesVersion) only when what is in memory changed:
 * a bump at every opening worked out Vocabulary's whole list again for nothing (4,000 words, 21 Dec 2026).
 */
export function loadNotes(language: string): Promise<void> {
  const before = notes.list(language);
  return notes.load(language).then(() => {
    const after = notes.list(language);
    if (after.length !== before.length || after.some((row, i) => row !== before[i])) notesVersion.value++;
  });
}
