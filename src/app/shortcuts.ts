/**
 * The keyboard shortcuts. One table drives both the keyboard and the help
 * dialog: a shortcut runs in reading mode or in review mode, and
 * needsClosedPanels keeps it from running while a side panel is open.
 */
import { sectionNoun } from '../reader/reader';
import type { ReviewMove } from '../reader/review';
import {
  closeBook,
  defineFocused,
  exitReview,
  gradeFocused,
  markChapterKnown,
  reader,
  repeatGradeAndAdvance,
  toggleFocusMode,
} from './actions';
import { focusedByKeyboard } from './input-modality';
import { clearPopupStep, handlePhraseKey, handlePopupKey } from './popup-keys';
import { closePopup, shownPhrase } from '../phrases/selection';
import { lowerName } from '../levels/config';
import { definition, levels, modal, panel, referenceOpen, togglePanel } from './state';

export type ShortcutSection = 'Reading' | 'Definition' | 'Review' | 'General';

export interface Shortcut {
  /** 'popup': listed in help only; popup-keys.ts handles these keys while the definition popup is open. */
  mode: 'reading' | 'review' | 'popup';
  section: ShortcutSection;
  /** KeyboardEvent.key values that trigger it. */
  keys: string[];
  /** How the help dialog writes the keys. */
  label: string;
  help: string;
  /** A letter key: ignored with Ctrl or Cmd, so browser shortcuts keep working. */
  letter?: boolean;
  needsClosedPanels?: boolean;
  /** Does nothing while no book is open. */
  needsBook?: boolean;
  run(event: KeyboardEvent): unknown;
}

export const SHORTCUT_SECTIONS: ShortcutSection[] = ['Reading', 'Definition', 'Review', 'General'];

/** "1 / 2 / 3": one digit per configured level, as review grades with them. */
const levelDigits = () => levels.value.map((_, i) => i + 1).join(' / ');

/** The shown book is laid out top to bottom (a stand-in reader may lack the signal). */
const vertical = () => reader.vertical?.value === true;

/** The arrow that points the way the text runs: left in a right-to-left section and in vertical text. */
function forwardArrow(): string {
  return reader.rtl.value || vertical() ? 'ArrowLeft' : 'ArrowRight';
}

/** In vertical text up and down move along a column, left and right between columns. */
const VERTICAL_REVIEW_MOVES: Record<string, ReviewMove> = { ArrowUp: 'prev', ArrowDown: 'next', ArrowLeft: 'down', ArrowRight: 'up' };

function reviewMove(e: KeyboardEvent): ReviewMove {
  if (e.key === 'Tab') return e.shiftKey ? 'prev' : 'next';
  const alongColumns = vertical() ? VERTICAL_REVIEW_MOVES[e.key] : undefined;
  if (alongColumns) return alongColumns;
  if (e.key === 'ArrowUp') return 'up';
  if (e.key === 'ArrowDown') return 'down';
  return e.key === forwardArrow() ? 'next' : 'prev';
}

export const SHORTCUTS: Shortcut[] = [
  {
    mode: 'reading', section: 'Reading', keys: ['ArrowLeft', 'ArrowRight'], label: '← →',
    help: 'Previous / next page', needsClosedPanels: true, needsBook: true,
    run: (e) => (e.key === forwardArrow() ? reader.pageForward() : reader.pageBack()),
  },
  {
    mode: 'reading', section: 'Reading', keys: [' '], label: 'Space',
    help: 'Next page (Shift+Space: previous page)', needsClosedPanels: true, needsBook: true,
    run: (e) => {
      e.preventDefault();
      return e.shiftKey ? reader.pageBack() : reader.pageForward();
    },
  },
  {
    mode: 'reading', section: 'Reading', keys: ['Tab', 'Enter'], label: 'Tab / Enter',
    help: 'Start review mode (Shift+Tab: move to toolbar)', needsClosedPanels: true, needsBook: true,
    run: (e) => {
      // Shift+Tab is left to the browser, so the buttons can be reached from the text.
      if (e.key === 'Tab' && e.shiftKey) return;
      // With no word to review (a cover), Tab moves focus as usual.
      if (reader.startReview() || e.key !== 'Tab') e.preventDefault();
    },
  },
  {
    mode: 'popup', section: 'Definition', keys: [],
    get label() {
      return levelDigits();
    },
    get help() {
      return `Mark word as ${levels.value.map(lowerName).join(' / ')} and close`;
    },
    run: () => {},
  },
  {
    mode: 'popup', section: 'Definition', keys: [], label: '← → / N / P',
    help: 'Definition of the next / previous word',
    run: () => {},
  },
  {
    mode: 'popup', section: 'Definition', keys: [],
    get label() {
      return `Shift+${levelDigits()}`;
    },
    help: 'Mark word, then the next word',
    run: () => {},
  },
  {
    mode: 'popup', section: 'Definition', keys: [], label: 'Shift+← →',
    help: 'Add the next / previous word, to translate a phrase',
    run: () => {},
  },
  {
    mode: 'popup', section: 'Definition', keys: [], label: 'Esc',
    help: 'Close the definition',
    run: () => {},
  },
  {
    mode: 'review', section: 'Review', keys: ['n', 'N'], label: 'N / Shift+N',
    help: 'Next / previous word',
    run: (e) => reader.reviewMove(e.key === 'n' ? 'next' : 'prev'),
  },
  {
    mode: 'review', section: 'Review', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'],
    label: '← → ↑ ↓ / Tab', help: 'Move between words (Shift+Tab: previous word)',
    run: (e) => {
      e.preventDefault();
      return reader.reviewMove(reviewMove(e));
    },
  },
  {
    // One digit per level, by its place in the order: 1 unknown, the last known.
    mode: 'review', section: 'Review', keys: ['1', '2', '3', '4', '5', '6'],
    get label() {
      return levels.value.map((_, i) => i + 1).join(' / ');
    },
    get help() {
      return `Grade word as ${levels.value.map(lowerName).join(' / ')}`;
    },
    run: (e) => {
      const level = levels.value[Number(e.key) - 1];
      if (level) return gradeFocused(level.id);
    },
  },
  {
    mode: 'review', section: 'Review', keys: ['d', 'Enter'], label: 'D / Enter',
    help: 'Show dictionary definition',
    run: () => defineFocused(),
  },
  {
    mode: 'review', section: 'Review', keys: [' '], label: 'Space',
    help: 'Repeat last grade and move to next word',
    run: (e) => {
      e.preventDefault();
      return repeatGradeAndAdvance();
    },
  },
  {
    mode: 'review', section: 'Review', keys: ['a'], label: 'A',
    get help() {
      return `Switch between all words and only ${levels.value.slice(0, -1).map(lowerName).join('/')} words`;
    },
    run: () => reader.review.toggleFilter(),
  },
  {
    mode: 'review', section: 'Review', keys: ['Escape'], label: 'Esc',
    help: 'Exit review mode',
    run: (e) => {
      e.preventDefault();
      exitReview();
    },
  },
  {
    mode: 'reading', section: 'General', keys: ['t', 'T'], label: 'T',
    help: 'Open contents', letter: true, needsBook: true,
    run: () => togglePanel('toc'),
  },
  {
    mode: 'reading', section: 'General', keys: ['k', 'K'], label: 'K',
    get help() {
      return `Mark current ${sectionNoun(reader.book.value)} as known`;
    },
    letter: true, needsClosedPanels: true, needsBook: true,
    run: () => markChapterKnown(),
  },
  {
    mode: 'reading', section: 'General', keys: ['v', 'V'], label: 'V',
    help: 'Open vocabulary', letter: true,
    run: () => togglePanel('vocab'),
  },
  {
    mode: 'reading', section: 'General', keys: ['f', 'F'], label: 'F',
    help: 'Toggle focus mode', letter: true, needsBook: true,
    run: () => toggleFocusMode(),
  },
  {
    mode: 'reading', section: 'General', keys: ['r', 'R'], label: 'R',
    help: 'Toggle reference pane', letter: true, needsBook: true,
    run: () => {
      referenceOpen.value = !referenceOpen.value;
    },
  },
  {
    mode: 'reading', section: 'General', keys: ['w', 'W'], label: 'W',
    help: 'Close book', letter: true, needsClosedPanels: true, needsBook: true,
    run: () => closeBook(),
  },
  {
    mode: 'reading', section: 'General', keys: ['?'], label: '?',
    help: 'Open help',
    run: () => {
      modal.value = modal.value === 'help' ? null : 'help';
    },
  },
  {
    mode: 'reading', section: 'General', keys: ['Escape'], label: 'Esc',
    help: 'Close open panels and dialogs',
    run: () => {
      panel.value = null;
      modal.value = null;
    },
  },
];

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable;
}

/** Keys a focused button or link uses itself: Tab moves focus on, Enter and Space press it. */
const CONTROL_KEYS = new Set(['Tab', 'Enter', ' ']);

/**
 * A button or link focused from the keyboard. One focused by a click keeps
 * focus too, but the reader is not working it with keys: Space still pages.
 */
function isKeyboardControl(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || !focusedByKeyboard(target)) return false;
  return target.closest('button, a[href], summary, [tabindex]:not([tabindex="-1"])') !== null;
}

function matches(shortcut: Shortcut, event: KeyboardEvent): boolean {
  // With Caps Lock on, a letter arrives in upper case although Shift is not held.
  const key = shortcut.letter && !event.shiftKey ? event.key.toLowerCase() : event.key;
  return shortcut.keys.includes(key) && !(shortcut.letter && (event.ctrlKey || event.metaKey));
}

/** Keys that only modify another: pressing one alone does nothing, so that Shift+Tab can reach the popup. */
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);

/** The popup's controls in Tab order. */
function popupControls(popup: Element): HTMLElement[] {
  return [...popup.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href]')].filter(
    (control) => !(control as HTMLButtonElement).disabled,
  );
}

/**
 * Tab inside the definition popup: from the last control back to the first,
 * and with Shift from the first control (or the popup itself) to the last.
 */
function tabInsidePopup(event: KeyboardEvent, popup: HTMLElement): void {
  const controls = popupControls(popup);
  const first = controls[0];
  const last = controls.at(-1);
  if (!first || !last) return event.preventDefault();
  const target = event.target;
  if (event.shiftKey && (target === first || target === popup)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && target === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Apply a key press, in order. While the definition popup is open, its own
 * keys (popup-keys.ts: level digits, the arrows, N and P) come first, wherever
 * focus is, except in a text field. Inside the definition popup: Tab and Shift+Tab
 * go round its controls, Escape closes it, Enter and Space work its buttons,
 * keys typed into its field are left alone, and any other key closes it as a
 * key outside it does. Keys typed into another form field are left alone.
 * While the popup is open, Tab and Shift+Tab move into it; any other key
 * closes it and does nothing else. An open dialog only reacts to Escape (and
 * ? for help). Escape in a side panel's field closes the panel. Tab, Enter
 * and Space on a button or link focused from the keyboard are left to it. Otherwise the
 * shortcut of the current mode runs.
 */
export function handleKeydown(event: KeyboardEvent): void {
  if (MODIFIERS.has(event.key)) return;
  const popup = event.target instanceof Element ? event.target.closest<HTMLElement>('.hl-popup') : null;
  if (popup) {
    if (isTextEntry(event.target)) clearPopupStep();
    else if (handlePhraseKey(event) || handlePopupKey(event)) return;
    if (event.key === 'Tab') tabInsidePopup(event, popup);
    else if (event.key === 'Escape') closePopup();
    else if (!isTextEntry(event.target) && !['Enter', ' '].includes(event.key) && !event.ctrlKey && !event.metaKey) {
      closePopup();
    }
    return;
  }
  if (isTextEntry(event.target)) {
    if (event.key === 'Escape' && (event.target as Element).closest('#toc-panel, #vocab-panel')) panel.value = null;
    return;
  }
  // The definition popup, or a phrase's sheet in its place.
  if (definition.value || shownPhrase()) {
    if (handlePhraseKey(event) || handlePopupKey(event)) return;
    const shown = document.querySelector<HTMLElement>('.hl-popup');
    if (event.key === 'Tab' && shown) {
      event.preventDefault();
      shown.focus();
      return;
    }
    closePopup();
    return;
  }
  if (modal.value) {
    if (event.key === 'Escape' || (event.key === '?' && modal.value === 'help')) modal.value = null;
    return;
  }
  // Escape with nothing open, on a control the reader tabbed to: back to the page, so that Tab and Enter mean the text again.
  if (event.key === 'Escape' && panel.value === null && isKeyboardControl(event.target)) (event.target as HTMLElement).blur();
  if (CONTROL_KEYS.has(event.key) && isKeyboardControl(event.target)) return;
  const mode = reader.review.active.value ? 'review' : 'reading';
  const panelOpen = panel.value !== null;
  const hasBook = reader.book.value !== null;
  const shortcut = SHORTCUTS.find(
    (s) => s.mode === mode && matches(s, event) && !(s.needsClosedPanels && panelOpen) && !(s.needsBook && !hasBook),
  );
  shortcut?.run(event);
}
