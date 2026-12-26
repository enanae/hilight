/** A message shown in the place its action happened, instead of in the message line. */
import { signal } from '@preact/signals';
import { tellUpdateChange } from './update-changes';
import { now, showError } from './toasts';

/**
 * Where a message about an action is shown, in the place the action happened (round A, story MA4), instead of a toast:
 * the chapter end's Mark the rest card, a row of Your books, the level list in Settings, a word's row in Vocabulary,
 * the What changed card, a word's Practice card, a choice in Settings, Settings → Data, a request's card at the chapter end,
 * the chapter end's card about forms at different levels.
 */
export type MessagePlace = 'request' | 'mark-rest' | 'shelf-row' | 'level-list' | 'vocab-row' | 'what-changed' | 'practice-card' | 'setting' | 'data' | 'corrections' | 'copies' | 'forms-apart';

/** A message in its place: which place, which row or item there (`key`), what it says, and Undo when there is one. */
export interface PlacedMessage {
  place: MessagePlace;
  key: string;
  message: string;
  undo?: () => Promise<unknown>;
  /** An error in its own place (MA7): it stays until the next message there, not only until the next step. */
  error?: true;
  /** Do the failed action again (a download cut off), offered as "Try again" beside the error. */
  retry?: () => void;
  /** The whole account, one tap away behind Details, where the message is its short form (a restore's list). */
  detail?: string;
  at: number;
}

/** The one message in its place now, until the reader's next step (MA9), or null. */
export const placedMessage = signal<PlacedMessage | null>(null);

/** Say what an action did in the place it happened (MA4), with Undo when given; the next step takes it away. */
export function sayInPlace(place: MessagePlace, key: string, message: string, undo?: () => Promise<unknown>, detail?: string): void {
  if (place === 'what-changed') {
    tellUpdateChange({ key, message, ...(undo && { undo }), ...(detail && { detail }) });
    return;
  }
  placedMessage.value = { place, key, message, ...(undo && { undo }), ...(detail && { detail }), at: now() };
}

/** An error said in its own place (MA7), such as under its button in Settings → Data; it stays until replaced. `retry`, when given, is offered as Try again. */
export function sayErrorInPlace(place: MessagePlace, key: string, message: string, retry?: () => void): void {
  placedMessage.value = { place, key, message, error: true, ...(retry && { retry }), at: now() };
}

/** Try the failed action again: the error goes at once, and the action says in its place how it goes. */
export function retryInPlace(placed: PlacedMessage): void {
  if (placedMessage.peek() === placed) placedMessage.value = null;
  placed.retry?.();
}

/** Undo the message's action: the message goes at once, and an error says so if the undo fails. */
export function undoInPlace(placed: PlacedMessage): void {
  if (placedMessage.peek() === placed) placedMessage.value = null;
  placed.undo?.().catch((error: unknown) => {
    console.error('[hilight] undo failed:', error);
    showError('Could not undo that action. Please try again.');
  });
}

/** The message put away with its ×, without undoing anything (every message can be closed, R18 Q6). */
export function dismissPlaced(placed: PlacedMessage): void {
  if (placedMessage.peek() === placed) placedMessage.value = null;
}

/** The message shown at `place` (and its `key`, when given), or null. */
export function messageAt(place: MessagePlace, key?: string): PlacedMessage | null {
  const placed = placedMessage.value;
  return placed && placed.place === place && (key === undefined || placed.key === key) ? placed : null;
}
