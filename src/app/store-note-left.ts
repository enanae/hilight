import { notes } from '../notes/notes';
import { whereNoteWasLeft } from '../notes/note-left';
import { phraseStore } from '../phrases/store';

/** Store the note typed as the page before this one was left (note-left.ts): reading the notes of its language does. */
export async function storeNoteLeft(): Promise<void> {
  const left = whereNoteWasLeft();
  if (left) await (left.about === 'word' ? notes : phraseStore).load(left.language);
}
