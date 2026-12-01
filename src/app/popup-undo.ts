/**
 * The one undo offer of an action taken in the definition popup or the
 * phrase's sheet ("This is a name", "Fix this word", a phrase's status). It
 * shows in the popup's state line, and no toast is raised for it. When the
 * reader goes on to another word or closes the popup, the offer moves to an
 * undo toast, so that it is never offered twice at once and never lost; a
 * phrase's status is the exception (lineOnly): its offer ends with the sheet,
 * and the toast would sit over the vocabulary panel where the phrase is found.
 *
 * An offer belongs to the popup shown once the action is done: a correction
 * opens the word again (or the next word, for a name), which is the popup that
 * shows the offer.
 */
import { effect, signal } from '@preact/signals';
import { phrase } from '../phrases/selection';
import { definition, showUndo, undoTarget } from './state';
import { saidAlready } from './announce';

export interface PopupUndo {
  message: string;
  undo(): Promise<unknown>;
  /** Shown in the state line only: when the popup moves on or closes, the offer goes without a toast (a phrase's status, which the vocabulary panel can change again). */
  lineOnly?: boolean;
  /** Not said by the sheet's live region: what it follows was said already (a phrase's level, by the page's region). */
  quiet?: boolean;
}

/** The offer shown in the popup's state line, or null. */
export const popupUndo = signal<PopupUndo | null>(null);

/** The popup the offer belongs to (its word's box, or the phrase's), and whether the popup that will show it is still to open. */
let bound: object | null = null;
let awaiting = false;
/** Set while an action re-opens the word: the popups shown meanwhile do not move the offer to a toast. */
let holding = false;

/** What identifies the popup on screen: the word's box, or the phrase's; null when none is open. */
function surface(): object | null {
  const p = phrase.value;
  return definition.value?.anchor ?? (p && !p.viewing ? p.anchorRect : null);
}

/** Offer an undo in the popup open now; `lineOnly`: never moved to a toast; `quiet`: not said again (see PopupUndo). */
export function offerUndo(message: string, undo: () => Promise<unknown>, { lineOnly = false, quiet = false } = {}): void {
  popupUndo.value = { message, undo, ...(lineOnly && { lineOnly }), ...(quiet && { quiet }) };
  bound = surface();
  awaiting = bound === null;
}

/** Take the offer back, once used. */
export function clearPopupUndo(): void {
  popupUndo.value = null;
  bound = null;
  awaiting = false;
}

/**
 * Run an action of the popup that re-opens the word (keepWordAfter): an undo
 * it raises goes to the popup shown afterwards, not to a toast. `wrap` turns
 * the undo into one that keeps the popup on its word as well.
 */
export function undoInPopup(run: () => void, wrap: (undo: () => Promise<unknown>) => () => Promise<unknown> = (undo) => undo): void {
  const before = undoTarget.current;
  holding = true;
  undoTarget.current = (message, undo) => {
    popupUndo.value = { message, undo: wrap(undo) };
    awaiting = true;
  };
  try {
    run();
  } finally {
    undoTarget.current = before;
    holding = false;
    if (popupUndo.peek() && awaiting) {
      bound = surface();
      awaiting = bound === null;
    }
  }
}

// Another word, another phrase, or none: the offer moves to a toast.
effect(() => {
  const key = surface();
  const offer = popupUndo.peek();
  if (!offer || holding) return;
  if (awaiting) {
    if (key !== null) {
      bound = key;
      awaiting = false;
    }
    return;
  }
  if (key === bound) return;
  clearPopupUndo();
  if (!offer.lineOnly) {
    // The sheet's region said it when it was offered (unless quiet): the toast it moves to does not say it again.
    if (!offer.quiet) saidAlready(offer.message);
    showUndo(offer.message, offer.undo);
  }
});
