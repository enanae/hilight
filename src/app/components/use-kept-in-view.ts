import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import { scrollWithin } from '../scroll-within';

/** Whether an element lies wholly between the top and bottom of the box that scrolls it. */
function wholeInView(box: HTMLElement, element: Element): boolean {
  const inner = element.getBoundingClientRect();
  const outer = box.getBoundingClientRect();
  return inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
}

/**
 * Keeps the entry matching `selector` in view when its list changes size: on a phone turned on its side with Contents
 * open, the chapter the reader is in went out below the list's new edge (24 Dec 2026). A reader who had scrolled the
 * entry out of view before the turn is left where they were.
 */
export function useKeptInView(list: RefObject<HTMLElement | null>, selector: string, on: boolean): void {
  useEffect(() => {
    const box = list.current;
    if (!on || !box || typeof ResizeObserver === 'undefined') return;
    const entry = () => box.querySelector(selector);
    let inView = false;
    const note = () => {
      const now = entry();
      inView = now !== null && wholeInView(box, now);
    };
    const onResize = () => {
      const now = entry();
      if (inView && now && !wholeInView(box, now)) scrollWithin(box, now, { centre: true });
      note();
    };
    const sizes = new ResizeObserver(onResize);
    sizes.observe(box);
    box.addEventListener('scroll', note, { passive: true });
    return () => {
      sizes.disconnect();
      box.removeEventListener('scroll', note);
    };
  }, [on]);
}
