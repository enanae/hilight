/**
 * Two quick taps are two presses on an iPhone or iPad, and never Safari's own double tap, which enlarges the page
 * 1.6 times and leaves it so, also when it is loaded again. `touch-action: manipulation` (base.css) is meant to stop
 * that, but in the simulator (iOS 26.2, 27 Dec 2026) Safari enlarged the page all the same, about every second time,
 * on Next word, a level, Listen and the button of an empty page; and it gave the button one press instead of two. So the
 * second tap is taken here, for every screen at once: Safari makes nothing more of a touch whose end is prevented.
 *
 * A text field keeps the double tap, which selects a word there. Two fingers still enlarge the page.
 */
import { currentPlace } from '../home-screen';
import { CONTROL, justAppearedUnderLastPress } from './press-guard';

/** The longest from the end of one tap to the end of the next for the two to be one double tap to Safari. */
export const QUICK_MS = 350;
/** How far apart the two taps may be. */
const NEAR_PX = 40;
/** A finger that moves further than this, or stays longer than QUICK_MS, does not tap. */
const STILL_PX = 10;

const FIELD = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"]), textarea, select, [contenteditable]:not([contenteditable="false"])';

interface Tap {
  at: number;
  x: number;
  y: number;
}

/** Where the finger went down, when it is alone on the screen. */
let down: Tap | null = null;
/** The end of the last tap. */
let last: Tap | null = null;

const tapOf = ({ timeStamp }: TouchEvent, { clientX, clientY }: Touch): Tap => ({ at: timeStamp, x: clientX, y: clientY });
const within = (a: Tap, b: Tap, px: number): boolean => b.at - a.at < QUICK_MS && Math.hypot(b.x - a.x, b.y - a.y) < px;

function onTouchStart(event: TouchEvent): void {
  const touch = event.touches[0];
  down = event.touches.length === 1 && touch ? tapOf(event, touch) : null;
}

function onTouchEnd(event: TouchEvent): void {
  const touch = event.changedTouches[0];
  const up = touch && tapOf(event, touch);
  const tapped = up !== undefined && down !== null && event.touches.length === 0 && within(down, up, STILL_PX);
  const second = tapped && last !== null && within(last, up, NEAR_PX);
  down = null;
  last = tapped ? up : null;
  if (second) takeAsPress(event, up);
}

/** The element of the page under the event, also inside a shadow root, as the book's text is. */
const touchedBy = (event: Event): Element | null => event.composedPath().find((node): node is Element => node instanceof Element) ?? null;

function takeAsPress(event: TouchEvent, { x, y, at }: Tap): void {
  const target = touchedBy(event);
  // A listener that has prevented it already has done something else with the touch.
  if (!target || event.defaultPrevented || !event.cancelable || target.closest(FIELD)) return;
  event.preventDefault();
  if (justAppearedUnderLastPress(x, y, target.closest(CONTROL), at)) return;
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: x, clientY: y }));
}

/** Start taking quick second taps; called once when the app starts. Elsewhere browsers follow `touch-action`. */
export function takeQuickTaps(): void {
  if (currentPlace() === 'elsewhere') return;
  document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  document.addEventListener('touchend', onTouchEnd, { passive: false });
}
