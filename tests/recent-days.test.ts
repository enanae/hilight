import { describe, expect, it } from 'vitest';
import { byDay, inDayOrder } from '../src/vocab/recent';
import { dayReading, lastChangeDates, type Sitting } from '../src/diary/sittings';

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();

describe('byDay (story VT3)', () => {
  it('groups by local day, newest first, with the undated words last under Earlier', () => {
    const dates: Record<string, number | undefined> = { a: at(5, 9), b: at(6, 8), c: undefined, d: at(6, 20), e: at(3, 12) };
    const parts = byDay(Object.keys(dates), (w) => dates[w]);
    expect(parts.map((p) => [p.day, p.items])).toEqual([
      ['2026-12-06', ['d', 'b']],
      ['2026-12-05', ['a']],
      ['2026-12-03', ['e']],
      [null, ['c']],
    ]);
    expect(inDayOrder(parts)).toEqual(['d', 'b', 'a', 'e', 'c']);
  });

  it('has no Earlier when every word has a date', () => {
    expect(byDay(['x'], () => at(1, 1)).at(-1)?.day).toBe('2026-12-01');
    expect(byDay([], () => undefined)).toEqual([]);
  });
});

function sitting(id: string, book: string, start: number, end: number, a: number, b: number, extra: Partial<Sitting> = {}): Sitting {
  return { id, language: 'es', book, title: book, start, end, startSection: a, endSection: b, words: [], ...extra };
}

describe('dates and places from the reading diary', () => {
  it('gives each changed word the end of the newest sitting that changed it, and bulk marks their time', () => {
    const all = [
      sitting('1', 'B', at(3, 9), at(3, 10), 1, 2, { words: [{ word: 'casa', from: 0, to: 1 }, { word: 'mira', looked: true }] }),
      sitting('2', 'B', at(5, 9), at(5, 10), 3, 4, { words: [{ word: 'casa', from: 1, to: 2 }], bulk: [{ at: at(5, 9), level: 2, words: ['sol'] }] }),
      { ...sitting('3', 'B', at(6, 9), at(6, 10), 5, 5, { words: [{ word: 'luna', from: 0, to: 1 }] }), language: 'fr' },
    ];
    const dates = lastChangeDates(all, 'es');
    expect(dates.get('casa')).toBe(at(5, 10));
    expect(dates.get('sol')).toBe(at(5, 9));
    expect(dates.has('mira')).toBe(false);
    expect(dates.has('luna')).toBe(false);
  });

  it("names the sections read in a book on a day, and where the day's last sitting ended", () => {
    const all = [sitting('1', 'B', at(5, 9), at(5, 10), 5, 7), sitting('2', 'B', at(5, 18), at(5, 19), 7, 9), sitting('3', 'C', at(5, 20), at(5, 21), 1, 1)];
    expect(dayReading(all, 'B', '2026-12-05')).toEqual({ from: 5, to: 9, last: 9 });
    expect(dayReading(all, 'B', '2026-12-04')).toBeNull();
  });
});
