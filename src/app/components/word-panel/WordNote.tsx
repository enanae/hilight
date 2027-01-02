/**
 * A word's note, at the top of Define (the Note tab moved there, so that the word page keeps five tabs) and on a word
 * panel the reader has put it on: the note itself once there is one, else "Add a note", which opens the field.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { loadNotes, notes } from '../../../notes/notes';
import { notesVersion } from '../../../notes/store';
import { offerUndo } from '../../popup-undo';
import { NoteBox } from './NoteTab';

export function WordNote({ word, language }: { word: string; language: string }): JSX.Element {
  notesVersion.value;
  useEffect(() => {
    void loadNotes(language);
  }, [language]);
  const stored = notes.get(language, word) ?? '';
  const [open, setOpen] = useState(false);
  if (!open && !stored.trim()) {
    return (
      <button type="button" class="btn btn-secondary btn-small vt-define-add-note" onClick={() => setOpen(true)}>
        Add a note
      </button>
    );
  }
  return (
    <div class="vt-define-note">
      <NoteBox
        stored={stored}
        printed={word}
        line="Saved with the word as you type."
        autoFocus={open && !stored.trim()}
        save={(text, before) =>
          void notes.set(language, word, text).then(() => {
            notesVersion.value++;
            if (before.trim() && !text.trim()) offerUndo('Note removed', () => notes.set(language, word, before).then(() => notesVersion.value++));
          })
        }
      />
    </div>
  );
}
