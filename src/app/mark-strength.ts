/**
 * Stronger marks (launch plan E6, option c): the line under an unknown word
 * in its full colour at 2 px, and a line under each tint, so that the marks
 * stand 3:1 apart from the page. On when the reader asks for it in Settings,
 * or when the device asks for more contrast. Until the reader chooses, it is
 * on for books in a language written without spaces between words (Chinese,
 * Japanese: round B, U2), where the faint line was the only sign of where one
 * word ends and the next begins, and off for the rest. Shown as
 * data-marks="strong" on <html>, which theme-tokens.css turns into the
 * marks' tokens; the book's shadow root inherits them.
 */
import { computed, effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { language } from './state';
import { primaryLanguage } from '../text/word-key';

/** The reader's own choice, written only when they make it: 'on' or 'off'. */
export const STRONGER_MARKS_KEY = 'hilight-marks-choice';
/** Before round B the setting was written on every start, so an 'off' there is no choice; an 'on' was one. */
const OLD_KEY = 'hilight-stronger-marks';

const MORE_CONTRAST_QUERY = '(prefers-contrast: more)';

function storedChoice(): boolean | null {
  const stored = readStored(STRONGER_MARKS_KEY);
  if (stored === 'on' || stored === 'off') return stored === 'on';
  return readStored(OLD_KEY) === 'on' ? true : null;
}

/** The reader's choice in Settings; null until they make one. */
export const chosenStrongerMarks = signal<boolean | null>(storedChoice());
effect(() => {
  const chosen = chosenStrongerMarks.value;
  if (chosen !== null) writeStored(STRONGER_MARKS_KEY, chosen ? 'on' : 'off');
});

/** Whether a language is written without spaces between its words. */
export function writtenWithoutSpaces(lang: string): boolean {
  const base = primaryLanguage(lang);
  return base === 'zh' || base === 'ja';
}

/** Whether the device asks for more contrast (its accessibility setting), followed while the app runs. */
const deviceWantsMoreContrast = signal(false);

/**
 * Whether the marks are drawn strong: the reader's choice when they made one, else on when the device asks for more
 * contrast or the language is written without spaces. The switch in Settings shows this same value, so it never says
 * Off while the marks are drawn strong (R16 S2), and turning it off is obeyed.
 */
export function marksAreStrong(chosen: boolean | null, deviceAsks: boolean, lang: string): boolean {
  return chosen ?? (deviceAsks || writtenWithoutSpaces(lang));
}

/** The setting as the reader sees it in Settings, and as the marks are drawn. */
export const strongerMarks = computed(() => marksAreStrong(chosenStrongerMarks.value, deviceWantsMoreContrast.value, language.value));

/** Follow the setting and the device; returns a function that stops. */
export function startMarkStrength(): () => void {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(MORE_CONTRAST_QUERY) : null;
  deviceWantsMoreContrast.value = query?.matches ?? false;
  const onChange = (event: MediaQueryListEvent) => (deviceWantsMoreContrast.value = event.matches);
  query?.addEventListener?.('change', onChange);
  const stop = effect(() => {
    const root = document.documentElement;
    if (strongerMarks.value) root.dataset.marks = 'strong';
    else delete root.dataset.marks;
  });
  return () => {
    stop();
    query?.removeEventListener?.('change', onChange);
    deviceWantsMoreContrast.value = false;
  };
}
