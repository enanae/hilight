/**
 * The strip of levels a finger opens on a phone (hold a word, then slide;
 * gestures.ts): the reader's levels as cells of one bar, like the phone's own
 * edit menu, set just above the held word, where the thumb below it does not
 * hide them, with the first (unknown) on the left. The cells lie as the level
 * row in the word's sheet lays its options (StatusChoice): three in a row,
 * four as two by two, five as three and two, six as two rows of three, so
 * that every cell is whole and none is empty. In vertical text, whose lines
 * run down, the bar stands to the right of the word as one column instead.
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

/** The writing direction of the held word's line: rows of cells for horizontal text, a column for vertical. */
export type StripOrientation = 'horizontal' | 'vertical';

export interface StripLayout {
  /** The bar's outer box on screen. */
  box: StripBox;
  /** How many cells each row holds, top row first; each row's cells share its width equally. */
  rows: number[];
  /** Which side of the word the bar is on. */
  placement: StripPlacement;
  /** Where the small point toward the word touches the bar's edge, on screen. */
  pointer: { x: number; y: number };
  /** Lifting inside this box chooses the cell nearest the finger; outside it, nothing. */
  zone: StripBox;
}

/** A cell's height: a touch target. */
export const STRIP_CELL_HEIGHT_PX = 44;
/** The widest a cell in a row of three gets: enough for "Learning" with room, without a short name floating in space. */
export const STRIP_CELL_MAX_WIDTH_PX = 96;
/** Between the word's edge and the bar; the point toward the word sits in it. */
export const STRIP_GAP_PX = 12;
/** The least space kept between the bar and the edge of the reading area. */
export const STRIP_MARGIN_PX = 8;
/** How far past the bar's far edge lifting still chooses the cell there. */
export const STRIP_REACH_PX = 24;
/** How far the point toward the word stays from the bar's ends, clear of its rounded corners. */
const POINTER_INSET_PX = 16;

/** How many cells each row holds for `count` levels, as the level row in the word's sheet: 3, 2 + 2, 3 + 2, 3 + 3. */
export function stripRows(count: number): number[] {
  if (count <= 3) return [Math.max(count, 1)];
  if (count === 4) return [2, 2];
  return [3, count - 3];
}

/** The bar for `count` levels beside `word`, inside `area` (the reading area between the bars). */
export function layoutStrip(count: number, word: StripBox, area: StripBox, orientation: StripOrientation): StripLayout {
  return orientation === 'vertical' ? layoutColumn(count, word, area) : layoutRows(count, word, area);
}

function layoutRows(count: number, word: StripBox, area: StripBox): StripLayout {
  const rows = stripRows(count);
  // Three cells' width for three or more levels, whatever the rows; one or two levels take two.
  const across = rows.length === 1 && cellsIn(rows, 0) < 3 ? 2 : 3;
  const width = Math.min(across * STRIP_CELL_MAX_WIDTH_PX, area.right - area.left - 2 * STRIP_MARGIN_PX);
  const height = rows.length * STRIP_CELL_HEIGHT_PX;
  const middle = (word.left + word.right) / 2;
  const left = clamp(middle - width / 2, area.left + STRIP_MARGIN_PX, area.right - STRIP_MARGIN_PX - width);
  const above = word.top - STRIP_GAP_PX - height >= area.top + STRIP_MARGIN_PX;
  const top = above ? word.top - STRIP_GAP_PX - height : word.bottom + STRIP_GAP_PX;
  const box = { left, top, right: left + width, bottom: top + height };
  const pointerX = clamp(middle, left + POINTER_INSET_PX, box.right - POINTER_INSET_PX);
  return {
    box,
    rows,
    placement: above ? 'above' : 'below',
    pointer: { x: pointerX, y: above ? box.bottom : box.top },
    zone: above ? { ...box, top: box.top - STRIP_REACH_PX, bottom: word.top } : { ...box, top: word.bottom, bottom: box.bottom + STRIP_REACH_PX },
  };
}

function layoutColumn(count: number, word: StripBox, area: StripBox): StripLayout {
  const rows = Array.from({ length: Math.max(count, 1) }, () => 1);
  const width = STRIP_CELL_MAX_WIDTH_PX;
  const height = rows.length * STRIP_CELL_HEIGHT_PX;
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
    rows,
    placement: right ? 'right' : 'left',
    pointer: { x: right ? box.left : box.right, y: pointerY },
    zone: right ? { ...box, left: word.right, right: box.right + STRIP_REACH_PX } : { ...box, left: box.left - STRIP_REACH_PX, right: word.left },
  };
}

/** The cell (an index into the levels) chosen by a finger at (x, y), or null outside the zone. */
export function cellAt(layout: StripLayout, count: number, x: number, y: number): number | null {
  const { zone, box, rows } = layout;
  if (x < zone.left || x >= zone.right || y < zone.top || y >= zone.bottom) return null;
  const row = clamp(Math.floor((y - box.top) / STRIP_CELL_HEIGHT_PX), 0, rows.length - 1);
  const cells = cellsIn(rows, row);
  const column = clamp(Math.floor(((x - box.left) * cells) / (box.right - box.left)), 0, cells - 1);
  const index = firstOfRow(rows, row) + column;
  return index < count ? index : null;
}

/** Where cell `index` is in the rows: its row, its column, and how many cells share that row. */
export function cellPlace(rows: number[], index: number): { row: number; column: number; cells: number } {
  let row = 0;
  while (row < rows.length - 1 && index >= firstOfRow(rows, row + 1)) row++;
  return { row, column: index - firstOfRow(rows, row), cells: cellsIn(rows, row) };
}

/** The middle of cell `index` on screen. */
export function cellCentre(layout: StripLayout, index: number): { x: number; y: number } {
  const { box, rows } = layout;
  const { row, column, cells } = cellPlace(rows, index);
  return { x: box.left + ((column + 0.5) * (box.right - box.left)) / cells, y: box.top + (row + 0.5) * STRIP_CELL_HEIGHT_PX };
}

/** How many cells `row` holds. */
function cellsIn(rows: number[], row: number): number {
  return rows[row] ?? 1;
}

/** The index of the first cell in `row`. */
function firstOfRow(rows: number[], row: number): number {
  return rows.slice(0, row).reduce((sum, cells) => sum + cells, 0);
}

function clamp(value: number, low: number, high: number): number {
  return high < low ? (low + high) / 2 : Math.min(Math.max(value, low), high);
}
