/**
 * The phone's word sheet (stories LP1 to LP7): its size while the reader steps from word to word, and the two
 * Study-page choices about it.
 *
 * - `wordSheetSize`: low (one line about the word, the levels and ‹ Close ›) or full (today's whole panel). The size
 *   the reader leaves it at is kept from word to word for the rest of the sitting; a new sitting opens low (LP3).
 * - `definitionShown`: whether the low line shows the definition at once, or a Show definition button (LP6).
 * - `readingHand`: the hand the reader holds the phone in; on the left, › and ‹ swap ends (LP7).
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { currentSitting } from './diary';

export type WordSheetSize = 'low' | 'full';
export type DefinitionShown = 'always' | 'tap';
export type ReadingHand = 'right' | 'left';

/** Stored as 'tap' when the low line keeps the definition back until Show definition is pressed. */
export const DEFINITION_SHOWN_KEY = 'hilight-word-sheet-definition';
/** Stored as 'left' when the reader holds the phone in the left hand. */
export const READING_HAND_KEY = 'hilight-reading-hand';

export const wordSheetSize = signal<WordSheetSize>('low');
export const definitionShown = signal<DefinitionShown>(readStored(DEFINITION_SHOWN_KEY) === 'tap' ? 'tap' : 'always');
export const readingHand = signal<ReadingHand>(readStored(READING_HAND_KEY) === 'left' ? 'left' : 'right');

effect(() => void writeStored(DEFINITION_SHOWN_KEY, definitionShown.value));
effect(() => void writeStored(READING_HAND_KEY, readingHand.value));

/** A new sitting (diary.ts) opens the sheet low again. */
let sitting = currentSitting.peek();
effect(() => {
  const now = currentSitting.value;
  if (now === null || now === sitting) return;
  sitting = now;
  wordSheetSize.value = 'low';
});
