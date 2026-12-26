/**
 * A control shows its pressed look (native-touch.css) at the moment the finger lands on it.
 *
 * Safari on an iPhone draws :active at once, but only where a touchstart listener is waiting above the control: one
 * passive listener on the document is enough. Chrome on Android holds :active back for about 0.1 s, in case the
 * finger is about to scroll, so a quick tap showed nothing until the finger was lifted (films of the eight most used
 * actions, 25 Dec 2026). There the control wears `under-finger` from the touch on, and every :active rule names that
 * class too. The cells of a level row are left out: `held` follows the finger from cell to cell there
 * (level-row-slide.ts). A finger that turns out to scroll cancels its press, which takes the class off, as on an iPhone.
 */
const CONTROL = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], summary, label';
const FOLLOWED_ELSEWHERE = '[data-slides]';
const UNDER_FINGER = 'under-finger';

let marked: Element | null = null;

export function startPressFeedback(): void {
  document.addEventListener('touchstart', ignore, { passive: true });
  document.addEventListener('pointerdown', mark, { capture: true, passive: true });
  document.addEventListener('pointerup', unmark, { capture: true, passive: true });
  document.addEventListener('pointercancel', unmark, { capture: true, passive: true });
}

function mark(event: PointerEvent): void {
  unmark();
  if (event.pointerType === 'mouse' || !event.isPrimary) return;
  // The book's own buttons are in its shadow root: there the event's target is the book, and its path has the button.
  const touched = event.composedPath()[0];
  const control = touched instanceof Element ? touched.closest(CONTROL) : null;
  if (control?.matches(FOLLOWED_ELSEWHERE)) return;
  marked = control;
  marked?.classList.add(UNDER_FINGER);
}

function unmark(): void {
  marked?.classList.remove(UNDER_FINGER);
  marked = null;
}

function ignore(): void {}
