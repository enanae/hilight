/** @vitest-environment jsdom */
// R21 B (hana-16, lucia-8): under the Known bar, one row of two totals. "Aa 79%" at its start; at the bar's yellow end
// the reader's middle levels as "Aa" samples and "83%", in place of the sentence naming them. The words stay for screen
// readers.
import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { KnownShareBar } from '../src/app/components/practice/KnownShareBar';
import { levels } from '../src/app/state';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';

const FIVE: LevelConfig = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Seen before', color: 'coral', style: 'highlight' },
  { id: 4, name: 'Familiar', color: 'blue', style: 'underline' },
  { id: 5, name: 'Almost known', color: 'teal', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
] as LevelConfig;

/** What a sighted reader sees in a key row: its text without the words kept for screen readers. */
function seen(li: Element): string {
  const copy = li.cloneNode(true) as Element;
  copy.querySelectorAll('.known-share-said').forEach((said) => said.remove());
  return copy.textContent ?? '';
}

afterEach(() => {
  cleanup();
  levels.value = DEFAULT_LEVELS;
});

describe('the Known bar key (R21 B)', () => {
  it('shows the middle levels as samples at the yellow end, with no sentence', () => {
    levels.value = FIVE;
    render(<KnownShareBar readiness={{ total: 100, known: 79, lately: 4, learning: 7, unknown: 10 }} />);
    const [known, middle] = [...document.querySelectorAll('.known-share-key li')];
    expect(seen(known!)).toBe('Aa79%');
    expect(seen(middle!)).toBe('AaAaAaAa83%');
    // One sample per middle level, in path order, each wearing that level's look.
    expect([...middle!.querySelectorAll('.level-mark')].map((mark) => mark.getAttribute('data-level'))).toEqual(['1', '3', '4', '5']);
    // A screen reader still hears what each total counts.
    expect(known!.textContent).toBe('Aa79% Known');
    expect(middle!.textContent).toBe('AaAaAaAa83% if you count the Learning, Seen before, Familiar and Almost known words you got right');
  });

  it('has one row of Known alone when the reader has no middle level on the path', () => {
    levels.value = [DEFAULT_LEVELS[0]!, DEFAULT_LEVELS[2]!];
    render(<KnownShareBar readiness={{ total: 10, known: 5, lately: 0, learning: 0, unknown: 5 }} />);
    expect([...document.querySelectorAll('.known-share-key li')].map(seen)).toEqual(['Aa50%']);
  });
});
