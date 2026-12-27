/** When messages go: at the reader's next step, or as they read on. */
import { now, type Toast, toasts } from './toasts';
import { whatChangedOnScreen } from './update-changes';
import { placedMessage } from './placed-message';

/**
 * A message that came less than this before a press could not have been read before it began: that press is no step
 * past it. (A message the app gave while the finger was already on its way, as "There is room again" when the word
 * panel's own lookup was the write that found room, went with the very next press and was never seen.)
 */
export const READ_BEFORE_STEP_MS = 500;

/**
 * The reader took a step at `when` (a press, a key, a page turn; story MA9): an undo or a notice that came before it
 * has had its moment and goes. Reading is not a step.
 */
export function stepTaken(when: number = now()): void {
  const before = when - READ_BEFORE_STEP_MS;
  // A notice waiting behind the What's new card has not been seen: a step on the card does not take it.
  const goes = (toast: Toast) => toast.kind !== 'error' && toast.at < before && !(toast.kind === 'notice' && whatChangedOnScreen.peek());
  if (toasts.value.some(goes)) toasts.value = toasts.value.filter((toast) => !goes(toast));
  const placed = placedMessage.peek();
  if (placed && !placed.error && placed.at < before) placedMessage.value = null;
}

/**
 * The reader read on (motion round 9): the book scrolled by half a screen since the line's message came. A word's
 * message has had its moment and gives way, so it does not cover the lines being read on a short screen, and an offer
 * waiting behind it ("Reload to update") gets the line. Errors stay; a message in its own place is not over the book.
 */
export function readOn(): void {
  if (toasts.value.some((toast) => toast.kind !== 'error')) toasts.value = toasts.value.filter((toast) => toast.kind === 'error');
}
