/**
 * The vocabulary panel's left edge, which a drag moves to make the panel
 * wider or narrower, wider than a phone (vocab-list.css hides it on one).
 * The width is kept for next time (panel-width.ts) and set as --hl-vocab-width
 * on the panel itself, where vocab-list.css reads it. Not on a parent: a
 * custom property is inherited, and set above the book it made the browser
 * work out the style of every word of the chapter again at each move of the
 * pointer (thread "Find why dragging feels laggy", 8 Dec 2026). While the edge
 * is dragged the page beside it does not rewrap: page-room.ts waits for the
 * release, which this edge tells it with PANEL_RESIZED. From the keyboard the edge is a separator:
 * Left widens, Right narrows, Home goes back to the panel's own width; so
 * does a double click.
 */
import type { JSX, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { clampWidth, KEY_STEP_PX, PANEL_RESIZED, PLACE_LIMITS_REM, readPanelWidth, RESIZING_CLASS, savePanelWidth, widthBounds } from '../panel-width';

const WIDTH_PROPERTY = '--hl-vocab-width';
/** What each arrow key does to the width: the panel sits at the right, so Left widens it. */
const KEY_STEPS: Readonly<Record<string, number>> = { ArrowLeft: KEY_STEP_PX, ArrowRight: -KEY_STEP_PX };

/**
 * Which way widens the column: +1 when it sits at the right (the pointer moving left widens it), -1 at the left, as in a
 * right-to-left book on a computer (rtl-columns.css), where its edge is the right one and moving right widens it.
 */
function widening(): 1 | -1 {
  return document.documentElement.dataset.bookDir === 'rtl' ? -1 : 1;
}

interface Props {
  /** The panel whose width the edge sets. */
  panel: RefObject<HTMLElement | null>;
  /**
   * Another place in the column on a computer (round E, Frame A): its width is kept under its own name and set on the
   * panel itself; its own width is the one its CSS gives it, and the narrowest unless PLACE_LIMITS_REM names the place. Without it, Vocabulary.
   */
  place?: string;
  /**
   * Set the kept width as this CSS property on the panel, as Vocabulary's, instead of as the place's own width:
   * Vocabulary with a word open beside its list (VT10), whose CSS lays out the list and the word from it.
   */
  property?: string;
}

export function PanelResizer({ panel, place, property }: Props): JSX.Element {
  const [width, setWidth] = useState<number | null>(() => readPanelWidth(place ?? null));
  const [dragging, setDragging] = useState(false);
  /** A place's own width, measured before any stored width is set on it. */
  const [own] = useState(() => ({ px: 0 }));

  // The stored width as a property read by the panel's CSS (Vocabulary) or as the place's own width; none leaves the panel its own.
  // Before the next key is heard, not after the page is drawn: each press of an arrow key starts from the panel's width.
  const asProperty = place === undefined || property !== undefined;
  useLayoutEffect(() => {
    if (!asProperty) {
      const box = panel.current;
      if (!box) return;
      if (!own.px) {
        box.style.removeProperty('width');
        own.px = box.getBoundingClientRect().width;
      }
      if (width === null) box.style.removeProperty('width');
      else box.style.setProperty('width', `${width}px`);
      return;
    }
    const box = panel.current;
    if (!box) return;
    const name = property ?? WIDTH_PROPERTY;
    if (width === null) box.style.removeProperty(name);
    else box.style.setProperty(name, `${width}px`);
  }, [panel, width]);

  // While dragging, the panel follows the pointer without its sliding transition, and nothing is selected on the way.
  useEffect(() => {
    panel.current?.classList.toggle('resizing', dragging);
    document.documentElement.classList.toggle(RESIZING_CLASS, dragging);
  }, [panel, dragging]);

  const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  // Vocabulary's own width is the panel's CSS min-width: wider by the desk's gaps where the place is a card on the desk
  // (laptop-layers.css).
  const cssMinPx = () => (panel.current ? parseFloat(getComputedStyle(panel.current).minWidth) || undefined : undefined);
  const ownPx = () => (!asProperty ? (own.px > 0 ? own.px : undefined) : place === undefined ? cssMinPx() : undefined);
  const bounds = () => widthBounds(window.innerWidth, remPx(), ownPx(), place === undefined ? undefined : PLACE_LIMITS_REM[place]);
  const shownWidth = () => panel.current?.getBoundingClientRect().width ?? bounds().min;

  const resizeTo = (next: number | null, keep: boolean, within = bounds()) => {
    const chosen = next === null ? null : clampWidth(next, within);
    setWidth(chosen);
    if (keep) savePanelWidth(chosen, place ?? null);
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture?.(event.pointerId);
    const startX = event.clientX;
    const startWidth = shownWidth();
    // Read once: the window and the text size do not change under a drag, and reading the root's style at each move
    // made the browser lay out the page before it could answer the pointer.
    const within = bounds();
    setDragging(true);
    const cover = coverWithResizeCursor();
    // At the right, moving the pointer left widens the panel; at the left, moving it right does.
    const way = widening();
    const move = (e: PointerEvent) => resizeTo(startWidth + way * (startX - e.clientX), false, within);
    const end = (e: PointerEvent) => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      setDragging(false);
      resizeTo(startWidth + way * (startX - e.clientX), true, within);
      cover.remove();
      // At once, not with the next render: the page measures its room as soon as it hears the drag is over.
      document.documentElement.classList.remove(RESIZING_CLASS);
      window.dispatchEvent(new Event(PANEL_RESIZED));
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key];
    if (step !== undefined) resizeTo(shownWidth() + widening() * step, true);
    else if (event.key === 'Home') resizeTo(null, true);
    else return;
    event.preventDefault();
  };

  const { min, max } = bounds();
  return (
    <div
      class="panel-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label="Panel width"
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      aria-valuenow={clampWidth(width ?? ownPx() ?? panel.current?.getBoundingClientRect().width ?? min, { min, max })}
      title="Drag to change the panel's width. Double-click to set it back to its usual width."
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDblClick={() => resizeTo(null, true)}
    />
  );
}

/**
 * A sheet over the whole window, with the edge's cursor, while the edge is dragged: the cursor stays the edge's wherever
 * the pointer goes. Not a cursor set on the root: the cursor is inherited, and changing it there made Safari work out
 * the style of every word of the book at the press and again at the release, about 80 ms each (thread "Find why
 * dragging feels laggy", 8 Dec 2026). The pointer stays captured by the edge, so the sheet takes none of its events.
 */
function coverWithResizeCursor(): HTMLElement {
  const cover = document.createElement('div');
  cover.className = 'resize-cover';
  cover.setAttribute('aria-hidden', 'true');
  document.body.append(cover);
  return cover;
}
