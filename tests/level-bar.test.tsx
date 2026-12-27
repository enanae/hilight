import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { LevelBar, LevelShares, levelPercents, type Part } from '../src/app/components/LevelBar';
import { KNOWN, UNKNOWN, type Level } from '../src/types';

const LEARNING: Level = 1;
const parts = (known: number, learning: number): Part[] => [
  { level: KNOWN, share: known },
  { level: LEARNING, share: learning },
];

afterEach(cleanup);

describe('the shares of a book at each level', () => {
  it('add up to 100, Unknown being what the others leave', () => {
    // Each rounded down alone would give 66, 8 and 25.
    expect(levelPercents(parts(0.665, 0.083))).toEqual([
      { level: KNOWN, percent: 66 },
      { level: LEARNING, percent: 8 },
      { level: UNKNOWN, percent: 26 },
    ]);
  });

  it('say 0% Unknown when no word is', () => {
    expect(levelPercents(parts(0.6, 0.4)).at(-1)).toEqual({ level: UNKNOWN, percent: 0 });
  });

  it('leave out a middle level with no words, and never Known', () => {
    const { container } = render(<LevelShares parts={parts(0, 0)} />);
    expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['0% Known', '100% Unknown']);
  });
});

describe('the bar', () => {
  it('has no piece for Unknown when the whole book is further along', () => {
    const { container, rerender } = render(<LevelBar parts={parts(0.6, 0.4)} />);
    expect(container.querySelector('.level-bar')!.classList).toContain('all-known');
    rerender(<LevelBar parts={parts(0.6, 0.3)} />);
    expect(container.querySelector('.level-bar')!.classList).not.toContain('all-known');
  });
});
