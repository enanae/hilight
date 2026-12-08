// GP2: the How many row agrees with the start button when fewer words are waiting than a cell asks for.
import { describe, expect, it } from 'vitest';
import { sizeCells } from '../src/practice/settings';

const faces = (available: number, size: 6 | 12 | 20) => {
  const { cells, chosen } = sizeCells(available, size);
  return { cells: cells.map((cell) => (cell.all ? `All ${cell.count}` : String(cell.size)) + (cell.dimmed ? ' (dimmed)' : '')), chosen };
};

describe('sizeCells', () => {
  it('leaves the row as it is when enough words are waiting', () => {
    expect(faces(40, 12)).toEqual({ cells: ['6', '12', '20'], chosen: 12 });
  });

  it('says "All 5" in the first cell and dims the larger ones when five are waiting', () => {
    expect(faces(5, 6)).toEqual({ cells: ['All 5', '12 (dimmed)', '20 (dimmed)'], chosen: 6 });
  });

  it('shows the "All" cell chosen when the size kept is larger, without changing what is kept', () => {
    expect(faces(8, 20)).toEqual({ cells: ['6', 'All 8', '20 (dimmed)'], chosen: 12 });
    expect(faces(8, 6)).toEqual({ cells: ['6', 'All 8', '20 (dimmed)'], chosen: 6 });
  });

  it('needs no "All" cell when exactly a cell\'s number are waiting', () => {
    expect(faces(12, 20)).toEqual({ cells: ['6', '12', '20 (dimmed)'], chosen: 12 });
  });
});
