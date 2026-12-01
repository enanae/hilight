/**
 * Stronger marks (launch plan E6, option c): the line under an unknown word
 * in its full colour at 2 px, and a line under each tint, so that the marks
 * stand 3:1 apart from the page. Off by default; on when the reader asks for
 * it in Settings, or when the device asks for more contrast. Shown as
 * data-marks="strong" on <html>, which theme-tokens.css turns into the
 * marks' tokens; the book's shadow root inherits them.
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const STRONGER_MARKS_KEY = 'hilight-stronger-marks';

const MORE_CONTRAST_QUERY = '(prefers-contrast: more)';

/** The reader's choice in Settings. */
export const strongerMarks = signal(readStored(STRONGER_MARKS_KEY) === 'on');
effect(() => void writeStored(STRONGER_MARKS_KEY, strongerMarks.value ? 'on' : 'off'));

/** Whether the marks are drawn strong: the reader's choice, or the device's. */
export function marksAreStrong(chosen: boolean, deviceWantsMoreContrast: boolean): boolean {
  return chosen || deviceWantsMoreContrast;
}

/** Follow the choice and the device; returns a function that stops. */
export function startMarkStrength(): () => void {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(MORE_CONTRAST_QUERY) : null;
  const deviceWantsMoreContrast = signal(query?.matches ?? false);
  const onChange = (event: MediaQueryListEvent) => (deviceWantsMoreContrast.value = event.matches);
  query?.addEventListener?.('change', onChange);
  const stop = effect(() => {
    const root = document.documentElement;
    if (marksAreStrong(strongerMarks.value, deviceWantsMoreContrast.value)) root.dataset.marks = 'strong';
    else delete root.dataset.marks;
  });
  return () => {
    stop();
    query?.removeEventListener?.('change', onChange);
  };
}
