import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { CoverageBand } from '../src/app/components/vocab/CoverageBand';

const coverage = { total: 100, shares: [{ level: 0 as const, words: 30 }, { level: 1 as const, words: 10 }, { level: 2 as const, words: 60 }] };
const band = (startKnown: number | null) =>
  render(<CoverageBand config={DEFAULT_LEVELS} coverage={coverage} rows={new Map()} filter="all" onFilter={() => {}} startKnown={startKnown} />);

describe('the Vocabulary panel’s top line (study D1-A)', () => {
  afterEach(cleanup);
  it('says how much was known when the book was begun, once it has changed', () => {
    band(0.45);
    expect(screen.getByText(/of this book’s words/).textContent).toBe('You know 60% of this book’s words · 45% when you began it');
  });

  it('says nothing of the start while the number is the same', () => {
    band(0.6);
    expect(screen.getByText(/of this book’s words/).textContent).toBe('You know 60% of this book’s words');
  });

  it('says how the share is counted', () => {
    band(null);
    expect(screen.getByText(/Counted by how often each word comes up/)).toBeTruthy();
  });
});
