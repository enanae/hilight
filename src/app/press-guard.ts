/**
 * A control that has just appeared under the reader's last press does not take a press for a moment (lay-2, product
 * owner, 17 Dec 2026). A press often opens something in place: at a chapter's end, "Show your words and what’s next"
 * goes and what it opens fills its spot, so on a 375 × 812 phone the backup reminder's "Not now" came to sit exactly
 * where the finger was, and a double tap dismissed the reminder that keeps the reader's words safe. Layouts move for
 * good reasons, so the rule is kept here, for every screen at once, rather than by moving each button.
 *
 * For PRESS_GUARD_MS after a press, a new press inside the spot of that press (the pressed control's box, or a few
 * pixels around the point when it was not on a control, or the control has no box) whose control is another one than the one pressed is
 * dropped whole: its pointerdown, pointerup and click. The same control pressed twice still takes both presses
 * (Go on, a stepper), whatever it says by then; so a button drawn in another's place to do something else needs a `key`
 * of its own, or it is the same element to the page and to this guard. Only presses with a pointer: a key press has no place.
 *
 * Nor does the book take a press while its card slides (page-card.ts, book-card.ts): the word under the finger as it came
 * down is another one than the word there as it lifts, or the one the reader aimed at. A finger can scroll it meanwhile.
 *
 * A press counts from when the finger made it, not from when the page came to it: on a slow phone the second tap of a
 * double tap waits while the first one's answer is drawn, and would else seem to come after the moment is over.
 */

/** How long a control that has just appeared under the last press, or a button that deletes, waits before it takes a press, ms. */
export const PRESS_GUARD_MS = 400;
/** Around a press that was not on a control, the spot is this many px in each direction (a finger's wobble). */
const POINT_SLACK_PX = 8;
/** Around a pressed control's box, the spot is this much larger. */
const BOX_SLACK_PX = 2;

const CONTROL = 'button, [role="button"], [role="radio"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [role="link"], a[href], label, input, select, summary';

/** What slides of the reading screen: the book's card, and with it the last row when it slides over the start page. */
const SLIDING_BOOK = '.reader-area.card-moving > .reader-content-area, [data-book-card] .reader-area > .footline';

interface Press {
  at: number;
  control: Element | null;
  /** The spot, in the viewport's px. */
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The last press that was taken (its click came). */
let last: Press | null = null;
/** The pointerdown of the press under way, until its click. */
let pending: Press | null = null;
/** The press under way is being dropped: its pointerup and click go too. */
let dropping = false;

/** The control the event is on: the first one on its path, through shadow roots (the book's text is in one). */
function controlOf(event: Event): Element | null {
  for (const node of event.composedPath()) {
    if (node instanceof Element && node.matches(CONTROL)) return node;
    if (node === document) break;
  }
  return null;
}

const onSlidingBook = (event: Event): boolean => event.composedPath().some((node) => node instanceof Element && node.matches(SLIDING_BOOK));

/** Whether two controls are the same one, also when the page drew it again as a new element. */
function sameControl(a: Element | null, b: Element | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.tagName !== b.tagName) return false;
  const label = (el: Element) => `${el.getAttribute('aria-label') ?? ''}|${el.textContent?.trim() ?? ''}`;
  // Not by class: a level button pressed changes its own (the level now set), and is still the same button.
  return label(a) === label(b);
}

function pressAt(event: PointerEvent): Press {
  const at = event.timeStamp;
  const control = controlOf(event);
  const box = control?.getBoundingClientRect();
  if (control && box && box.width > 0 && box.height > 0) {
    return { at, control, left: box.left - BOX_SLACK_PX, top: box.top - BOX_SLACK_PX, right: box.right + BOX_SLACK_PX, bottom: box.bottom + BOX_SLACK_PX };
  }
  const { clientX: x, clientY: y } = event;
  return { at, control, left: x - POINT_SLACK_PX, top: y - POINT_SLACK_PX, right: x + POINT_SLACK_PX, bottom: y + POINT_SLACK_PX };
}

/** Whether a press now at (x, y) on `control` lands on a control that has just appeared under the last press. */
export function justAppearedUnderLastPress(x: number, y: number, control: Element | null, now = performance.now()): boolean {
  if (!last || !control || now - last.at >= PRESS_GUARD_MS) return false;
  if (x < last.left || x > last.right || y < last.top || y > last.bottom) return false;
  return !sameControl(last.control, control);
}

function drop(event: Event): void {
  event.preventDefault();
  event.stopImmediatePropagation();
}

function onPointerDown(event: PointerEvent): void {
  dropping = false;
  if (!event.isPrimary) return;
  const press = pressAt(event);
  if (onSlidingBook(event) || justAppearedUnderLastPress(event.clientX, event.clientY, press.control, press.at)) {
    dropping = true;
    pending = null;
    drop(event);
    return;
  }
  pending = press;
}

function onPointerUp(event: PointerEvent): void {
  if (dropping && event.isPrimary) drop(event);
}

function onClick(event: MouseEvent): void {
  if (dropping) {
    dropping = false;
    drop(event);
    return;
  }
  // A click from a key (detail 0) or from the page itself has no place; a label's click on its input is not a new press.
  if (event.detail === 0 || !pending) return;
  // The press is taken from when its click comes: that is when what it opens starts to appear.
  last = { ...pending, at: performance.now() };
  pending = null;
}

/** Start the guard; called once when the app starts. */
export function guardPressesOnNewControls(): void {
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('click', onClick, true);
}

/** For tests: forget the last press. */
export function forgetLastPress(): void {
  last = null;
  pending = null;
  dropping = false;
}
