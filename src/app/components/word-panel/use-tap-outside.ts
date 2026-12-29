import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import { endHandleAt } from '../../../phrases/end-handles';
import { notePressClosedPanel } from '../../press-closed-panel';
import { TAP_SLOP } from '../../../reader/long-press';

export interface TapOutside {
  /** The panel: presses and scrolls inside it are its own. */
  element: RefObject<HTMLElement | null>;
  /** The book's scroller under the word, if any. */
  scroller: () => HTMLElement | null;
  close: () => void;
  /** A scroll the panel made itself (see reveal), which is not the reader's. */
  ownScroll: (event: Event) => boolean;
  /** Once a frame while the page scrolls under the open panel. */
  onPageScroll: () => void;
}

/**
 * While the panel is open, a tap outside it closes it, and a scroll of the page outside it calls onPageScroll.
 * A press on a word leaves it open (the word-by-word mode moves on), and a finger that may be starting a scroll
 * or a drag of a word's end closes it only if it lifts where it came down. The handlers are the ones given when
 * the panel opened. The tap that closes it does not turn the page as well (press-closed-panel.ts).
 */
export function useTapOutside(open: boolean, { element, scroller, close, ownScroll, onPageScroll }: TapOutside): void {
  useEffect(() => {
    if (!open) return;
    const inside = (event: Event) => element.current !== null && event.composedPath().includes(element.current);
    const closeByPress = () => {
      notePressClosedPanel();
      close();
    };
    let pendingTap: { id: number; x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      if (inside(event)) return;
      const target = event.composedPath()[0];
      // A press on a word leaves the word-by-word mode on: a tap or a long press moves it there, Shift+click
      // extends the word or phrase to it, and a drag selects a phrase (gestures.ts, actions.ts). A handle on the
      // text moves an end of the word or the phrase (end-handles.ts).
      if (target instanceof Element && target.closest('.hl-word')) return;
      // A message's own button or × is about the message: Download in the offer of a voice closed the card with the
      // Listen that had asked for it (27 Dec 2026).
      if (target instanceof Element && target.closest('.toast-area')) return;
      // While the panel is edited, what lies over the page belongs to it.
      if (target instanceof Element && target.closest('.edit-panel-over')) return;
      // A press beside an end of the word's fill may be a drag of that end (end-handles.ts). Nothing is drawn there
      // since 7 Dec, so a press lifted where it came down is a tap beside the word, which closes the panel as any tap does.
      if (endHandleAt(event.clientX, event.clientY, event.pointerType)) {
        pendingTap = { id: event.pointerId, x: event.clientX, y: event.clientY };
        return;
      }
      // A finger on the page between words may be starting a scroll or a fling: the panel closes on a tap only, when
      // the finger lifts where it came down (bug check, 4 Dec: flings near the top of a book, which start on its title
      // or the space around it, closed the panel).
      const under = scroller();
      if (event.pointerType === 'touch' && under && event.composedPath().includes(under)) {
        pendingTap = { id: event.pointerId, x: event.clientX, y: event.clientY };
        return;
      }
      closeByPress();
    };
    const onPointerUp = (event: PointerEvent) => {
      const tap = pendingTap;
      pendingTap = null;
      if (tap && tap.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < TAP_SLOP) closeByPress();
    };
    const onPointerCancel = () => void (pendingTap = null);
    let frame = 0;
    const onScroll = (event: Event) => {
      if (ownScroll(event) || inside(event)) return;
      // A finger that scrolls the page is no tap.
      pendingTap = null;
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        onPageScroll();
      });
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerCancel, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);
}
