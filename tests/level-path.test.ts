// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';
import { inShownOrder, nextOnPath, offPathOf } from '../src/levels/path';
import { readiness } from '../src/practice/ahead';
import { bookCoverage, knownShare } from '../src/vocab/coverage';
import { KNOWN, UNKNOWN } from '../src/types';

const config: LevelConfig = [
  DEFAULT_LEVELS[0]!,
  DEFAULT_LEVELS[1]!,
  { id: 3, name: 'Names', color: 'teal', style: 'text' },
  { id: 4, name: 'Almost', color: 'amber', style: 'underline' },
  DEFAULT_LEVELS[2]!,
];
const off = offPathOf(config, (level) => (level === 3 ? 'off' : 1));

describe('the path to Known', () => {
  it('finds the levels off the path: those between Unknown and Known that practice leaves out', () => {
    expect([...off]).toEqual([3]);
    expect(offPathOf(config, () => 'off')).toEqual(new Set([1, 3, 4]));
  });

  it('lists the path in its order, then the levels off it', () => {
    expect(inShownOrder(config, off).map((level) => level.id)).toEqual([UNKNOWN, 1, 4, KNOWN, 3]);
    expect(inShownOrder(DEFAULT_LEVELS, new Set()).map((level) => level.id)).toEqual([UNKNOWN, 1, KNOWN]);
  });

  it('moves a tapped word on along the path, passing over the levels off it', () => {
    expect(nextOnPath(config, off, 1)).toBe(4);
    expect(nextOnPath(config, off, 4)).toBe(KNOWN);
    expect(nextOnPath(config, off, KNOWN)).toBe(UNKNOWN);
    expect(nextOnPath(config, off, 3)).toBe(4);
  });

  it('leaves words off the path out of how much of a text the reader knows', () => {
    const words = new Map([['casa', 6], ['perez', 4], ['raton', 2]]);
    const levelOf = (word: string) => (word === 'casa' ? KNOWN : word === 'perez' ? 3 : UNKNOWN);
    expect(readiness(words, levelOf, () => false, off)).toEqual({ total: 8, known: 6, lately: 0, learning: 0, unknown: 2 });
    expect(knownShare(bookCoverage(words, levelOf, config, off))).toBe(0.75);
    expect(knownShare(bookCoverage(words, levelOf, config))).toBe(0.5);
  });
});
