/**
 * What the word panel keeps while it is open (stories R5 and Q11):
 *
 * - the tab picked, which stays picked as the reader steps from word to word
 *   and goes back to the first slot when the panel closes;
 * - the message at the right end of the header, in the word class's place for
 *   a few seconds after a level change ("Learning", with Undo).
 */
import { effect, signal } from '@preact/signals';
import { vocabulary } from '../vocab/vocabulary';
import { KNOWN, UNKNOWN, type Level } from '../types';
import { offPath } from './level-order';
import { coverLearning, definition, language } from './state';
import { phrase } from '../phrases/selection';

/**
 * The tab slots of a word's panel: Here (or Recall, for a Learning word), Definitions, Forms, Note and Fix (story FX1).
 * A phrase's panel has the first four, named Here (or Recall), Words, Also seen and Note; with Fix picked it shows Here.
 */
export type WordTab = 'here' | 'meanings' | 'forms' | 'note' | 'fix';

export const wordTab = signal<WordTab>('here');

/**
 * One step inside the word panel (a Fix tool open from the Fix list): while set, the panel's last row is "‹ Fix" and
 * Close in place of ‹ Close › (round E, story CF3).
 */
export const panelStepBack = signal<{ label: string; name: string; onBack(): void } | null>(null);

/**
 * Set for the next word the panel opens: it keeps the size the sheet had, as the same word opened again does. For a
 * phrase made one word (story FX6), which comes back where the phrase was (iPhone check, 6 Dec: it dropped to low).
 */
export const keepSheetSizeOnce = { next: false };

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

// Closing the panel forgets both: the next word opens on the first slot, with its word class. Going from a word to
// a phrase (or back) keeps the tab picked: a phrase's panel has the same four slots (story R12).
effect(() => {
  if (definition.value !== null || phrase.value !== null) return;
  wordTab.value = 'here';
  clearHeaderNote();
});

/**
 * Story R7: the word whose panel opened on Recall, its definition covered, and whether Show has uncovered it. Decided
 * once as the word opens, so that marking a word while its panel is open never covers its definition.
 */
export const recall = signal<{ word: string; anchor: DOMRect; shown: boolean } | null>(null);

/** Whether a word at this level opens covered: a level between unknown and known, on the path. */
export function coversLevel(level: Level): boolean {
  return level !== UNKNOWN && level !== KNOWN && !offPath.peek().has(level);
}

effect(() => {
  const popup = definition.value;
  const open = recall.peek();
  if (!popup) {
    recall.value = null;
    return;
  }
  // The same word, still open (its entry arrived, a level was set): as it was.
  if (open && open.word === popup.word && open.anchor === popup.anchor) return;
  const covered = coverLearning.peek() && coversLevel(vocabulary.level(language.peek(), popup.word));
  recall.value = covered ? { word: popup.word, anchor: popup.anchor, shown: false } : null;
});

/** Show uncovers the definition: the first tab shows Here. */
export function showRecalled(): void {
  const open = recall.peek();
  if (open) recall.value = { ...open, shown: true };
}
