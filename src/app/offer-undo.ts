/** Offering to undo an action, wherever the action was taken, and what is said once it is undone. */
import { undoneMessage } from './message-words';
import { type MessagePlace, sayInPlace } from './placed-message';
import { type LevelChange, showToast, type Toast, toasts, showNotice, dismissToast } from './toasts';

/**
 * Where an undo goes instead of a toast while it is set: the definition
 * popup's top row, for an action taken in the popup (popup-undo.ts), so
 * that the same undo is not offered twice.
 */
export const undoTarget: { current: ((message: string, undo: () => Promise<unknown>) => void) | null } = { current: null };

/**
 * Offer to undo an action: in the panel's top row while an action of the panel runs (undoTarget), in the action's own
 * place when it has one (`at`, story MA4), else as a toast.
 */
export function showUndo(message: string, undo: () => Promise<unknown>, at?: { place: MessagePlace; key: string }, change?: LevelChange, undone?: string, detail?: string): void {
  if (undoTarget.current) undoTarget.current(message, undo);
  else if (at) sayInPlace(at.place, at.key, message, undo, detail);
  else showToast({ kind: 'undo', message, undo, ...(change && { change }), ...(undone && { undone }), ...(detail && { detail }) });
}

/**
 * Undo was pressed on a message line (motion round 9, 2B): the line stays until the reader's next step and says what
 * was taken back, "casa: back to Unknown", with × and no button.
 */
export function sayUndone(toast: Toast): void {
  toasts.value = toasts.value.filter((t) => t !== toast);
  showNotice(toast.undone ?? undoneMessage(toast.message));
}

/** Drop the undo toast, for when another book or language makes it meaningless. */
export function dismissUndo(): void {
  for (const toast of toasts.value) if (toast.kind === 'undo') dismissToast(toast);
}
