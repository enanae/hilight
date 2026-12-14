import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { bookCoverage, CoverageTally, knownShare } from '../src/vocab/coverage';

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

  it('follows a mark by looking again at that word only, and agrees with a whole count', () => {
    const counts = new Map([['la', 6], ['casa', 3], ['perro', 1]]);
    const levels = new Map<string, 0 | 1 | 2>([['casa', 1]]);
    const looked: string[] = [];
    const levelOf = (word: string) => {
      looked.push(word);
      return levels.get(word) ?? 0;
    };
    const tally = new CoverageTally(counts, levelOf, DEFAULT_LEVELS);
    levels.set('la', 2);
    looked.length = 0;
    expect(tally.recount(['la', 'not-in-the-book'])).toBe(true);
    expect(looked).toEqual(['la']);
    expect(tally.coverage()).toEqual(bookCoverage(counts, (word) => levels.get(word) ?? 0, DEFAULT_LEVELS));
    expect(knownShare(tally.coverage())).toBeCloseTo(0.6);
  });

  it('says nothing changed when a word keeps its level', () => {
    const tally = new CoverageTally(new Map([['la', 6]]), () => 2, DEFAULT_LEVELS);
    expect(tally.recount(['la'])).toBe(false);
  });

  it('leaves out words on levels off the path, also after they move there', () => {
    const levels = new Map<string, 0 | 1 | 2>([['la', 1]]);
    const counts = new Map([['la', 6], ['casa', 4]]);
    const tally = new CoverageTally(counts, (word) => levels.get(word) ?? 0, DEFAULT_LEVELS, new Set([2]));
    levels.set('la', 2);
    tally.recount(['la']);
    expect(tally.coverage().total).toBe(4);
  });
});
