import { useLayoutEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import { lastInput } from '../../input-modality';
import { GAP, roomBetweenBars, visibleArea, END_DOT_ROOM_PX, type SheetPlacement } from '../popup-place';

/**
 * A laptop card under its word, opened with a pointer before its definition arrived, keeps its levels where they were
 * drawn: as the answer grows the card, the book scrolls up by as much, so that the word, its sentence and the card move
 * up together and the card's foot stays under the pointer (Ane's rule: a control never moves under the pointer). Full
 * browser run, 21 Dec 2026: the levels moved 28 px down as the answer and the verb form's line arrived.
 */
export function useFootKeptAsTheAnswerArrives({ element, surface, placement, answerPending, liveRect, liveScroller, place }: {
  element: RefObject<HTMLDivElement | null>;
  surface: { anchor: DOMRect; vertical?: boolean } | null;
  placement: SheetPlacement | null;
  answerPending: boolean;
  liveRect: () => DOMRect | null;
  liveScroller: () => HTMLElement | null;
  place: () => void;
}): void {
  const footHeld = useRef<{ anchor: DOMRect; bottom: number } | null>(null);
  useLayoutEffect(() => {
    const el = element.current;
    if (!surface || !el || !placement || placement.sheet || surface.vertical) return;
    const held = footHeld.current;
    if (held?.anchor !== surface.anchor) {
      footHeld.current = null;
      // Only once drawn where this word's placement put it, under the word. Until then the card stands where the last
      // word's did, and measured there the page scrolled by the distance between the two (24 Dec 2026).
      if (answerPending && lastInput() === 'pointer' && 'top' in placement && placement.madeFor === surface.anchor) {
        footHeld.current = { anchor: surface.anchor, bottom: el.getBoundingClientRect().bottom };
      }
      return;
    }
    if (answerPending) return;
    // Once, as the answer is drawn: after that the card follows its word as the reader scrolls.
    footHeld.current = { anchor: surface.anchor, bottom: Number.POSITIVE_INFINITY };
    const grown = el.getBoundingClientRect().bottom - held.bottom;
    const word = liveRect();
    const scroller = liveScroller();
    if (!(grown >= 1) || !word || !scroller) return;
    const room = roomBetweenBars(visibleArea());
    const shift = Math.floor(Math.min(grown, word.top - (room.top + GAP + END_DOT_ROOM_PX), scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop));
    if (shift < 1) return;
    scroller.scrollBy({ top: shift, behavior: 'auto' });
    place();
  });
}
