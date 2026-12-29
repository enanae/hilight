import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

/**
 * Marks a scrolling part while there is more of it out of sight, for a cue at that edge (a hairline over the controls of
 * the word panel, a fade on a Sort card): the class hl-popup-body-more while more is below, hl-popup-body-more-above
 * while more is above. `onResized` runs whenever the part or one of its children changes size.
 */
export function useMoreBelow(body: RefObject<HTMLElement | null>, onResized: () => void = () => {}): void {
  useLayoutEffect(() => {
    const inner = body.current;
    if (!inner) return;
    const mark = () => {
      inner.classList.toggle('hl-popup-body-more', inner.scrollTop + inner.clientHeight < inner.scrollHeight - 2);
      inner.classList.toggle('hl-popup-body-more-above', inner.scrollTop > 2);
    };
    const resized = () => {
      mark();
      onResized();
    };
    inner.addEventListener('scroll', mark, { passive: true });
    // The observer's first call, after the frame's layout, marks it: read here, the sizes would force a layout of the
    // whole page at every render (a drag of the sheet renders at every move).
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resized) : null;
    if (!observer) mark();
    observer?.observe(inner);
    for (const child of inner.children) observer?.observe(child);
    return () => {
      inner.removeEventListener('scroll', mark);
      observer?.disconnect();
    };
  });
}
