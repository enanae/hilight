// @vitest-environment node
// GP2 and R21 D: the How many row (5, 12, 20, All due) agrees with the start button when fewer words are waiting.
import { describe, expect, it } from 'vitest';
import { readPracticeSize, sizeCells, sizeCount, type PracticeSize } from '../src/practice/settings';
import { readSessionSize, SESSION_SIZES, sizeAfterTimeAway } from '../src/practice/settings';

const faces = (available: number, size: PracticeSize) => {
  const { cells, chosen } = sizeCells(available, size);
  return { cells: cells.map((cell) => (cell.size === 'all' ? 'All due' : String(cell.size)) + (cell.dimmed ? ' (dimmed)' : '')), chosen };
};

describe('sizeCells', () => {
  it('offers 5, 12, 20 and All due when enough words are waiting', () => {
    expect(faces(40, 12)).toEqual({ cells: ['5', '12', '20', 'All due'], chosen: 12 });
    expect(faces(40, 'all')).toEqual({ cells: ['5', '12', '20', 'All due'], chosen: 'all' });
  });

  it('greys out the numbers as large as the words waiting, and shows All due chosen for them', () => {
    expect(faces(8, 20)).toEqual({ cells: ['5', '12 (dimmed)', '20 (dimmed)', 'All due'], chosen: 'all' });
    expect(faces(8, 5)).toEqual({ cells: ['5', '12 (dimmed)', '20 (dimmed)', 'All due'], chosen: 5 });
    expect(faces(12, 12)).toEqual({ cells: ['5', '12 (dimmed)', '20 (dimmed)', 'All due'], chosen: 'all' });
  });
});

describe('sizeCount', () => {
  it('takes the number chosen, or every item for All due, never more than there are', () => {
    expect(sizeCount(5, 34)).toBe(5);
    expect(sizeCount('all', 34)).toBe(34);
    expect(sizeCount(20, 3)).toBe(3);
  });
});

describe('readPracticeSize', () => {
  it('reads the 6 kept before R21 as 5, and keeps All due', () => {
    expect(readPracticeSize('6')).toBe(5);
    expect(readPracticeSize('12')).toBe(12);
    expect(readPracticeSize('all')).toBe('all');
    expect(readPracticeSize(null)).toBe(5);
  });
});

describe('sizeCells with words never practised (R22 lucia-1, graham-4)', () => {
  it('lets All due take the due words only, and keeps the smallest number that takes them all', () => {
    // 101 due of 599 waiting: every number is open, All due takes 101.
    expect(sizeCells(599, 'all', 101)).toMatchObject({ chosen: 'all', count: 101 });
    expect(sizeCells(599, 12, 101)).toMatchObject({ chosen: 12, count: 12 });
    // 2 due of 4: 5 takes all four, 12 and 20 would give no more.
    expect(sizeCells(4, 'all', 2).cells.map((c) => c.dimmed)).toEqual([false, true, true, false]);
    expect(sizeCells(4, 20, 2)).toMatchObject({ chosen: 5, count: 4 });
  });

  it('lets All take every word waiting when nothing is due (walks of 21 Dec 2026: All was greyed out, a tap did nothing)', () => {
    const { cells, chosen, count } = sizeCells(30, 'all', 0);
    expect(cells.map((c) => c.dimmed)).toEqual([false, false, false, false]);
    expect(chosen).toBe('all');
    expect(count).toBe(30);
    // Eleven waiting, none due: the numbers would give no more than All, so they are greyed out and All takes the 11.
    const eleven = sizeCells(11, 5, 0);
    expect(eleven.cells.map((c) => c.dimmed)).toEqual([false, true, true, false]);
    expect(sizeCells(11, 20, 0)).toMatchObject({ chosen: 'all', count: 11 });
  });
});

describe('sizeAfterTimeAway (back-after-a-break round, 1A)', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.UTC(2026, 11, 9);
  it('starts a round of 5 when the longest-waiting due word fell due two weeks ago or more', () => {
    expect(sizeAfterTimeAway('all', now - 14 * day, 0, now)).toBe(5);
    expect(sizeAfterTimeAway(20, now - 200 * day, 0, now)).toBe(5);
  });
  it('keeps the stored size after a shorter wait, or with nothing due', () => {
    expect(sizeAfterTimeAway('all', now - 13 * day, 0, now)).toBe('all');
    expect(sizeAfterTimeAway(12, null, 0, now)).toBe(12);
  });
  it('gives the reader their own size once they pick one after the words fell due', () => {
    expect(sizeAfterTimeAway('all', now - 30 * day, now - 29 * day, now)).toBe('all');
    expect(sizeAfterTimeAway('all', now - 30 * day, now - 31 * day, now)).toBe(5);
  });
});

describe('readSessionSize', () => {
  it('gives Sort the same sizes as Practice, and reads the 6 Sort kept before as 5 (Ane, 10 Dec)', () => {
    expect([...SESSION_SIZES]).toEqual([5, 12, 20]);
    expect(readSessionSize('6')).toBe(5);
    expect(readSessionSize(6)).toBe(5);
    expect(readSessionSize('20')).toBe(20);
    expect(readSessionSize('all')).toBe(5);
    expect(readSessionSize(null)).toBe(5);
  });
});
