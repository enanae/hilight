/** Changes to the reading screen's shape that vertical text's pages follow (stories VR7, VR11). */

import { PHONE_WIDTH } from '../screen-size';

/** The screens on which vertical text turns whole pages (story VR7): phones, as the foot margin (reader-area.css). */
export const PAGED_SCREEN = PHONE_WIDTH; // as PAGED_SCREEN in app/vertical-foot.ts

/** Whether the screen is wide enough for two pages side by side (not a paged screen). */
export function showsSpread(): boolean {
  return !(typeof matchMedia === 'function' && matchMedia(PAGED_SCREEN).matches);
}

/**
 * Call `onPagedChange` when the screen turns paged or not (a phone turned on its side, or a window made wider, shows two
 * pages side by side; narrower, one), and `onResized` whenever the scroller changes size, as when the reading screen
 * shows again after being hidden. Returns a function that stops watching.
 */
export function watchScreenShape(scroller: HTMLElement, onPagedChange: () => void, onResized: () => void): () => void {
  const pagedScreen = typeof matchMedia === 'function' ? matchMedia(PAGED_SCREEN) : null;
  pagedScreen?.addEventListener?.('change', onPagedChange);
  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResized);
  resized?.observe(scroller);
  return () => {
    pagedScreen?.removeEventListener?.('change', onPagedChange);
    resized?.disconnect();
  };
}
