/**
 * What the page says to a screen reader through its one polite live region
 * (LiveRegion, drawn by Toasts.tsx and present from the start): a level set by a
 * tap, a key, the ring, the popup or the phrase sheet ("casa: Learning"), and the
 * notices, undo offers and messages with a button that show as toasts. Errors are
 * not said here: their toast is an alert of its own.
 *
 * Two things said within JOIN_MS are said together ("casa: Known. Forms of …"),
 * so that the second does not cut the first off. The same text said twice in a
 * row is said again (a no-break space is added or taken away, which changes the
 * region's text without changing what is heard).
 */
import { signal } from '@preact/signals';

/** The page's live region's text. */
export const pageSaid = signal('');

/** Two messages closer together than this are joined. */
const JOIN_MS = 100;
let lastAt = -Infinity;

/** The text without the trailing no-break space that makes a repeat a change. */
const bare = (text: string) => text.replace(/ $/, '');

/** A message said already elsewhere (an undo offer the popup said, moved to a toast): not said again, once. */
let hushed: string | null = null;

/** The next `say` of exactly this text says nothing (it was said by the sheet's own region). */
export function saidAlready(text: string): void {
  hushed = text.trim();
}

export function say(text: string, now = Date.now()): void {
  const message = text.trim();
  if (!message) return;
  if (message === hushed) {
    hushed = null;
    return;
  }
  const before = pageSaid.peek();
  const joined = now - lastAt < JOIN_MS && bare(before) ? `${bare(before)} ${message}` : message;
  lastAt = now;
  pageSaid.value = joined === bare(before) && !before.endsWith(' ') ? `${joined} ` : joined;
}

/** Forget what was said (for tests, and when the page is reset). */
export function resetSaid(): void {
  pageSaid.value = '';
  hushed = null;
  lastAt = -Infinity;
}

/**
 * What a part of the open sheet says through the sheet's own live region
 * (DefinitionPopup.tsx): the translation's progress, at most every quarter and
 * at the end. Emptied when the part goes, so nothing more is said once the
 * sheet has closed.
 */
export const sheetSaid = signal('');
