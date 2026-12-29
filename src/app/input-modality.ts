import { signal } from '@preact/signals';

/**
 * Whether the reader last used the keyboard or a pointer, and whether the
 * focused element was reached with Tab. The definition popup takes focus
 * only when opened from the keyboard; the shortcuts leave Tab, Enter and
 * Space to a control only when the reader walked to it with Tab.
 *
 * Focus that the app itself moves does not count: a dialog closed with
 * Escape hands focus back to the button that opened it, and the reader, who
 * never tabbed there, still means the page with Tab and Enter. It counts
 * again when focus comes back to the control the reader last tabbed to and
 * did not press: pressing it (Enter or Space) opens something, and when that
 * closes and focus returns, Tab means the page again.
 *
 * The same input is written on <html> as data-input ("keyboard" or "pointer"). The focus ring shows only after a key
 * press (round B, S3: a ring on Close after a tap read as "this is the main one"): while a pointer was last, the focused
 * element (inside the book's shadow root too) carries data-focus-quiet, which clears its outline (base.css). Only that
 * element is marked, and only its outline changes: a style changed on <html> restyled every word of the book.
 */
let last: 'keyboard' | 'pointer' = 'pointer';
/** The element that last took focus while the keyboard was in use; null after a pointer focused something. */
let keyboardFocused: EventTarget | null = null;
/** Whether the key pressed last was Tab. */
let tabbed = false;
/** The element the reader last reached with Tab; forgotten when a pointer is used. */
let tabTarget: EventTarget | null = null;

export function lastInput(): 'keyboard' | 'pointer' {
  return last;
}

/** Fields a reader types into keep their ring after a tap, to show where the letters go. */
const TYPED_INTO = "textarea, select, [contenteditable='true'], input:not([type='checkbox'], [type='radio'], [type='range'], [type='button'])";
/** The element that carries data-focus-quiet now, if any. */
let quiet: HTMLElement | null = null;
/** The element that wore no ring when the key now down was pressed: the press itself brings the ring back. */
let quietAtKeyPress: HTMLElement | null = null;

/** The focused element, looking inside shadow roots. */
function deepFocused(): Element | null {
  let at = document.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at;
}

/** Mark `target`, the element that has focus, as wearing no ring while a pointer was used last; unmark the one before. */
function quietRing(target: EventTarget | null): void {
  if (quiet) delete quiet.dataset.focusQuiet;
  quiet = null;
  if (last !== 'pointer' || !(target instanceof HTMLElement) || target.matches(TYPED_INTO)) return;
  target.dataset.focusQuiet = '';
  quiet = target;
}

function use(input: 'keyboard' | 'pointer'): void {
  if (last !== input) {
    last = input;
    quietRing(deepFocused());
  }
  if (document.documentElement.dataset.input !== input) document.documentElement.dataset.input = input;
}
use(last);

/** Whether the reader saw the focus ring on the target as they pressed the key now down. */
export function showedRing(target: Element): boolean {
  return target !== quietAtKeyPress && target.matches(':focus-visible');
}

/** Whether the reader walked to the target with Tab, or came back to the control they had walked to. */
export function focusedByKeyboard(target: EventTarget | null): boolean {
  return target !== null && target === keyboardFocused;
}

// Captured on the window, before any handler sees the event. Focus inside a
// shadow root is seen at its host, as keydown events are.
window.addEventListener(
  'keydown',
  (event) => {
    quietAtKeyPress = quiet;
    use('keyboard');
    tabbed = event.key === 'Tab';
    // Pressing the control that was tabbed to opens something: it is no longer a control the reader is walking along.
    if ((event.key === 'Enter' || event.key === ' ') && event.target === tabTarget) tabTarget = null;
  },
  true,
);
window.addEventListener(
  'pointerdown',
  () => {
    use('pointer');
    tabbed = false;
    tabTarget = null;
  },
  true,
);
window.addEventListener(
  'focusin',
  (event) => {
    quietRing(event.composedPath()[0] ?? event.target);
    if (last === 'keyboard' && tabbed) tabTarget = event.target;
    keyboardFocused = last === 'keyboard' && event.target === tabTarget ? event.target : null;
  },
  true,
);

/**
 * Whether the reader points with a mouse or trackpad (a pointer that hovers) rather than a finger: the words the app
 * uses for a press follow it ("Click a word" on a laptop, "Tap a word" on a phone; R16 T2).
 */
export function pointsWithMouse(): boolean {
  return mouseInUse.value;
}

/**
 * The one answer to "mouse or finger?" for every word, hint and key the app shows (design check H4, 17 Dec 2026: Help's
 * tips followed the last press while the rest followed the screen's main pointer, so one laptop screen said both "Tap"
 * and "Click"). At first, what the device's main pointer is; then whatever the reader last pressed with, so a touch
 * laptop says "Tap" after a tap and "Click" after a click. A signal, so what is on screen follows at once.
 */
const mouseInUse = signal(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
if (typeof window !== 'undefined') {
  // A pen is pressed as a mouse is (reader/gestures.ts: a pen's tap is a click, its hold opens the definition), and so is a
  // press of no named kind: only a finger says Tap.
  window.addEventListener('pointerdown', (event) => void (mouseInUse.value = event.pointerType !== 'touch'), true);
}

/** Whether the device has a touch screen (a phone, a tablet, a laptop with one): a finger's gestures apply. */
export function hasTouch(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(any-pointer: coarse)').matches;
}

/** Whether the device has a mouse or trackpad: the mouse's gestures apply. */
export function hasMouse(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(any-pointer: fine)').matches;
}

/** "Tap" or "Click", for the device in hand. */
export function pressWord(): 'Tap' | 'Click' {
  return pointsWithMouse() ? 'Click' : 'Tap';
}
