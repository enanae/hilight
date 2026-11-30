/**
 * The app's notes on words: kept under the dictionary form a word's level
 * follows (src/vocab/level-forms.ts), so a note and a level always belong to
 * the same word.
 */
import { levelForms } from '../vocab/level-forms';
import { createNoteStore, notesVersion } from './store';

export const notes = createNoteStore({
  keyOf: (language, word) => levelForms.formOf(language, word),
  load: (language) => levelForms.load(language),
  subscribe: (listener) => levelForms.subscribe(listener),
});

notes.subscribe(() => notesVersion.value++);
