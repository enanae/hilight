/** Keeps the word of the open panel in view: the book is scrolled, by the least that shows it. */
import { scrollBySmoothly } from '../../../motion';
import { pressedExpressionRect } from '../../pressed-word';
import { cardBeside } from '../../side-panel';
import { asSheet, END_DOT_ROOM_PX, GAP, placeSheet, revealScroll, roomBetweenBars, visibleArea } from '../popup-place';
import type { OpenPanel } from './open-panel';

/**
 * On a phone, scroll the word into the visible part above the sheet, if the sheet would cover it. `placeAgain` places
 * the sheet once the scroll has ended.
 */
export function revealWord(panel: OpenPanel, placeAgain: () => void): void {
  const { surface, popup, element, lowShown, sheetHeight, memory, liveRect, liveScroller } = panel;
  if (surface && cardBeside.value) return revealPinned(panel);
  // A card leaves the page where it is: nothing to measure, so the page is not laid out early for it.
  if (!surface || !asSheet()) return;
  const scroller = liveScroller();
  const word = liveRect();
  if (!scroller || !word) return;
  const area = visibleArea();
  // Columns of vertical text do not scroll up: the foot margin keeps the low sheet clear of them (VR1), and a taller
  // sheet stops below the word (placeSheet).
  if (surface.vertical) return;
  const room = roomBetweenBars(area);
  // The sheet's real height (story RT1): as drawn for this word, else its usual share until it is drawn. Once drawn,
  // and whenever it grows (the entry arrives), this runs again and scrolls by the extra height only if the word would
  // then be hidden.
  const drawn = memory.drawnFor.current === surface.anchor ? element.current?.getBoundingClientRect() : undefined;
  // The low sheet's height as last drawn (LP1); until it has been drawn once, it is placed clear once drawn.
  const guess = lowShown ? memory.lowHeight.current : placeSheet(room, area).maxHeight;
  if (!drawn && guess <= 0) return;
  // The message line just above the sheet ("fin: Known", Undo) covers the page too: the word is kept clear of it.
  // In the Fix step its own height counts, which the sheet may not be drawn at yet (it grows for its body's lines).
  // A view grown past the stop under the word's line covers the word on purpose: the word is kept clear of the stop only.
  const kept = memory.pageFor.current;
  const page = sheetHeight === 'large' && kept?.anchor === surface.anchor ? room.bottom - (kept.tab === 'fix' || kept.tab === null ? kept.height : Math.min(kept.height, kept.stop)) : Infinity;
  const sheetTop = Math.min(page, drawn ? drawn.top : room.bottom - guess) - messageLineHeight(element.current);
  // The start dot stands above the word's line (end-handles.ts): it is kept clear of the book's bar too (walk of 6 Dec).
  const wanted = revealScroll(popup ? wordOrExpression(word, room.top + END_DOT_ROOM_PX, sheetTop) : word, { ...room, top: room.top + END_DOT_ROOM_PX }, sheetTop);
  if (wanted === 0) return;
  const delta = Math.max(-scroller.scrollTop, Math.min(wanted, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop));
  if (Math.abs(delta) < 1) return;
  memory.ownScroll.current = scroller;
  memory.stopScrolling.current();
  let stop = () => {};
  // The reader's own wheel or finger takes over from the scroll.
  const cancel = () => {
    stop();
    for (const name of ['wheel', 'touchstart'] as const) scroller.removeEventListener(name, done);
  };
  const done = () => {
    cancel();
    if (memory.ownScroll.current !== scroller) return;
    memory.ownScroll.current = null;
    placeAgain();
  };
  for (const name of ['wheel', 'touchstart'] as const) scroller.addEventListener(name, done, { passive: true });
  memory.stopScrolling.current = cancel;
  // Smoothly, so that the reader sees the text move up out from under the panel, or on to the next word, and where
  // it went (Ane, 10 Dec). It starts in the next frame and moves most at first, so stepping still answers at once.
  stop = scrollBySmoothly(scroller, delta, done);
}

/** What the sheet keeps clear: the whole expression the word is read inside, when it fits between `top` and the sheet; else the word. */
function wordOrExpression(word: DOMRect, top: number, sheetTop: number): DOMRect {
  const whole = pressedExpressionRect();
  return whole !== null && whole.bottom - whole.top + 2 * GAP <= sheetTop - top ? whole : word;
}

/** The height of the message line standing on the sheet's top edge, 0 when there is none. */
function messageLineHeight(panel: HTMLElement | null): number {
  return panel?.querySelector<HTMLElement>(':scope > .panel-message-line')?.getBoundingClientRect().height ?? 0;
}

/** Beside a pinned card the word is never under it: only a word above or below the room is scrolled into it. */
function revealPinned({ memory, liveRect, liveScroller }: OpenPanel): void {
  const scroller = liveScroller();
  const word = liveRect();
  if (!scroller || !word) return;
  const room = roomBetweenBars(visibleArea());
  if (word.top >= room.top + END_DOT_ROOM_PX && word.bottom <= room.bottom) return;
  memory.ownScroll.current = scroller;
  memory.stopScrolling.current();
  // Smoothly, as the phone's book moves for its sheet (revealWord).
  memory.stopScrolling.current = scrollBySmoothly(scroller, word.top + word.height / 2 - (room.top + room.bottom) / 2, () => {
    if (memory.ownScroll.current === scroller) memory.ownScroll.current = null;
  });
}
