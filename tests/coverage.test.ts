import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { bookCoverage, knownShare } from '../src/vocab/coverage';

describe('how much of a book the reader knows', () => {
  it('counts every running word at its level, each level listed', () => {
    const counts = new Map([['la', 6], ['casa', 3], ['perro', 1]]);
    const levels = new Map([['la', 2], ['casa', 1]]);
    const coverage = bookCoverage(counts, (word) => (levels.get(word) ?? 0) as 0 | 1 | 2, DEFAULT_LEVELS);
    expect(coverage.total).toBe(10);
    expect(Object.fromEntries(coverage.shares.map((share) => [share.level, share.words]))).toEqual({ 0: 1, 1: 3, 2: 6 });
    expect(knownShare(coverage)).toBeCloseTo(0.6);
  });

  it('is nothing for an empty book', () => {
    expect(knownShare(bookCoverage(new Map(), () => 0, DEFAULT_LEVELS))).toBe(0);
  });
});
