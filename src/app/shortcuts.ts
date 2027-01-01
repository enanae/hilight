/**
 * The keyboard shortcuts. One table drives both the keyboard and the help
 * dialog: a shortcut runs while reading; the keys of an open definition
 * (popup-keys.ts) are listed here for the help dialog only. needsClosedPanels
 * keeps a shortcut from running while a side panel is open.
 */
import { ACTION_KEYS, SECOND_KEYS, bothKeys, keyOf } from './action-keys';
import { sectionNoun } from '../reader/reader';
import { openCopies } from './copies';
import { openDiary } from './diary';
import { closeBook } from './open-book';
import { markChapterKnown } from './mark-chapter';
import { reader } from './book-reader';
import { bookLevelsOpen, closeLightSurfaces, deskOpen, shelfOpen, textSheetOpen } from './light-surfaces';
import { openText } from './focus';
import { focusedByKeyboard } from './input-modality';
import { clearPopupStep, handlePhraseKey, handlePopupKey } from './popup-keys';
import { moveAfterMark, openPanelToChange, startWordMode, stepRule, switchEveryWord } from './word-mode';
import { shownLevels } from './level-order';
import { openSort } from './sort';
import { closePopup, shownPhrase } from './phrase-selection';
import { lowerName } from '../levels/config';
import { closeDialog, escapeDialog, definition, modal, openPractice, panel, referenceOpen, togglePanel } from './state';

export type ShortcutSection = 'Reading' | 'In a definition' | 'General';

export interface Shortcut {
  /** 'popup': listed in help only; popup-keys.ts handles these keys while a word's definition is open (and undo-key.ts Z). */
  mode: 'reading' | 'popup';
  section: ShortcutSection;
  /** KeyboardEvent.key values that trigger it. */
  keys: string[];
  /** How the help dialog writes the keys. */
  label: string;
  help: string;
  /** A letter key: ignored with Ctrl or Cmd, so browser shortcuts keep working. */
  letter?: boolean;
  needsClosedPanels?: boolean;
  /** Keeps running while the key is held (moving keys). Any other shortcut runs once per press: key repeats are ignored. */
  repeats?: boolean;
  /** Does nothing while no book is open. */
  needsBook?: boolean;
  run(event: KeyboardEvent): unknown;
}

export const SHORTCUT_SECTIONS: ShortcutSection[] = ['Reading', 'In a definition', 'General'];

/** "1 / 2 / 3": one digit per configured level. */
const levelDigits = () => shownLevels.value.map((_, i) => i + 1).join(' / ');

/** The shown book is laid out top to bottom (a stand-in reader may lack the signal). */
const vertical = () => reader.vertical?.value === true;

/** The arrow that points the way the text runs: left in a right-to-left section and in vertical text (a stand-in reader may lack the signals). */
function forwardArrow(): string {
  return reader.rtl?.value === true || vertical() ? 'ArrowLeft' : 'ArrowRight';
}

/** The other arrow, back against the text. */
const backArrow = (): string => (forwardArrow() === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft');

/** How the help writes an arrow key. */
const arrowSign = (key: string): string => (key === 'ArrowLeft' ? '←' : '→');

/** The letter that does the same as an arrow key while a word is open. */
const arrowLetter = (key: string): string => (key === ACTION_KEYS.notKnown ? SECOND_KEYS.notKnown : SECOND_KEYS.known);

export const SHORTCUTS: Shortcut[] = [
  // One row per arrow, each naming the arrow the book's direction gives it (R23 youssef-7: "← →" beside "Previous page,
  // or select the first word" never said which was which, and in a right-to-left book → goes back).
  {
    mode: 'reading', section: 'Reading', keys: ['ArrowLeft', 'ArrowRight'],
    get label() {
      return arrowSign(backArrow());
    },
    help: 'Previous page', needsClosedPanels: true, needsBook: true, repeats: true,
    // Runs for both arrows, so that the table drives the keys as before; the row below, listed in Help only, names the forward arrow.
    run: (e) => {
      if (e.key !== forwardArrow()) return reader.pageBack();
      // The forward arrow is a way into the words (seam fix Q5); with no word to stop at, or behind the Text sheet, it turns the page.
      return (!textSheetOpen.value && startWordMode()) || reader.pageForward();
    },
  },
  {
    mode: 'popup', section: 'Reading', keys: [],
    get label() {
      return arrowSign(forwardArrow());
    },
    help: 'Select the first word on the page, or on the next page if this one has no words',
    run: () => {},
  },
  {
    mode: 'reading', section: 'Reading', keys: [' '], label: 'Space',
    help: 'Next page (Shift+Space: previous page)', needsClosedPanels: true, needsBook: true, repeats: true,
    run: (e) => {
      e.preventDefault();
      return e.shiftKey ? reader.pageBack() : reader.pageForward();
    },
  },
  {
    mode: 'reading', section: 'Reading', keys: ['Tab', 'Enter'], label: 'Tab / Enter',
    help: 'Select the first word on the page, then move between words with the arrow keys (Shift+Tab: go to the buttons)', needsClosedPanels: true, needsBook: true,
    run: (e) => {
      // Shift+Tab is left to the browser, so the buttons can be reached from the text.
      if (e.key === 'Tab' && e.shiftKey) return;
      // Before the first word, a title page's Start reading comes first: the words' panel would open over it, and a
      // reader using only the keyboard could not reach it (first-session break test, 17 Dec).
      if (e.key === 'Tab' && tabToLead()) return e.preventDefault();
      // Enter there presses it: it opened the first word's panel over the button (red team 21 Dec, L6).
      if (e.key === 'Enter' && pressLead()) return e.preventDefault();
      // Past the last word on screen, the buttons at the chapter's end are next.
      if (e.key === 'Tab' && tabToChapterEnd()) return e.preventDefault();
      // With no word to stop at (a cover), Tab moves focus as usual.
      if (startWordMode() || e.key !== 'Tab') e.preventDefault();
    },
  },
  {
    mode: 'popup', section: 'In a definition', keys: [],
    get label() {
      return levelDigits();
    },
    // The levels in the order the digits use (shownLevels), and what happens next as the reader's setting has it.
    get help() {
      const names = shownLevels.value.map(lowerName).join(' / ');
      return moveAfterMark.value ? `Mark the word as ${names}, then go to the next word (unknown stays on it)` : `Mark the word as ${names}`;
    },
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [],
    get label() {
      return `Shift+${levelDigits()}`;
    },
    get help() {
      return moveAfterMark.value ? 'The same as the number alone' : 'Mark the word, then go to the next word';
    },
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: 'Space',
    help: 'Mark with the same level as last time, then go to the next word',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [],
    // Next first, as the help says it, by the book's direction (popup-keys.ts, arrowMove).
    get label() {
      const arrows = [forwardArrow(), backArrow()];
      return `${arrows.map(arrowSign).join(' ')} / ${arrows.map(arrowLetter).join(' ')} / N / P`;
    },
    help: 'Next or previous word',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: '↓ ↑',
    get help() {
      // In vertical text ↓ and ↑ go along the column (popup-keys.ts, arrowMove); the row above says so.
      return vertical() ? 'Next or previous word, down or up the column' : 'Word on the line below or above';
    },
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [],
    get label() {
      return `Shift+${arrowSign(forwardArrow())} ${arrowSign(backArrow())}`;
    },
    help: 'Add the next or previous word, to make a phrase you can translate or save',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: 'S',
    help: 'Select the whole sentence',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: ACTION_KEYS.ignore,
    help: 'Ignore the word (for example a name), then go to the next word',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: ACTION_KEYS.fix,
    help: 'Fix the word: change where it starts and ends, or which word it is looked up as',
    run: () => {},
  },
  // The word panel's buttons (Ane, 15 Dec): each key presses the open panel's button that carries it (popup-keys.ts).
  {
    mode: 'popup', section: 'In a definition', keys: [], label: ACTION_KEYS.listen,
    help: 'Listen to the word',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: ACTION_KEYS.translate,
    help: 'Translate the sentence',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: ACTION_KEYS.wholePhrase,
    help: 'Show the whole phrase, when the word is part of one',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: bothKeys('lists', ' / '),
    help: 'Add to your lists',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: ACTION_KEYS.vocabulary,
    help: 'Open the word in Vocabulary',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: 'Shift+letter',
    help: 'Use a letter from the General list while a word is open, for example Shift+T to open Contents',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: ACTION_KEYS.everyWord,
    help: 'Switch Next and Previous between every word and only Unknown and highlighted words',
    run: () => {},
  },
  {
    mode: 'popup', section: 'In a definition', keys: [], label: 'Esc',
    help: 'Close the definition',
    run: () => {},
  },
  {
    mode: 'reading', section: 'General', keys: ['t', 'T'], label: 'T',
    help: 'Open contents', letter: true, needsBook: true,
    run: () => togglePanel('toc'),
  },
  {
    // A as in the menu row's Aa icon: T is Contents.
    mode: 'reading', section: 'General', keys: ['a', 'A'], label: 'A',
    help: 'Change the text size, colour scheme and line spacing', letter: true, needsClosedPanels: true, needsBook: true,
    run: () => {
      textSheetOpen.value = true;
    },
  },
  {
    // E as in edit: W and P belong to the word panel and the book.
    mode: 'reading', section: 'General', keys: ['e', 'E'], label: 'E',
    help: 'Choose what is on the word panel', letter: true, needsClosedPanels: true, needsBook: true,
    run: openPanelToChange,
  },
  {
    mode: 'reading', section: 'General', keys: ['k', 'K'], label: 'K',
    get help() {
      return `Mark the unknown words of this ${sectionNoun(reader.book.value)} as known (other levels stay)`;
    },
    letter: true, needsClosedPanels: true, needsBook: true,
    run: () => markChapterKnown(),
  },
  {
    mode: 'reading', section: 'General', keys: ['v', 'V'], label: 'V',
    help: 'Open Vocabulary', letter: true,
    run: () => togglePanel('vocab'),
  },
  {
    mode: 'reading', section: 'General', keys: ['s', 'S'], label: 'S',
    help: 'Sort words: go through the words you read past without marking', letter: true, needsClosedPanels: true, needsBook: true,
    run: () => openSort(),
  },
  {
    mode: 'reading', section: 'General', keys: ['l', 'L'], label: 'L',
    help: 'Practise your saved words', letter: true,
    run: () => openPractice(),
  },
  {
    // G as in log: R is the second book, L Practice.
    mode: 'reading', section: 'General', keys: ['g', 'G'], label: 'G',
    help: 'Open the reading log', letter: true, needsBook: true,
    run: () => openDiary(),
  },
  {
    mode: 'reading', section: 'General', keys: ['b', 'B'], label: 'B',
    help: 'Open Backups', letter: true, needsBook: true,
    run: () => openCopies(),
  },
  {
    mode: 'reading', section: 'General', keys: ['r', 'R'], label: 'R',
    help: 'Open or close a second book or PDF beside this one', letter: true, needsBook: true,
    run: () => {
      referenceOpen.value = !referenceOpen.value;
    },
  },
  {
    // The menu's Start page row (R21 D): the book keeps its place, as with W.
    mode: 'reading', section: 'General', keys: ['h', 'H'], label: 'H',
    help: 'Go to Home', letter: true, needsClosedPanels: true, needsBook: true,
    run: () => closeBook(),
  },
  {
    mode: 'reading', section: 'General', keys: ['w', 'W'], label: 'W',
    help: 'Close book', letter: true, needsClosedPanels: true, needsBook: true,
    run: () => closeBook(),
  },
  {
    // Pressed by the cards themselves (StepCard.tsx, sort-keys.ts).
    mode: 'popup', section: 'General', keys: [], label: `← → / ${SECOND_KEYS.notKnown} ${SECOND_KEYS.known}`,
    help: 'Did not know (or I don’t know) and Knew it in Practice, Unknown and Known in Sort',
    run: () => {},
  },
  {
    // Pressed by undo-key.ts, wherever an Undo button is shown (R23 daniel-5).
    mode: 'popup', section: 'General', keys: [], label: ACTION_KEYS.undo,
    help: 'Undo the last change, when an Undo button is shown',
    run: () => {},
  },
  {
    mode: 'reading', section: 'General', keys: ['?'], label: '?',
    help: 'Open help',
    run: () => {
      modal.value = modal.value === 'help' ? null : 'help';
    },
  },
  {
    // The same key as in the word panel: Tab then starts at the first highlighted word.
    mode: 'reading', section: 'Reading', keys: ['m', 'M'], label: ACTION_KEYS.everyWord,
    help: 'Switch Next and Previous between every word and only Unknown and highlighted words', letter: true, needsBook: true,
    run: () => switchEveryWord(true),
  },
  {
    // The comma, as many programs open their settings (⌘ comma on a Mac, which the browser keeps for its own): Settings
    // was reached only through the menu, after many presses of Tab (Ane, 17 Dec).
    mode: 'reading', section: 'General', keys: [','], label: ',',
    help: 'Open Settings', letter: true,
    run: () => {
      modal.value = 'settings';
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

/**
 * What has the key. A key pressed inside the book's shadow root (the buttons at a chapter's end) reaches the document
 * at the root's host; this is the element inside.
 */
function deepTarget(event: KeyboardEvent): EventTarget | null {
  return event.composedPath()[0] ?? event.target;
}

/**
 * Tab from the page while the end of the chapter or book is in view and no word to stop at is on screen: its first
 * button takes focus. Returns whether it did. Words on screen come first: Tab opens the first of them, and Tab from
 * its definition's last control comes here (tabInsidePopup).
 */
/** Tab from the text onto the first button of a title page on screen (reader.leadControls). Returns whether it did. */
function tabToLead(): boolean {
  const first = reader.leadControls(true)[0];
  if (!first) return false;
  first.focus({ preventScroll: true });
  return true;
}

function pressLead(): boolean {
  const first = reader.leadControls(true)[0];
  first?.click();
  return first !== undefined;
}

function tabToChapterEnd(): boolean {
  const first = reader.endControls(true)[0];
  if (!first || reader.firstStop(stepRule.value)?.onScreen) return false;
  first.focus({ preventScroll: true });
  return true;
}

/**
 * Tab and Shift+Tab on a button at the chapter's end: along the end's buttons; Tab after the last goes on
 * to the footline, as does Shift+Tab before the first (as from the text). The buttons are out of the browser's Tab
 * order (reader.ts, endControls), so the order is kept here. Returns whether the key was taken.
 */
function tabAlongChapterEnd(event: KeyboardEvent): boolean {
  if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey || !reader.book.value) return false;
  const controls = reader.endControls();
  const at = controls.indexOf(deepTarget(event) as HTMLElement);
  if (at < 0) return false;
  const to = controls[at + (event.shiftKey ? -1 : 1)] ?? document.getElementById('btn-desk');
  if (!to) return false;
  event.preventDefault();
  // A button below the screen (the end grew when Hide was pressed, or the definition closed) is scrolled to.
  to.focus();
  return true;
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable;
}

/** The field of a view for writing (a note, the Fix tab) open in the popup, if one is. */
function openWritingField(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.hl-popup textarea, .hl-popup input[type="text"], .hl-popup input[type="search"]');
}

/** A key that types a character: one character, with no Ctrl or Cmd held. */
function typesCharacter(event: KeyboardEvent): boolean {
  return [...event.key].length === 1 && !event.ctrlKey && !event.metaKey;
}

/**
 * A key pressed while a writing view is open but its field does not have focus
 * (iOS does not always give it focus, and a hardware keyboard then types onto
 * the page). It must never reach the reader: a key that types a character
 * from the page moves focus into the field, so that what follows is written
 * there; Tab and Escape keep their usual meaning; Enter and Space on the
 * view's own buttons press them; anything else does nothing.
 * Returns whether the key was dealt with here.
 */
function keepKeyForWritingField(event: KeyboardEvent): boolean {
  if (isTextEntry(event.target)) return false;
  const field = openWritingField();
  if (!field) return false;
  if (event.key === 'Tab' || event.key === 'Escape') return false;
  const onPopupControl = event.target instanceof Element && event.target.closest('.hl-popup') !== null;
  if (typesCharacter(event) && !onPopupControl) field.focus({ preventScroll: true });
  return true;
}

/** Keys a focused button or link uses itself: Tab moves focus on, Enter and Space press it. */
const CONTROL_KEYS = new Set(['Tab', 'Enter', ' ']);

/**
 * A button or link focused from the keyboard. One focused by a click keeps
 * focus too, but the reader is not working it with keys: Space still pages.
 */
function isKeyboardControl(event: KeyboardEvent): boolean {
  if (!(event.target instanceof Element) || !focusedByKeyboard(event.target)) return false;
  // Focus inside the book's shadow root is seen at its host (input-modality.ts): the control is the element inside.
  const control = deepTarget(event);
  return control instanceof Element && control.closest('button, a[href], summary, [tabindex]:not([tabindex="-1"])') !== null;
}

/** A control on the desk, the shelf or the Text sheet: its first place takes focus when the desk opens from the keyboard. */
function isLightSurfaceControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('#desk, #shelf, #text-sheet') !== null && target.closest('button, input, select, a[href]') !== null;
}

/** One of the footline's buttons or the house at the top: focus returned there after a dialog closed counts as the page's (see input-modality.ts), and Escape still lets go of it. */
function isToolbarButton(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('.footline-row, .running-head-title') !== null;
}

/**
 * Tab and Shift+Tab between the page and its two bars (stories RT7 and M1): Shift+Tab from the page goes to the
 * footline's menu button, then its book button, the house at the top, and round to the menu button; Tab goes the other
 * way, from the house to the footline's two buttons. The browser would otherwise walk through the links in the book's text (a
 * footnote far down, the end of the book) and scroll the page there. Returns whether the key was taken.
 */
function tabAmongBars(event: KeyboardEvent): boolean {
  if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey || !reader.book.value) return false;
  const house = document.getElementById('btn-shelf');
  const contents = document.getElementById('btn-contents');
  const menu = document.getElementById('btn-desk');
  if (!house || !contents || !menu) return false;
  const target = event.target instanceof Element ? event.target : null;
  let to: HTMLElement | null = null;
  if (target === house && !shelfOpen.value) to = event.shiftKey ? menu : contents;
  else if (event.shiftKey && target === contents && !deskOpen.value) to = house;
  // Inside Contents or Vocabulary beside the page, Shift+Tab goes back along the panel's own controls.
  else if (event.shiftKey && !onABar(target) && !target?.closest('#toc-panel, #vocab-panel')) to = menu;
  if (!to) return false;
  event.preventDefault();
  to.focus({ preventScroll: true });
  return true;
}

/** Whether the target is on one of the page's bars or the surfaces they open (the desk, the shelf, the Text sheet). */
function onABar(target: Element | null): boolean {
  return target !== null && target.closest('#footline, .running-head, #shelf, #text-sheet') !== null;
}

/**
 * Enter or Space on one of the footline's buttons or the house while its focus ring shows: the button is pressed
 * (story M1). Without the ring (focus the app gave back after a dialog, not seen), the keys still mean the page.
 */
function pressesBarButton(event: KeyboardEvent): boolean {
  if (event.key !== 'Enter' && event.key !== ' ') return false;
  const target = event.target instanceof Element ? event.target : null;
  return target !== null && isToolbarButton(target) && target.matches(':focus-visible');
}

/**
 * Enter on an answer to "Mark 45 words as Known?" at the chapter's end, while it is on screen: the browser presses it.
 * The app moves focus there when the question is asked, also after a click, and Enter then opened a word instead of
 * answering (29 Dec 2026).
 */
function answersMarkRest(event: KeyboardEvent): boolean {
  const target = deepTarget(event);
  return event.key === 'Enter' && target instanceof HTMLElement && target.matches('.hl-mark-rest-yes, .hl-mark-rest-keep') && reader.endControls(true).includes(target);
}

/** Keys the browser scrolls with, in the element that has focus. */
const SCROLL_KEYS = new Set(['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);

/**
 * Page Down, the up and down arrows, Home and End scroll the book also while a button of its bars has focus, or
 * nothing has: focus goes to the text before the browser scrolls. The menu and the list of books give focus back to
 * their button as they close, and the keys then did nothing until the reader clicked the text (24 Dec 2026).
 */
function sendScrollKeyToText(event: KeyboardEvent): void {
  if (!SCROLL_KEYS.has(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
  if (panel.value !== null || deskOpen.value || shelfOpen.value || textSheetOpen.value) return;
  if (event.target === document.body || isToolbarButton(event.target)) openText()?.focus({ preventScroll: true });
}

function matches(shortcut: Shortcut, event: KeyboardEvent): boolean {
  // With Caps Lock on, a letter arrives in upper case although Shift is not held.
  const key = shortcut.letter && !event.shiftKey ? keyOf(event).toLowerCase() : keyOf(event);
  // With Ctrl, ⌘ or Alt held the key is the browser's or the system's: Alt+← is Back, Ctrl+→ jumps a word in a field
  // (red team 21 Dec, L6: Alt+← turned a page back, Alt+→ and Ctrl+→ opened a word).
  return shortcut.keys.includes(key) && !event.ctrlKey && !event.metaKey && !event.altKey;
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
    // Past the definition, on to the chapter's end when it is in view (its buttons come after the words); else round.
    const end = reader.endControls(true)[0];
    if (!end) return first.focus();
    closePopup();
    end.focus({ preventScroll: true });
  }
}

/**
 * Apply a key press, in order. While a view for writing is open in the popup,
 * keys go to its field only (keepKeyForWritingField). While a word's definition is open (the
 * word-by-word mode), its keys (popup-keys.ts) come first, wherever focus is,
 * except in a text field. Inside the popup: Tab and Shift+Tab go round its
 * controls, Escape closes it, Enter and Space work its buttons, and keys typed
 * into its field are left alone. Keys typed into another form field are left
 * alone. While the popup or a phrase's sheet is open, Tab and Shift+Tab move
 * into it, Escape closes it, and any other key does nothing: the mode ends
 * only when the reader ends it. An open dialog only reacts to Escape (and
 * ? for help). Escape in a side panel's field closes the panel. Tab, Enter
 * and Space on a button or link focused from the keyboard are left to it. Otherwise the
 * shortcut of the current mode runs.
 */
/**
 * Shift and a letter runs the book's own key (T Contents, S Sort, L Practice, W Close book...) also while a word is
 * open, where the plain letter is the word's (T Translate, S the sentence, L Listen, W the whole phrase): the two modes
 * stay, and Shift is the way to the book's key from either (Ane, 17 Dec: "i think shift is a good backup option").
 * The word's panel closes first. True when the key was taken.
 */
function readingLetterWithShift(event: KeyboardEvent): boolean {
  if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return false;
  if (!definition.value && !shownPhrase()) return false;
  if (isTextEntry(event.target)) return false;
  const hasBook = reader.book.value !== null;
  const shortcut = SHORTCUTS.find((s) => s.mode === 'reading' && s.letter && s.keys.includes(keyOf(event)) && !(s.needsBook && !hasBook) && !(s.needsClosedPanels && panel.value !== null));
  if (!shortcut) return false;
  event.preventDefault();
  closePopup();
  shortcut.run(event);
  return true;
}

export function handleKeydown(event: KeyboardEvent): void {
  if (MODIFIERS.has(event.key)) return;
  // Held down, Escape would close one layer after another. Taken already (an open place's step back, Modal.tsx): done.
  if (event.key === 'Escape' && (event.repeat || event.defaultPrevented)) return;
  if (keepKeyForWritingField(event)) return;
  if (readingLetterWithShift(event)) return;
  const popup = event.target instanceof Element ? event.target.closest<HTMLElement>('.hl-popup') : null;
  if (popup) {
    if (isTextEntry(event.target)) clearPopupStep();
    else if (handlePhraseKey(event) || handlePopupKey(event)) return;
    if (event.key === 'Tab') tabInsidePopup(event, popup);
    else if (event.key === 'Escape') closePopup();
    return;
  }
  if (isTextEntry(event.target)) {
    if (event.key === 'Escape' && (event.target as Element).closest('#toc-panel, #vocab-panel')) panel.value = null;
    return;
  }
  // An item of an open menu (the ink pill's, InkPill.tsx) handles its own keys, and Enter and Space press the item.
  if (event.target instanceof Element && event.target.closest('[role="menu"]')) return;
  // The definition popup, or a phrase's sheet in its place.
  if (definition.value || shownPhrase()) {
    if (handlePhraseKey(event) || handlePopupKey(event)) return;
    const shown = document.querySelector<HTMLElement>('.hl-popup');
    if (event.key === 'Tab' && shown) {
      event.preventDefault();
      shown.focus();
      return;
    }
    if (event.key === 'Escape') closePopup();
    return;
  }
  if (modal.value) {
    if (event.key === 'Escape' || (event.key === '?' && modal.value === 'help')) {
      // Handled here only: the dialog's own cancel would land on whatever dialog this one gave way to (Help, back from Settings).
      event.preventDefault();
      if (event.key === 'Escape') escapeDialog();
      else closeDialog();
    }
    return;
  }
  // Escape with nothing open, on a control the reader tabbed to: back to the page, so that Tab and Enter mean the text again.
  if (event.key === 'Escape' && panel.value === null && (isKeyboardControl(event) || isToolbarButton(event.target))) (deepTarget(event) as HTMLElement).blur();
  if (tabAlongChapterEnd(event) || tabAmongBars(event) || pressesBarButton(event) || answersMarkRest(event)) return;
  sendScrollKeyToText(event);
  if (CONTROL_KEYS.has(event.key) && (isKeyboardControl(event) || isLightSurfaceControl(event.target))) return;
  const mode = 'reading';
  const panelOpen = panel.value !== null;
  const hasBook = reader.book.value !== null;
  const shortcut = SHORTCUTS.find(
    (s) => s.mode === mode && matches(s, event) && !(s.needsClosedPanels && panelOpen) && !(s.needsBook && !hasBook),
  );
  if (!shortcut) return;
  // Held down, a key that is not a moving key runs once: a toggle would flicker, K would mark the chapter again.
  if (event.repeat && !shortcut.repeats) return;
  // The desk, the shelf and the Text sheet close before what a key opens, and a key into the words (Tab, Enter, and
  // the forward arrow but behind the Text sheet, where the arrows turn the page) with one open only closes it.
  if ((deskOpen.value || bookLevelsOpen.value || shelfOpen.value || textSheetOpen.value) && !(event.key === 'Tab' && event.shiftKey)) {
    const forward = event.key === forwardArrow() && !textSheetOpen.value;
    const wordsKey = (event.key === 'Tab' && !event.shiftKey) || event.key === 'Enter' || forward;
    if (wordsKey || deskOpen.value || bookLevelsOpen.value || shelfOpen.value) closeLightSurfaces();
    if (wordsKey) {
      event.preventDefault();
      return;
    }
  }
  // The place a letter opens may start in a field: G's own "g" was typed into the Reading log's search (29 Dec 2026).
  if (shortcut.letter) event.preventDefault();
  shortcut.run(event);
}
