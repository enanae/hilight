/** The book scrolled by the word panel itself: to keep the word clear of it, or to make room for it to grow. */
import { scrollBySmoothly } from '../../../motion';
import type { PanelMemory } from './open-panel';

/**
 * Scrolls the book by `delta`, smoothly, so that the reader sees the text move and where it went (Ane, 10 Dec). It
 * starts in the next frame and moves most at first, so stepping still answers at once. The reader's own wheel or finger
 * takes over from it. `arrived` runs once it has ended, either way.
 */
export function scrollForPanel(memory: PanelMemory, scroller: HTMLElement, delta: number, arrived: () => void = () => {}): void {
  stopPanelScroll(memory);
  memory.ownScroll.current = scroller;
  let stop = () => {};
  const cancel = () => {
    stop();
    for (const name of ['wheel', 'touchstart'] as const) scroller.removeEventListener(name, done);
  };
  const done = () => {
    cancel();
    if (memory.ownScroll.current !== scroller) return;
    memory.ownScroll.current = null;
    arrived();
  };
  for (const name of ['wheel', 'touchstart'] as const) scroller.addEventListener(name, done, { passive: true });
  memory.stopScrolling.current = cancel;
  stop = scrollBySmoothly(scroller, delta, done);
}

/** Stops that scroll where it has got to. */
export function stopPanelScroll(memory: PanelMemory): void {
  memory.stopScrolling.current();
  memory.ownScroll.current = null;
}
