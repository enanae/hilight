/**
 * A book being opened: the step it has reached and its title once known.
 * While it is set the reading screen is shown, with the title and the step,
 * in place of the start screen (a book stored from the last visit) or over
 * the book open now (another file). Set by actions.ts.
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

/** The file is unpacked, then the section to show is read; its words are marked after (Reader.marking). */
export type OpeningStep = 'unpack' | 'read';

export interface Opening {
  title: string | null;
  step: OpeningStep;
  /** No book was on screen when it started: the title and the step take the page's place (else they show over the book on screen). */
  first: boolean;
}

export const opening = signal<Opening | null>(null);

/** The title of the book open when the page was last left, kept so that the next start can show it before the book is read. */
export const LAST_TITLE_KEY = 'hilight-last-title';

/** The title of the book stored from the last visit, or null when that visit ended with no book open. */
export function lastTitle(): string | null {
  return readStored(LAST_TITLE_KEY);
}

export function rememberLastTitle(title: string): void {
  writeStored(LAST_TITLE_KEY, title);
}

export function forgetLastTitle(): void {
  try {
    window.localStorage.removeItem(LAST_TITLE_KEY);
  } catch {
    // Storage cannot be reached: nothing was kept either.
  }
}

/** Show the reading screen with the last book's title at once, before the stored book is read (see restoreLastBook). */
export function expectLastBook(): void {
  const title = lastTitle();
  if (title !== null) opening.value = { title, step: 'unpack', first: true };
}
