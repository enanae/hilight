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
 * The same input is written on <html> as data-input ("keyboard" or "pointer"), so that the focus ring shows only
 * after a key press (round B, S3: a ring on Close after a tap read as "this is the main one"). See style.css.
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

function use(input: 'keyboard' | 'pointer'): void {
  last = input;
  if (document.documentElement.dataset.input !== input) document.documentElement.dataset.input = input;
}
use(last);

/** Whether the reader walked to the target with Tab, or came back to the control they had walked to. */
export function focusedByKeyboard(target: EventTarget | null): boolean {
  return target !== null && target === keyboardFocused;
}

// Captured on the window, before any handler sees the event. Focus inside a
// shadow root is seen at its host, as keydown events are.
window.addEventListener(
  'keydown',
  (event) => {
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
  return typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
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
