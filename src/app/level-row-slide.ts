/**
 * A finger held on a level row and slid along it (Ane, 11 Dec, her first Sort): the name bubble and the press tint
 * follow the finger from cell to cell, as on an iPhone's keyboard or segmented control, so that holding one level and
 * sliding reads every level's name. Letting go on a level picks it, as letting go of a held cell always did; letting
 * go off the row, or on a cell that has no level (Ignore), picks nothing.
 *
 * The cell under the finger wears `held`, and the row `sliding` once the finger has left the cell it came down on:
 * from then the browser's own :active look stays on the first cell, so the CSS hides it there (level-band.css).
 * A finger that starts up or down is the page's scroll, as before, and one that drags the levels to another place on the
 * word panel picks none. Only a finger or a pen slides: a mouse points at
 * each cell, and its hover shows the name already.
 */
import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import { keepSwipeFromScrolling, sidewaysOrScroll } from '../sideways-swipe';
import { isGrasped } from './components/word-panel/own/dragged';

/** The cells that slide: the level buttons, with names on them or without. Ignore is no level and is not marked. */
const CELL = ':scope > button[data-slides]:not(:disabled)';
/** How far above or below the row, as a share of its height, the finger still holds a cell. */
const SLACK = 1;
/** A click this soon after a slide ended is the browser's own for the first cell, not the reader's choice. */
const CLICK_AFTER_SLIDE_MS = 400;

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Which of the cells (their boxes, in order) is under the point, or -1 when it is off the row. */
export function cellAt(boxes: readonly Box[], x: number, y: number): number {
  if (boxes.length === 0) return -1;
  const top = Math.min(...boxes.map((box) => box.top));
  const bottom = Math.max(...boxes.map((box) => box.bottom));
  const slack = (bottom - top) * SLACK;
  if (y < top - slack || y > bottom + slack) return -1;
  return boxes.findIndex((box) => x >= box.left && x < box.right);
}

/** Let a finger slide along `row`'s level cells. Returns the way to stop. */
export function followFinger(row: HTMLElement): () => void {
  let press: { id: number; x: number; y: number; first: HTMLElement; sliding: boolean } | null = null;
  let held: HTMLElement | null = null;
  let slideEnded = -Infinity;

  const cells = () => [...row.querySelectorAll<HTMLElement>(CELL)];
  const hold = (cell: HTMLElement | null) => {
    if (cell === held) return;
    held?.classList.remove('held');
    held = cell;
    held?.classList.add('held');
  };
  const end = () => {
    press = null;
    hold(null);
    row.classList.remove('sliding');
  };

  const down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    const first = (event.target as Element).closest<HTMLElement>('button');
    if (!first || !cells().includes(first)) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, first, sliding: false };
    hold(first);
  };
  const move = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id) return;
    if (isGrasped.value) return end();
    if (!press.sliding) {
      const kind = sidewaysOrScroll(event.clientX - press.x, event.clientY - press.y);
      if (kind === 'undecided') return;
      if (kind === 'scroll') {
        end();
        return;
      }
      press.sliding = true;
      row.classList.add('sliding');
      // A finger's press is captured by the cell it came down on: the row takes it, so that every move comes here.
      if (row.hasPointerCapture?.(event.pointerId) === false) row.setPointerCapture?.(event.pointerId);
    }
    const all = cells();
    const at = cellAt(
      all.map((cell) => cell.getBoundingClientRect()),
      event.clientX,
      event.clientY,
    );
    hold(all[at] ?? null);
  };
  const up = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id) return;
    const sliding = press.sliding && !isGrasped.value;
    const chosen = held;
    end();
    if (!sliding) return; // A tap or a hold that stayed on its cell: the browser's own click picks it.
    slideEnded = performance.now();
    chosen?.click();
  };
  // After a slide the browser may still send its own click to the first cell: that one is not the reader's choice.
  const click = (event: MouseEvent) => {
    if (event.isTrusted && performance.now() - slideEnded < CLICK_AFTER_SLIDE_MS) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const stopScrolling = keepSwipeFromScrolling(row, () => press?.sliding === true);

  row.addEventListener('pointerdown', down);
  row.addEventListener('pointermove', move);
  row.addEventListener('pointerup', up);
  row.addEventListener('pointercancel', end);
  row.addEventListener('click', click, true);
  return () => {
    end();
    stopScrolling();
    row.removeEventListener('pointerdown', down);
    row.removeEventListener('pointermove', move);
    row.removeEventListener('pointerup', up);
    row.removeEventListener('pointercancel', end);
    row.removeEventListener('click', click, true);
  };
}

/** followFinger on the row `ref` holds, for as long as the component is shown. */
export function useFollowFinger(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => (ref.current ? followFinger(ref.current) : undefined), [ref]);
}
