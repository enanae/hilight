/**
 * What the word panel keeps while it is open (stories R5 and Q11):
 *
 * - the tab picked, which stays picked as the reader steps from word to word
 *   and goes back to the first slot when the panel closes;
 * - the message at the right end of the header, in the word class's place for
 *   a few seconds after a level change ("Learning", with Undo).
 */
import { effect, signal } from '@preact/signals';
import { definition } from './state';

/** The four tab slots of a word's panel. The first is Here (or Recall, for a Learning word). */
export type WordTab = 'here' | 'meanings' | 'forms' | 'note';

export const wordTab = signal<WordTab>('here');

/** A message in the header: what it says, and the way back when there is one. */
export interface HeaderNote {
  text: string;
  undo?: () => void;
}

export const headerNote = signal<HeaderNote | null>(null);

/** How long a message stays before the word class comes back. */
export const HEADER_NOTE_MS = 4000;

let noteTimer: ReturnType<typeof setTimeout> | undefined;

export function showHeaderNote(note: HeaderNote): void {
  clearTimeout(noteTimer);
  headerNote.value = note;
  noteTimer = setTimeout(clearHeaderNote, HEADER_NOTE_MS);
}

export function clearHeaderNote(): void {
  clearTimeout(noteTimer);
  headerNote.value = null;
}

// Closing the panel forgets both: the next word opens on the first slot, with its word class.
effect(() => {
  if (definition.value !== null) return;
  wordTab.value = 'here';
  clearHeaderNote();
});
