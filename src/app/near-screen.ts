/**
 * Whether an element is near the screen: within NEAR_SCREENS screens of what is shown, in any direction. Work whose
 * result is seen only there (the chapter end counting the words still unmarked) waits until then, so that its cost
 * follows what the reader can see, not the size of the chapter (thread "Remove lag from Next and Previous word",
 * 23 Dec 2026: each definition that came while the reader pressed Next word counted all 80,000 words of the chapter
 * again for the chapter end, out of sight below).
 */
import { signal, type ReadonlySignal } from '@preact/signals';

/** How many screens away still counts as near. */
export const NEAR_SCREENS = 2;

const near = new WeakMap<Element, ReadonlySignal<boolean>>();

/**
 * True while `element` is within NEAR_SCREENS screens of the screen. Watched from the first call on, for as long as the
 * element lives. Without IntersectionObserver it is always near, so that nothing waits for ever.
 */
export function nearScreen(element: Element): ReadonlySignal<boolean> {
  const known = near.get(element);
  if (known) return known;
  const isNear = signal(typeof IntersectionObserver === 'undefined');
  near.set(element, isNear);
  if (typeof IntersectionObserver !== 'undefined') {
    const margin = `${NEAR_SCREENS * 100}%`;
    new IntersectionObserver((entries) => {
      isNear.value = entries[entries.length - 1]!.isIntersecting;
    }, { rootMargin: `${margin} ${margin} ${margin} ${margin}` }).observe(element);
  }
  return isNear;
}
