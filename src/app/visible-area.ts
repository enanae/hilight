/**
 * The part of the page the reader sees. A phone's keyboard, or a zoom, leaves less than the whole window, and Safari
 * may move what is left down the page. Everything that needs room on the screen asks here, so that nothing is placed
 * behind the keyboard (tests/visible-area.test.ts).
 */
/** The edges of an area, in px. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The area as the app counts it from its own top, clear of a notch or rounded corner at the sides (a phone on its side) as well. */
export function visibleArea(): Box {
  return clearOfSides(visibleAreaOf(window.visualViewport, window.innerWidth, window.innerHeight), safeSides());
}

/**
 * The same, in the coordinates of getBoundingClientRect, for what is placed beside another box on screen. When Safari
 * moves the whole page up for a field, those are counted from the part that is seen, while `offsetTop` still says how
 * far the page moved (iPhone simulator, 26 Dec 2026: page and offset both 337 px). The word panel stands in the app,
 * which moves along with the page, so visibleArea keeps the offset for it.
 */
export function visibleAreaOnScreen(): Box {
  const view = window.visualViewport;
  const left = view ? view.pageLeft - window.scrollX : 0;
  const top = view ? view.pageTop - window.scrollY : 0;
  return visibleAreaOf(view && { offsetLeft: left, offsetTop: top, width: view.width, height: view.height }, window.innerWidth, window.innerHeight);
}

/** The height that is left to see. */
export function visibleHeight(): number {
  const { top, bottom } = visibleArea();
  return bottom - top;
}

/** Calls `changed` whenever the window or the visible part of it changes; returns a function that stops. */
export function onVisibleAreaChange(changed: () => void): () => void {
  const view = window.visualViewport;
  window.addEventListener('resize', changed);
  view?.addEventListener('resize', changed);
  view?.addEventListener('scroll', changed);
  return () => {
    window.removeEventListener('resize', changed);
    view?.removeEventListener('resize', changed);
    view?.removeEventListener('scroll', changed);
  };
}

/** The area less what the screen's sides take. */
export function clearOfSides(area: Box, sides: { left: number; right: number }): Box {
  return { ...area, left: area.left + sides.left, right: area.right - sides.right };
}

let sides: { left: number; right: number } | null = null;

/**
 * What a notch or rounded corner takes at each side, as the body keeps clear of it (base.css, the safe-area insets).
 * Read once per window size: it changes only as the phone turns, and is not read again during a drag.
 */
function safeSides(): { left: number; right: number } {
  if (sides) return sides;
  const style = getComputedStyle(document.body);
  sides = { left: parseFloat(style.paddingLeft) || 0, right: parseFloat(style.paddingRight) || 0 };
  window.addEventListener('resize', () => (sides = null), { once: true });
  return sides;
}

/**
 * The visible area from the visual viewport. While iOS pulls the whole page down past its top (a drag on the sheet's
 * body that the sheet does not scroll), the offset goes below 0 and comes back when the finger lifts; the sheet must
 * not follow it, or it lifts off the bottom of the screen while the book's name drops (Ane, 4 Dec). An offset above 0
 * is real (a keyboard, a zoom; iOS may scroll the page itself then) and is followed as it is.
 */
export function visibleAreaOf(view: Pick<VisualViewport, 'offsetLeft' | 'offsetTop' | 'width' | 'height'> | null | undefined, innerWidth: number, innerHeight: number): Box {
  if (!view) return { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const left = Math.max(0, view.offsetLeft);
  const top = Math.max(0, view.offsetTop);
  return { left, top, right: left + view.width, bottom: top + view.height };
}
