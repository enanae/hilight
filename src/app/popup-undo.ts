/**
 * The one undo offer of an action taken in the definition popup or the
 * phrase's sheet ("This is a name", the Fix tab, a phrase's status). It
 * shows on the panel's top row (round A, MA1), and no toast is raised for it.
 * It stays until the reader's next step and ends with the panel (MA9).
 *
 * An offer belongs to the popup shown once the action is done: a correction
 * opens the word again (or the next word, for a name), which is the popup that
 * shows the offer.
 */
import { effect, signal } from '@preact/signals';
import { phrase } from '../phrases/selection';
import { definition, undoTarget } from './state';

export interface PopupUndo {
  message: string;
  undo(): Promise<unknown>;
  /** Not said by the sheet's live region: what it follows was said already (a phrase's level, by the page's region). */
  quiet?: boolean;
}

/** The offer shown in the popup's state line, or null. */
export const popupUndo = signal<PopupUndo | null>(null);

/** The popup the offer belongs to (its word's box, or the phrase's), and whether the popup that will show it is still to open. */
let bound: object | null = null;
let awaiting = false;
/** Set while an action re-opens the word: the popups shown meanwhile, or none for a moment, do not end the offer. */
let holding = false;

/** What identifies the popup on screen: the word's box, or the phrase's; null when none is open. */
function surface(): object | null {
  const p = phrase.value;
  return definition.value?.anchor ?? (p && !p.viewing ? p.anchorRect : null);
}

/** Offer an undo in the popup open now; `quiet`: not said again (see PopupUndo). */
export function offerUndo(message: string, undo: () => Promise<unknown>, { quiet = false } = {}): void {
  popupUndo.value = { message, undo, ...(quiet && { quiet }) };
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

// The panel closed: the offer goes with it (story MA9), never to a toast. Moving to another word inside the panel keeps
// it on the panel's top row (MA1); a tap on another word on the page takes it away (clearPanelMessage).
effect(() => {
  const key = surface();
  if (!popupUndo.peek() || holding) return;
  if (awaiting) {
    if (key !== null) {
      bound = key;
      awaiting = false;
    }
    return;
  }
  if (key === null) clearPopupUndo();
  else bound = key;
});
