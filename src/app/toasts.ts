/** The messages in the page's message line. */
import { formatCount } from './format';
import { signal } from '@preact/signals';
import type { Level } from '../types';

/** Many words moved from one level to another ("Marked 162 words Known"): from Unknown to Known, say. */
export interface LevelChange {
  from: Level;
  to: Level;
}

/**
 * Several words changed at once (a page turn, Mark the rest, a restore; R21 design A): each word with its level before
 * and after. The message line names the first and the count, and "See N" opens the list, with an Undo on each.
 */
export interface ChangedWords {
  language: string;
  words: { word: string; from: Level; to: Level }[];
  /** Take back these words, or all of them when none are named. */
  undo(only?: readonly string[]): Promise<unknown>;
}

export interface Toast {
  kind: 'error' | 'undo' | 'notice';
  message: string;
  /** A notice's second, smaller line. */
  detail?: string;
  undo?: () => Promise<unknown>;
  /** The level of the word an undo is about, for its "Aa" mark, when the message does not name it. */
  level?: Level;
  /** Many words moved from one level to another: drawn as the two "Aa" samples, before → after, in place of the words. */
  change?: LevelChange;
  /** Several words changed: named by the first and a count, with "See N" in place of Undo. */
  changed?: ChangedWords;
  /** What the line says once undone, when it knows better than undoneMessage(message) (motion round 9). */
  undone?: string;
  /** An error's "Try again": do the failed action again (a download cut off). */
  retry?: () => void;
  /** A notice that says what a press on a word's panel led to: on a phone it shows above the panel, not behind it. */
  answers?: true;
  /** When it came (performance.now()): a step the reader takes after it puts an undo or a notice away (story MA9). */
  at: number;
}
/** At most one toast of each kind is shown. */
export const toasts = signal<Toast[]>([]);

export const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/**
 * Nothing goes on a timer (round A, story MA9). An undo or a notice stays until the reader's next step (see
 * stepTaken), an error until × or until it no longer applies (MA7).
 */
export function showToast(toast: Omit<Toast, 'at'>): void {
  const shown: Toast = { ...toast, at: now() };
  toasts.value = [...toasts.value.filter((old) => old.kind !== shown.kind), shown];
}

export function dismissToast(toast: Toast): void {
  toasts.value = toasts.value.filter((t) => t !== toast);
}

export function showError(message: string, retry?: () => void): void {
  showToast({ kind: 'error', message, ...(retry && { retry }) });
}

/** A neutral message, for something the app decided on the reader's behalf. */
/** A level just set on one word, "casa: Learning", with its "Aa" and no Undo (Ane, 9 Dec): the word can be marked again. */
export function showNotice(message: string, detail?: string): void {
  showToast({ kind: 'notice', message, ...(detail && { detail }) });
}

/** What the reader's press on a word's panel led to, such as a voice that is ready: shown above the panel on a phone. */
export function showAnswer(message: string, detail?: string): void {
  showToast({ kind: 'notice', message, answers: true, ...(detail && { detail }) });
}

/**
 * Several words changed at once (R21 design A): one word alone is said as "casa: Known" with its Undo; more are said as
 * "homme and 3 more: Known", and "See 4" opens the list of them (changedList) with an Undo on each.
 */
export function showWordsChanged(changed: ChangedWords, levelName: (level: Level) => string): void {
  const [first, ...rest] = changed.words;
  if (!first) return;
  const name = levelName(first.to);
  if (rest.length === 0) {
    showToast({ kind: 'undo', message: `${first.word}: ${name}`, undo: () => changed.undo(), level: first.to });
    return;
  }
  showToast({ kind: 'undo', message: `${first.word} and ${formatCount(rest.length)} more: ${name}`, undo: () => changed.undo(), level: first.to, changed });
}

/** The list of words changed at once, open over the page (ChangedList.tsx), or null. */
export const changedList = signal<ChangedWords | null>(null);

/** A message with a button, shown beside the toasts until the reader uses it, puts it away (× or a swipe), or it no longer applies. */
export interface ActionToast {
  message: string;
  /** A second, smaller line under the message. */
  detail?: string;
  label: string;
  run: () => void;
  /** Runs when the reader puts it away with ×. */
  dismissed?: () => void;
  /**
   * It says what a press of the reader's just did (Back to my place after a jump): it comes up at once, not under the
   * rule for things that come up on their own (unasked.ts), and its button is taken at once.
   */
  answers?: true;
  /**
   * The same message shown again with new numbers (a download's progress) keeps its id, and is read aloud only the
   * first time.
   */
  id?: string;
}
export const actionToast = signal<ActionToast | null>(null);
