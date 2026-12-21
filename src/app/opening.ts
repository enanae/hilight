/**
 * A book being opened: the step it has reached and its title once known.
 * While it is set the reading screen is shown, with the title and the step,
 * in place of the start screen (a book stored from the last visit) or over
 * the book open now (another file). Set by actions.ts.
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

/**
 * The three steps the page names while a book opens (story O1): the file is unpacked, the story's start is found,
 * and the words the reader knows are marked in the section shown.
 */
export type OpeningStep = 'unpack' | 'start' | 'mark';

export const OPENING_STEP_ORDER: readonly OpeningStep[] = ['unpack', 'start', 'mark'];

/** Where the file came from: chosen from the reader's files, kept on this device (the shelf), or HiLight's starter books. */
export type OpeningFrom = 'files' | 'device' | 'starter';

export interface Opening {
  title: string | null;
  step: OpeningStep;
  /** No book was on screen when it started: the title and the steps take the page's place (else they show over the book on screen). */
  first: boolean;
  /** The file, once it is known: its name (shown until the title is read), where it came from and its size in bytes. */
  file?: { name: string; from: OpeningFrom; size: number };
}

/** Move an opening on to `step`, keeping what is known of it. */
export function openingStep(step: OpeningStep, more: Partial<Opening> = {}): void {
  const now = opening.peek();
  opening.value = { title: now?.title ?? null, first: now?.first ?? true, file: now?.file, ...more, step };
}

export const opening = signal<Opening | null>(null);

/**
 * Run `work` now, or once the book being opened is open (or did not open) and the browser is idle after it, so that
 * keeping the book on the shelf and drawing its first page go first. For background downloads: a book's file and the
 * reader's code go first on a slow connection (felt speed, 9 Dec).
 */
export function afterOpening(work: () => void): void {
  if (opening.peek() === null) return work();
  let waiting = true;
  const stop = effect(() => {
    if (!waiting || opening.value !== null) return;
    waiting = false;
    queueMicrotask(() => stop());
    if ('requestIdleCallback' in window) window.requestIdleCallback(work, { timeout: 2000 });
    else setTimeout(work, 200);
  });
}

/**
 * The title the screen's frame names (the running head, the page's heading): while a book opens, the book being
 * opened, by its title once read and by its file's name until then, even over the book still on screen; otherwise the
 * book open. The frame and the page in its middle always speak of the same book (guidelines audit, 8 Dec: the Japanese
 * book's language pack question sat under the Spanish book's name).
 */
export function frameTitle(openTitle: string | null | undefined, now: Opening | null): string | null {
  if (now) return now.title ?? now.file?.name ?? openTitle ?? null;
  return openTitle ?? null;
}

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

/** The last book is not opened after all (crash-guard.ts, two unexpected closes in a row): the start page shows. */
export function dropExpectedBook(): void {
  opening.value = null;
}

/** Show the reading screen with the last book's title at once, before the stored book is read (see restoreLastBook). True when a book is expected. */
export function expectLastBook(): boolean {
  const title = lastTitle();
  if (title !== null) opening.value = { title, step: 'unpack', first: true, file: { name: title, from: 'device', size: 0 } };
  return title !== null;
}
