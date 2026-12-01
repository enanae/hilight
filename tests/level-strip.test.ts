import { describe, expect, it } from 'vitest';
import { cellAt, cellCentre, layoutStrip, STRIP_CELL_HEIGHT_PX, STRIP_CELL_MAX_WIDTH_PX, STRIP_GAP_PX, STRIP_MARGIN_PX, STRIP_REACH_PX } from '../src/levels/strip';

/** A 375 × 812 phone's reading area, between the toolbar and the bottom bar. */
const area = { left: 0, top: 56, right: 375, bottom: 776 };
/** A word in the middle of the page. */
const word = { left: 160, top: 400, right: 220, bottom: 424 };

describe('the strip in horizontal text', () => {
  it('stands just above the word, centred on it, one row for up to four levels', () => {
    const strip = layoutStrip(3, word, area, 'horizontal');
    expect(strip.placement).toBe('above');
    expect([strip.columns, strip.rows]).toEqual([3, 1]);
    expect(strip.box.bottom).toBe(word.top - STRIP_GAP_PX);
    expect(strip.box.bottom - strip.box.top).toBe(STRIP_CELL_HEIGHT_PX);
    expect((strip.box.left + strip.box.right) / 2).toBe(190);
    expect(strip.pointer).toEqual({ x: 190, y: strip.box.bottom });
  });

  it('makes rows of three for five or six levels, inside a phone', () => {
    for (const count of [5, 6]) {
      const strip = layoutStrip(count, word, area, 'horizontal');
      expect([strip.columns, strip.rows]).toEqual([3, 2]);
    }
    const four = layoutStrip(4, word, area, 'horizontal');
    expect(four.box.right - four.box.left).toBeLessThanOrEqual(375 - 2 * STRIP_MARGIN_PX);
    expect(four.cellWidth).toBeLessThanOrEqual(STRIP_CELL_MAX_WIDTH_PX);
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

  it('reaches each of six levels in two rows, and nothing in an empty cell of five', () => {
    const six = layoutStrip(6, word, area, 'horizontal');
    expect([0, 1, 2, 3, 4, 5].map((i) => cellCentre(six, i)).map(({ x, y }) => cellAt(six, 6, x, y))).toEqual([0, 1, 2, 3, 4, 5]);
    const five = layoutStrip(5, word, area, 'horizontal');
    const empty = cellCentre(five, 5);
    expect(cellAt(five, 5, empty.x, empty.y)).toBeNull();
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
    expect([strip.columns, strip.rows]).toEqual([1, 3]);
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

  it('stays on screen where neither side has room for two columns', () => {
    const middle = { left: 170, top: 300, right: 200, bottom: 360 };
    const strip = layoutStrip(6, middle, area, 'vertical');
    expect(strip.box.left).toBeGreaterThanOrEqual(STRIP_MARGIN_PX);
    expect(strip.box.right).toBeLessThanOrEqual(375 - STRIP_MARGIN_PX);
  });
});
