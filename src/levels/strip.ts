/**
 * The strip of levels a finger opens on a phone (hold a word, then slide;
 * gestures.ts): the reader's levels as cells of one bar, like the phone's own
 * edit menu, set just above the held word, where the thumb below it does not
 * hide them, with the first (unknown) on the left. Up to four levels make one
 * row; five or six make rows of three. In vertical text, whose lines run
 * down, the bar stands to the right of the word as a column instead.
 *
 * Where there is no room above the word (its first lines under the toolbar),
 * the bar goes below it; in vertical text, left of it when there is no room on
 * the right, and where neither side has room, on the roomier side, moved in
 * to stay on screen. Along the line the bar is moved to stay inside the
 * reading area.
 *
 * Lifting the finger in a cell chooses it. The zone that chooses runs from the
 * word's edge to a little past the bar's far edge, across the bar's width, so
 * that the gap between word and bar counts as the nearest row; lifting on the
 * word, beside the bar or along the line (where sliding selects a phrase)
 * chooses nothing.
 */

/** A box on screen, in the coordinates of getBoundingClientRect. */
export interface StripBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Above or below a word in horizontal text; right or left of it in vertical text. */
export type StripPlacement = 'above' | 'below' | 'right' | 'left';

/** The writing direction of the held word's line: a row of cells for horizontal text, a column for vertical. */
export type StripOrientation = 'horizontal' | 'vertical';

export interface StripLayout {
  /** The bar's outer box on screen. */
  box: StripBox;
  columns: number;
  rows: number;
  cellWidth: number;
  /** Which side of the word the bar is on. */
  placement: StripPlacement;
  /** Where the small point toward the word touches the bar's edge, on screen. */
  pointer: { x: number; y: number };
  /** Lifting inside this box chooses the cell nearest the finger; outside it, nothing. */
  zone: StripBox;
}

/** A cell's height: a touch target. */
export const STRIP_CELL_HEIGHT_PX = 44;
/** The widest a cell gets: enough for "Learning" with room, without a short name floating in space. */
export const STRIP_CELL_MAX_WIDTH_PX = 96;
/** Between the word's edge and the bar; the point toward the word sits in it. */
export const STRIP_GAP_PX = 12;
/** The least space kept between the bar and the edge of the reading area. */
export const STRIP_MARGIN_PX = 8;
/** How far past the bar's far edge lifting still chooses the cell there. */
export const STRIP_REACH_PX = 24;
/** How far the point toward the word stays from the bar's ends, clear of its rounded corners. */
const POINTER_INSET_PX = 16;

/** The bar for `count` levels beside `word`, inside `area` (the reading area between the bars). */
export function layoutStrip(count: number, word: StripBox, area: StripBox, orientation: StripOrientation): StripLayout {
  return orientation === 'vertical' ? layoutColumn(count, word, area) : layoutRow(count, word, area);
}

function layoutRow(count: number, word: StripBox, area: StripBox): StripLayout {
  const columns = count <= 4 ? Math.max(count, 1) : Math.ceil(count / 2);
  const rows = Math.ceil(count / columns);
  const cellWidth = Math.min(STRIP_CELL_MAX_WIDTH_PX, Math.floor((area.right - area.left - 2 * STRIP_MARGIN_PX) / columns));
  const width = columns * cellWidth;
  const height = rows * STRIP_CELL_HEIGHT_PX;
  const middle = (word.left + word.right) / 2;
  const left = clamp(middle - width / 2, area.left + STRIP_MARGIN_PX, area.right - STRIP_MARGIN_PX - width);
  const above = word.top - STRIP_GAP_PX - height >= area.top + STRIP_MARGIN_PX;
  const top = above ? word.top - STRIP_GAP_PX - height : word.bottom + STRIP_GAP_PX;
  const box = { left, top, right: left + width, bottom: top + height };
  const pointerX = clamp(middle, left + POINTER_INSET_PX, box.right - POINTER_INSET_PX);
  return {
    box,
    columns,
    rows,
    cellWidth,
    placement: above ? 'above' : 'below',
    pointer: { x: pointerX, y: above ? box.bottom : box.top },
    zone: above ? { ...box, top: box.top - STRIP_REACH_PX, bottom: word.top } : { ...box, top: word.bottom, bottom: box.bottom + STRIP_REACH_PX },
  };
}

function layoutColumn(count: number, word: StripBox, area: StripBox): StripLayout {
  const columns = count <= 4 ? 1 : 2;
  const rows = Math.ceil(count / columns);
  const cellWidth = STRIP_CELL_MAX_WIDTH_PX;
  const width = columns * cellWidth;
  const height = rows * STRIP_CELL_HEIGHT_PX;
  const middle = (word.top + word.bottom) / 2;
  const top = clamp(middle - height / 2, area.top + STRIP_MARGIN_PX, area.bottom - STRIP_MARGIN_PX - height);
  const roomRight = area.right - STRIP_MARGIN_PX - (word.right + STRIP_GAP_PX);
  const roomLeft = word.left - STRIP_GAP_PX - (area.left + STRIP_MARGIN_PX);
  // Right where it fits; else left where it fits; else on the roomier side, moved in to stay on screen.
  const right = roomRight >= width || (roomLeft < width && roomRight >= roomLeft);
  const left = clamp(right ? word.right + STRIP_GAP_PX : word.left - STRIP_GAP_PX - width, area.left + STRIP_MARGIN_PX, area.right - STRIP_MARGIN_PX - width);
  const box = { left, top, right: left + width, bottom: top + height };
  const pointerY = clamp(middle, top + POINTER_INSET_PX, box.bottom - POINTER_INSET_PX);
  return {
    box,
    columns,
    rows,
    cellWidth,
    placement: right ? 'right' : 'left',
    pointer: { x: right ? box.left : box.right, y: pointerY },
    zone: right ? { ...box, left: word.right, right: box.right + STRIP_REACH_PX } : { ...box, left: box.left - STRIP_REACH_PX, right: word.left },
  };
}

/** The cell (an index into the levels) chosen by a finger at (x, y), or null outside the zone. */
export function cellAt(layout: StripLayout, count: number, x: number, y: number): number | null {
  const { zone, box, columns, rows, cellWidth } = layout;
  if (x < zone.left || x >= zone.right || y < zone.top || y >= zone.bottom) return null;
  const column = clamp(Math.floor((x - box.left) / cellWidth), 0, columns - 1);
  const row = clamp(Math.floor((y - box.top) / STRIP_CELL_HEIGHT_PX), 0, rows - 1);
  const index = row * columns + column;
  return index < count ? index : null;
}

/** The middle of cell `index` on screen. */
export function cellCentre(layout: StripLayout, index: number): { x: number; y: number } {
  const column = index % layout.columns;
  const row = Math.floor(index / layout.columns);
  return { x: layout.box.left + (column + 0.5) * layout.cellWidth, y: layout.box.top + (row + 0.5) * STRIP_CELL_HEIGHT_PX };
}

function clamp(value: number, low: number, high: number): number {
  return high < low ? (low + high) / 2 : Math.min(Math.max(value, low), high);
}
