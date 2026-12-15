// @vitest-environment node
// The reading diary's record (story RD1): sittings, their words and marks, search, first met, Last time, backups.
import { describe, expect, it } from 'vitest';
import {
  LONG_GAP_MS,
  SITTING_GAP_MS,
  cleanSittings,
  continues,
  longAgo,
  marksOf,
  mergeSittings,
  placeOf,
  sittingsOf,
  sittingsWith,
  timeOfDay,
  whenSaid,
  withLevel,
  withLookup,
  withoutMarks,
  worthKeeping,
  type Sitting,
} from '../src/diary/sittings';

const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).getTime();

function sitting(over: Partial<Sitting> = {}): Sitting {
  const start = over.start ?? at(2026, 12, 3, 8, 10);
  return { id: `s${start}`, language: 'es', book: 'raton', title: 'Ratón Pérez', start, end: start + 15 * 60_000, startSection: 2, endSection: 2, words: [], ...over };
}

describe('what one sitting is', () => {
  it('goes on in the same book until a break of half an hour', () => {
    const s = sitting();
    expect(continues(s, 'raton', s.end + SITTING_GAP_MS)).toBe(true);
    expect(continues(s, 'raton', s.end + SITTING_GAP_MS + 1)).toBe(false);
    expect(continues(s, 'other', s.end + 1000)).toBe(false);
    expect(continues(null, 'raton', s.end)).toBe(false);
  });

  it('is named by the time of day', () => {
    expect(timeOfDay(at(2026, 12, 3, 8))).toBe('Morning');
    expect(timeOfDay(at(2026, 12, 3, 13))).toBe('Afternoon');
    expect(timeOfDay(at(2026, 12, 3, 19))).toBe('Evening');
    expect(timeOfDay(at(2026, 12, 3, 2))).toBe('Night');
  });

  it('says when in words a person would use', () => {
    const now = at(2026, 12, 4, 12);
    expect(whenSaid(at(2026, 12, 4, 8), now)).toBe('this morning');
    expect(whenSaid(at(2026, 12, 3, 19), now)).toBe('yesterday evening');
    expect(whenSaid(at(2026, 12, 1, 19), now)).toBe('on Tuesday 1 December, in the evening');
  });

  it('names where it went by chapter', () => {
    expect(placeOf({ startChapter: 'chapter I', endChapter: 'chapter II' })).toBe('chapter I to chapter II');
    expect(placeOf({ startChapter: 'chapter II', endChapter: 'chapter II' })).toBe('chapter II');
    expect(placeOf({})).toBe('');
  });

  it('is kept when it has words or lasted a minute, not when a book was only opened', () => {
    expect(worthKeeping(sitting({ end: at(2026, 12, 3, 8, 10) + 20_000 }))).toBe(false);
    expect(worthKeeping(sitting({ end: at(2026, 12, 3, 8, 10) + 20_000, words: [{ word: 'rozar', looked: true }] }))).toBe(true);
    expect(worthKeeping(sitting())).toBe(true);
  });
});

describe('the words of a sitting', () => {
  it('notes a lookup once', () => {
    const s = withLookup(withLookup(sitting(), 'rozar'), 'rozar');
    expect(s.words).toEqual([{ word: 'rozar', looked: true }]);
  });

  it('keeps the level before the first change and the level after the last', () => {
    let s = withLevel(sitting(), 'brinco', 0, 1);
    s = withLevel(s, 'brinco', 1, 5);
    expect(s.words).toEqual([{ word: 'brinco', from: 0, to: 5 }]);
    expect(marksOf(s)).toEqual([{ word: 'brinco', from: 0, to: 5 }]);
    // The date of the level before the first change is kept, for an undo (R22).
    let d = withLevel(sitting(), 'brinco', 2, 3, 1000);
    d = withLevel(d, 'brinco', 3, 4, 2000);
    expect(marksOf(d)).toEqual([{ word: 'brinco', from: 2, fromAt: 1000, to: 4 }]);
  });

  it('drops a word changed back to where it was, unless it was looked up', () => {
    expect(withLevel(withLevel(sitting(), 'brinco', 0, 1), 'brinco', 1, 0).words).toEqual([]);
    const looked = withLevel(withLevel(withLookup(sitting(), 'rozar'), 'rozar', 0, 1), 'rozar', 1, 0);
    expect(looked.words).toEqual([{ word: 'rozar', looked: true }]);
  });

  it('after an undo, keeps only the lookups of the words set back', () => {
    let s = withLevel(withLookup(sitting(), 'rozar'), 'rozar', 0, 1);
    s = withLevel(s, 'sombrero', 0, 5);
    expect(withoutMarks(s, new Set(['rozar', 'sombrero'])).words).toEqual([{ word: 'rozar', looked: true }]);
  });
});

describe('finding sittings', () => {
  const tuesday = sitting({ start: at(2026, 12, 1, 19), words: [{ word: 'almohada', looked: true }, { word: 'diente', from: 0, to: 5 }] });
  const thursday = sitting({ start: at(2026, 12, 3, 8), words: [{ word: 'almohada', from: 1, to: 2 }, { word: 'rozar', looked: true }] });
  const other = sitting({ start: at(2026, 12, 2, 9), book: 'grimm', title: 'Cuentos', words: [{ word: 'Álamo', looked: true }] });
  const all = [tuesday, other, thursday];

  it('lists a language newest first, for one book or all', () => {
    expect(sittingsOf(all, 'es').map((s) => s.id)).toEqual([thursday.id, other.id, tuesday.id]);
    expect(sittingsOf(all, 'es', 'raton').map((s) => s.id)).toEqual([thursday.id, tuesday.id]);
    expect(sittingsOf(all, 'nb')).toEqual([]);
  });

  it('finds the sittings a word was met in by its start, ignoring case and accents', () => {
    expect(sittingsWith(all, 'es', 'almoh').map((h) => h.sitting.id)).toEqual([thursday.id, tuesday.id]);
    expect(sittingsWith(all, 'es', 'ala')).toEqual([{ sitting: other, words: ['Álamo'] }]);
    expect(sittingsWith(all, 'es', '  ')).toEqual([]);
  });

  it('offers Last time only after a long gap', () => {
    expect(longAgo(all, 'raton', thursday.end + LONG_GAP_MS - 1)).toBeNull();
    expect(longAgo(all, 'raton', thursday.end + LONG_GAP_MS)).toBe(thursday);
    expect(longAgo(all, 'nothing', thursday.end + LONG_GAP_MS)).toBeNull();
  });
});

describe('the stored and restored record', () => {
  it('keeps only well-formed sittings and words, oldest first', () => {
    const good = sitting();
    const cleaned = cleanSittings([{ nonsense: true }, { ...good, words: [{ word: '' }, { word: 'x', from: 1, to: 1 }, { word: 'rozar', looked: true }] }, sitting({ start: good.start - 1000 })]);
    expect(cleaned.map((s) => s.start)).toEqual([good.start - 1000, good.start]);
    expect(cleaned[1]!.words).toEqual([{ word: 'rozar', looked: true }]);
    expect(cleanSittings('not a list')).toEqual([]);
  });

  it('merges a backup sitting by sitting, the one that ended later winning', () => {
    const here = sitting();
    const longer = { ...here, end: here.end + 60_000, words: [{ word: 'rozar', looked: true as const }] };
    const fromElsewhere = sitting({ start: here.start - 86_400_000 });
    const merged = mergeSittings([here], [longer, fromElsewhere]);
    expect(merged).toEqual([fromElsewhere, longer]);
    expect(mergeSittings([longer], [here])).toEqual([longer]);
  });
});
