/**
 * A tap on a place's title row takes its content back to the top, as a tap on the status bar does on an iPhone
 * (motion round 11, study 2B, 9 Dec; style guide 2.13). The list glides up, or is there at once with reduced motion.
 * Buttons in the title row (Close, Back, the tabs, ⋯) keep their own job: only a tap on the row itself, or on the title,
 * goes to the top. Nothing in the row moves, so whatever the finger is on stays under it (style guide 2.1).
 */
import { smoothScroll } from '../reader/axis';

const PLACE = 'dialog, [role="dialog"], .hl-popup, .frame';
const TITLE_ROW = '.frame-head';
const OWN_JOB = 'button, a, input, select, textarea, label, [role="button"], [role="tab"], [role="menu"], [contenteditable]';

function scrolls(el: Element): boolean {
  if (el.scrollTop <= 0 || el.scrollHeight <= el.clientHeight) return false;
  const overflow = getComputedStyle(el).overflowY;
  return overflow === 'auto' || overflow === 'scroll';
}

/** The parts of `place` that are scrolled down: those that hold the title row, and those beside or under it. */
export function scrolledParts(place: Element): Element[] {
  return [place, ...place.querySelectorAll('*')].filter((el) => el.closest(PLACE) === place && scrolls(el));
}

/** Takes the place that holds `row` back to its top. Returns whether anything moved. */
export function backToTop(row: Element): boolean {
  const place = row.closest(PLACE);
  if (!place) return false;
  const parts = scrolledParts(place);
  for (const part of parts) part.scrollTo({ top: 0, behavior: smoothScroll() });
  return parts.length > 0;
}

/** Starts listening; returns a function that stops. */
export function titleTapGoesToTop(doc: Document = document): () => void {
  const onClick = (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element) || target.closest(OWN_JOB)) return;
    const row = target.closest(TITLE_ROW);
    if (row) backToTop(row);
  };
  doc.addEventListener('click', onClick);
  return () => doc.removeEventListener('click', onClick);
}
