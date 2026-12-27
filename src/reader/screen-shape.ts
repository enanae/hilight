/** Changes of shape that vertical text's pages follow (stories VR7, VR11): the reading screen's, and of what stands after the text. */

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

/**
 * Call `onChanged` whenever `element` changes its width. A chapter's end is drawn after the text: the pages cut before
 * that showed part of it at the last page's left edge (27 Dec 2026). Returns a function that stops watching.
 */
export function watchWidth(element: HTMLElement, onChanged: () => void): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  let width = element.offsetWidth;
  const resized = new ResizeObserver(() => {
    if (element.offsetWidth === width) return;
    width = element.offsetWidth;
    onChanged();
  });
  resized.observe(element);
  return () => resized.disconnect();
}
