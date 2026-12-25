/** Saying that work is under way when it takes long enough to be noticed. */
import type { MessageAt } from './describe-backup';
import { dismissPlaced, placedMessage, sayInPlace } from './placed-message';
import { dismissToast, showNotice, toasts } from './toasts';

/** How long work may take before a message says it is under way. */
const WORKING_NOTICE_MS = 60;

/** Do the work; `message` stands at `at` (or as a toast) meanwhile, unless the work is over first. */
export async function withWorkingNotice<T>(message: string, work: () => Promise<T>, at?: MessageAt): Promise<T> {
  const waiting = setTimeout(() => (at ? sayInPlace(at.place, at.key, message) : showNotice(message)), WORKING_NOTICE_MS);
  try {
    return await work();
  } finally {
    clearTimeout(waiting);
    for (const toast of toasts.value) if (toast.message === message) dismissToast(toast);
    const placed = placedMessage.peek();
    if (placed?.message === message) dismissPlaced(placed);
  }
}
