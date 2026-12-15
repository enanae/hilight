import { keptInPlaceWithin } from './keep-under-finger';

/**
 * Bring an element into view by scrolling one box only, unless a button just pressed in that box is being kept under
 * the finger (keep-under-finger.ts): the pressed button's place comes first. scrollIntoView also scrolls every box around that can
 * scroll, the document among them: in Safari on a phone, while Contents was still rising, that pushed the whole
 * reading screen up (the book's name gone, a blank band where the footline was). `centre` puts the element in the
 * box's middle; otherwise the box scrolls only as far as it needs to.
 */
export function scrollWithin(box: HTMLElement, element: Element, { centre = false }: { centre?: boolean } = {}): void {
  if (keptInPlaceWithin(box)) return;
  const inner = element.getBoundingClientRect();
  const outer = box.getBoundingClientRect();
  // In the middle of the box, with what comes before it above and what comes after below (Contents' chapter you are in).
  if (centre) box.scrollTop += inner.top + inner.height / 2 - (outer.top + outer.height / 2);
  else if (inner.top < outer.top) box.scrollTop -= outer.top - inner.top;
  else if (inner.bottom > outer.bottom) box.scrollTop += Math.min(inner.bottom - outer.bottom, inner.top - outer.top);
}
