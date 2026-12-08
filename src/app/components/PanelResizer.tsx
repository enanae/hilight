/**
 * The vocabulary panel's left edge, which a drag moves to make the panel
 * wider or narrower, wider than a phone (vocab-panel.css hides it on one).
 * The width is kept for next time (panel-width.ts) and set as --hl-vocab-width
 * on the panel's parent, where both the panel and, from 1100 px, the book's
 * margin read it (style.css). From the keyboard the edge is a separator:
 * Left widens, Right narrows, Home goes back to the panel's own width; so
 * does a double click.
 */
import type { JSX, RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { clampWidth, KEY_STEP_PX, PLACE_LIMITS_REM, readPanelWidth, savePanelWidth, widthBounds } from '../panel-width';

const WIDTH_PROPERTY = '--hl-vocab-width';
/** What each arrow key does to the width: the panel sits at the right, so Left widens it. */
const KEY_STEPS: Readonly<Record<string, number>> = { ArrowLeft: KEY_STEP_PX, ArrowRight: -KEY_STEP_PX };

interface Props {
  /** The panel whose width the edge sets. */
  panel: RefObject<HTMLElement | null>;
  /**
   * Another place in the column on a computer (round E, Frame A): its width is kept under its own name and set on the
   * panel itself; its own width is the one its CSS gives it, and the narrowest unless PLACE_LIMITS_REM names the place. Without it, Vocabulary.
   */
  place?: string;
  /**
   * Set the kept width as this CSS property on the panel's parent, as Vocabulary's, instead of as the place's own width:
   * Vocabulary with a word open beside its list (VT10), whose CSS lays out the list and the word from it.
   */
  property?: string;
}

export function PanelResizer({ panel, place, property }: Props): JSX.Element {
  const [width, setWidth] = useState<number | null>(() => readPanelWidth(place ?? null));
  const [dragging, setDragging] = useState(false);
  /** A place's own width, measured before any stored width is set on it. */
  const [own] = useState(() => ({ px: 0 }));

  // The stored width on the parent (Vocabulary) or on the place itself; none leaves the panel its own.
  const onParent = place === undefined || property !== undefined;
  useEffect(() => {
    if (!onParent) {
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
    const parent = panel.current?.parentElement;
    if (!parent) return;
    const name = property ?? WIDTH_PROPERTY;
    if (width === null) parent.style.removeProperty(name);
    else parent.style.setProperty(name, `${width}px`);
  }, [panel, width]);

  // While dragging, the panel follows the pointer without its sliding transition, and nothing is selected on the way.
  useEffect(() => {
    panel.current?.classList.toggle('resizing', dragging);
    document.documentElement.classList.toggle('resizing-panel', dragging);
  }, [panel, dragging]);

  const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const ownPx = () => (!onParent && own.px > 0 ? own.px : undefined);
  const bounds = () => widthBounds(window.innerWidth, remPx(), ownPx(), place === undefined ? undefined : PLACE_LIMITS_REM[place]);
  const shownWidth = () => panel.current?.getBoundingClientRect().width ?? bounds().min;

  const resizeTo = (next: number | null, keep: boolean) => {
    const chosen = next === null ? null : clampWidth(next, bounds());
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
    setDragging(true);
    // The panel sits at the right: moving the pointer left widens it.
    const move = (e: PointerEvent) => resizeTo(startWidth + (startX - e.clientX), false);
    const end = (e: PointerEvent) => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      setDragging(false);
      resizeTo(startWidth + (startX - e.clientX), true);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key];
    if (step !== undefined) resizeTo(shownWidth() + step, true);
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
      title="Drag to change the panel's width. Double-click for its usual width."
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDblClick={() => resizeTo(null, true)}
    />
  );
}
