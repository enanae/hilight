import { describe, expect, it } from 'vitest';
import { cellAt, cellPlace, layoutStrip, stripRows, STRIP_CELL_HEIGHT_PX, STRIP_CELL_MAX_WIDTH_PX, STRIP_GAP_PX, STRIP_MARGIN_PX, STRIP_REACH_PX } from '../src/levels/strip';
import type { StripLayout } from '../src/levels/strip';

/** The middle of cell `index` on screen. */
function cellCentre(layout: StripLayout, index: number): { x: number; y: number } {
  const { box, rows } = layout;
  const { row, column, cells } = cellPlace(rows, index);
  return { x: box.left + ((column + 0.5) * (box.right - box.left)) / cells, y: box.top + (row + 0.5) * STRIP_CELL_HEIGHT_PX };
}

/** A 375 × 812 phone's reading area, between the toolbar and the bottom bar. */
const area = { left: 0, top: 56, right: 375, bottom: 776 };
/** A word in the middle of the page. */
const word = { left: 160, top: 400, right: 220, bottom: 424 };

describe('the strip in horizontal text', () => {
  it('stands just above the word, centred on it, three levels in one row', () => {
    const strip = layoutStrip(3, word, area, 'horizontal');
    expect(strip.placement).toBe('above');
    expect(strip.rows).toEqual([3]);
    expect(strip.box.bottom).toBe(word.top - STRIP_GAP_PX);
    expect(strip.box.bottom - strip.box.top).toBe(STRIP_CELL_HEIGHT_PX);
    expect((strip.box.left + strip.box.right) / 2).toBe(190);
    expect(strip.pointer).toEqual({ x: 190, y: strip.box.bottom });
  });

  it('lays out the cells as the level row in the sheet does, with no empty cell', () => {
    expect([1, 2, 3, 4, 5, 6].map(stripRows)).toEqual([[1], [2], [3], [2, 2], [3, 2], [3, 3]]);
    for (let count = 1; count <= 6; count++) expect(stripRows(count).reduce((a, b) => a + b, 0)).toBe(count);
  });

  it('keeps one width for three to six levels, inside a phone', () => {
    const widths = [3, 4, 5, 6].map((count) => {
      const { box } = layoutStrip(count, word, area, 'horizontal');
      return box.right - box.left;
    });
    expect(new Set(widths).size).toBe(1);
    expect(widths[0]).toBe(3 * STRIP_CELL_MAX_WIDTH_PX);
    const narrow = { left: 0, top: 56, right: 280, bottom: 776 };
    const { box } = layoutStrip(3, word, narrow, 'horizontal');
    expect(box.right - box.left).toBeLessThanOrEqual(280 - 2 * STRIP_MARGIN_PX);
  });

  it('moves along the line to stay inside the reading area, the point still at the word', () => {
    const atEdge = { left: 330, top: 400, right: 370, bottom: 424 };
    const strip = layoutStrip(3, atEdge, area, 'horizontal');
    expect(strip.box.right).toBe(375 - STRIP_MARGIN_PX);
    expect(strip.pointer.x).toBeGreaterThan(strip.box.left + (strip.box.right - strip.box.left) / 2);
    expect(strip.pointer.x).toBeLessThan(strip.box.right);
  });

  it('goes below the word on the first lines, where there is no room above', () => {
    const first = { left: 160, top: 70, right: 220, bottom: 94 };
    const strip = layoutStrip(3, first, area, 'horizontal');
    expect(strip.placement).toBe('below');
    expect(strip.box.top).toBe(first.bottom + STRIP_GAP_PX);
  });
});

describe('choosing in the strip', () => {
  const strip = layoutStrip(3, word, area, 'horizontal');

  it('chooses the cell under the finger, unknown on the left', () => {
    expect([0, 1, 2].map((i) => cellCentre(strip, i)).map(({ x, y }) => cellAt(strip, 3, x, y))).toEqual([0, 1, 2]);
  });

  it('counts the gap between word and strip, and a little above it, as the strip', () => {
    const middle = cellCentre(strip, 1).x;
    expect(cellAt(strip, 3, middle, word.top - 1)).toBe(1);
    expect(cellAt(strip, 3, middle, strip.box.top - STRIP_REACH_PX + 1)).toBe(1);
    expect(cellAt(strip, 3, middle, strip.box.top - STRIP_REACH_PX - 1)).toBeNull();
  });

  it('chooses nothing on the word, along its line or beside the strip', () => {
    expect(cellAt(strip, 3, 190, 412)).toBeNull();
    expect(cellAt(strip, 3, 40, 412)).toBeNull();
    expect(cellAt(strip, 3, strip.box.left - 1, cellCentre(strip, 0).y)).toBeNull();
    expect(cellAt(strip, 3, strip.box.right, cellCentre(strip, 2).y)).toBeNull();
  });

  it('reaches each level with four, five or six, the wider cells of a shorter row included', () => {
    for (const count of [4, 5, 6]) {
      const strip = layoutStrip(count, word, area, 'horizontal');
      const all = Array.from({ length: count }, (_, i) => i);
      expect(all.map((i) => cellCentre(strip, i)).map(({ x, y }) => cellAt(strip, count, x, y))).toEqual(all);
    }
    // Five: the second row's two cells each take half the bar.
    const five = layoutStrip(5, word, area, 'horizontal');
    const quarter = five.box.left + (five.box.right - five.box.left) / 4;
    expect(cellAt(five, 5, quarter, cellCentre(five, 3).y)).toBe(3);
    expect(cellAt(five, 5, five.box.right - 1, cellCentre(five, 4).y)).toBe(4);
  });

  it('chooses below the word when the strip is there', () => {
    const first = { left: 160, top: 70, right: 220, bottom: 94 };
    const below = layoutStrip(3, first, area, 'horizontal');
    const middle = cellCentre(below, 1);
    expect(cellAt(below, 3, middle.x, middle.y)).toBe(1);
    expect(cellAt(below, 3, middle.x, first.bottom + 1)).toBe(1);
    expect(cellAt(below, 3, middle.x, first.bottom - 1)).toBeNull();
  });
});

describe('the strip in vertical text', () => {
  const column = { left: 200, top: 300, right: 230, bottom: 360 };

  it('stands right of the word as a column, first level on top', () => {
    const strip = layoutStrip(3, column, area, 'vertical');
    expect(strip.placement).toBe('right');
    expect(strip.rows).toEqual([1, 1, 1]);
    expect(strip.box.left).toBe(column.right + STRIP_GAP_PX);
    expect([0, 1, 2].map((i) => cellCentre(strip, i)).map(({ x, y }) => cellAt(strip, 3, x, y))).toEqual([0, 1, 2]);
    expect(cellAt(strip, 3, 215, 330)).toBeNull();
  });

  it('goes left of the word where there is no room on the right', () => {
    const atEdge = { left: 330, top: 300, right: 360, bottom: 360 };
    const strip = layoutStrip(3, atEdge, area, 'vertical');
    expect(strip.placement).toBe('left');
    expect(strip.box.right).toBe(atEdge.left - STRIP_GAP_PX);
  });

  it('stays on screen where neither side has room', () => {
    const middle = { left: 100, top: 300, right: 290, bottom: 360 };
    const strip = layoutStrip(6, middle, area, 'vertical');
    expect(strip.box.left).toBeGreaterThanOrEqual(STRIP_MARGIN_PX);
    expect(strip.box.right).toBeLessThanOrEqual(375 - STRIP_MARGIN_PX);
  });
});
