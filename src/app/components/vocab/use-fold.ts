/**
 * Wherever Vocabulary's bars sit above its list (a phone held upright, a computer; not a short window), its title row (the title and Words / Phrases) sticks at the top of the list, and the
 * search field, the share line and the order row scroll away under it with the list (story VT17). Once the search
 * field has gone under the title row, the title fades out and Search and Choose fade in where it was. Nothing changes height and
 * nothing moves sideways, so the list never jumps under the finger: the button's opacity follows the scroll position,
 * set straight on the element on each scroll, with no redraw of the panel.
 */
import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

/** Over how many pixels of scrolling the button fades in. */
const FADE_PX = 24;

/** The button's opacity: 0 while the search field shows below the title row, 1 once it has gone under it. */
export function compactOpacity(scrollTop: number, fieldBottom: number, rowHeight: number): number {
  const from = fieldBottom - rowHeight - FADE_PX;
  return Math.min(1, Math.max(0, (scrollTop - from) / FADE_PX));
}

export function useCompactBar(scroller: RefObject<HTMLElement | null>, button: RefObject<HTMLElement | null>, enabled: boolean): void {
  useLayoutEffect(() => {
    const list = scroller.current;
    const shortcut = button.current;
    if (!list || !shortcut || !enabled) return;
    let shown = -1;
    const update = () => {
      const field = list.querySelector<HTMLElement>('.vt-search-row');
      const row = list.querySelector<HTMLElement>('.vocab-header');
      const opacity = field && row ? compactOpacity(list.scrollTop, field.offsetTop + field.offsetHeight, row.offsetHeight) : 0;
      if (opacity === shown) return;
      shown = opacity;
      shortcut.style.opacity = String(opacity);
      shortcut.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      // The title gives way to the buttons over the same stretch of scrolling (they take its place in the row).
      row?.style.setProperty('--vt-compact', String(opacity));
    };
    update();
    list.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(list);
    return () => {
      list.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, [scroller, button, enabled]);
}
