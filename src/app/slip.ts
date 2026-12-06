/**
 * The slip (round 6, story Q10): the one place on the reading page for news, a card over the page just above the
 * footline. A tip shows there, or else a toast; a toast waits while a tip is showing. A tip, which is about the page,
 * steps aside while a panel, the desk, the shelf or the Text sheet lies over it. A toast says what an action just did,
 * often an action in a panel (a backup), so it stays over a panel, and waits only while the desk, the shelf or the
 * Text sheet takes the slip's place; an error never waits.
 */
import { computed, signal } from '@preact/signals';
import { bookAsReadOpen, deskOpen, homeScreenHowOpen, shelfOpen, textSheetOpen } from './light-surfaces';
import { openFailure } from './open-failure';
import { panel } from './state';
import { whatChangedDue } from './what-changed';

/** A tip is in the slip now (set by TipLine.tsx). */
export const tipInSlip = signal(false);

/**
 * Whether the slip saying what was assumed on opening a book is offered (actions.ts): the first tip waits for it,
 * since the two share the slip's place and the tip pushed it out within seconds, before Change could be reached (R17).
 */
export const assumedSlipShown = signal(false);

/**
 * Something takes the slip's place above the footline (the What changed card waits for a book, then lies there), or a
 * file that did not open takes the page's place, with its buttons where the slip would lie.
 */
const slipCovered = computed(
  () => deskOpen.value || shelfOpen.value || textSheetOpen.value || bookAsReadOpen.value || homeScreenHowOpen.value || whatChangedDue.value || openFailure.value !== null,
);

/** Something lies over the page: a tip steps aside. */
export const slipAside = computed(() => panel.value !== null || slipCovered.value);

/** A toast that is not an error waits. */
export const toastsAside = slipCovered;

/**
 * How far the slip (a tip or a toast) covers the bottom of the page's scroller now, in px; 0 when nothing is there,
 * and in vertical text, whose page turns run sideways (story RT10: a page turn then keeps the covered lines).
 */
export function slipCover(scroller: HTMLElement): number {
  if (scroller.dataset.writing?.startsWith('vertical')) return 0;
  const area = scroller.getBoundingClientRect();
  let top = area.bottom;
  for (const slip of document.querySelectorAll('.slip')) {
    const r = slip.getBoundingClientRect();
    if (r.height > 0 && r.top < area.bottom && r.bottom > area.top && r.left < area.right && r.right > area.left) top = Math.min(top, r.top);
  }
  return Math.max(0, area.bottom - top);
}
