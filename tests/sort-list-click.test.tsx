/**
 * Promise C-076: on a computer, the list beside the card is the check, and its hint says "Click a word, or press Enter
 * on it, to switch it between Know it and Not sure". A mouse click on the word itself switches the row too; it does not
 * step the word's level, as a click on a word elsewhere does.
 */
import { cleanup, fireEvent, render } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';

const { SortList } = await import('../src/app/components/sort/SortList');
const { startSort } = await import('../src/pile/pile');
const { clickChangesLevel } = await import('../src/app/level-ring');

afterEach(cleanup);

function checkSort() {
  const items = ['casa', 'perro'].map((word) => ({ word, met: 3, ahead: 0, looked: 0, sentence: null, stretches: [], readTo: null }));
  const sort = startSort('es', 'book', 'tapped', items as never);
  return { ...sort, step: 'check' as const, answers: ['know', 'unsure'] as never };
}

describe('Sort check on a computer (C-076)', () => {
  it('switches the row when the word itself is clicked with a mouse', () => {
    clickChangesLevel.value = true;
    const onFlip = vi.fn();
    const onLevel = vi.fn();
    const { container } = render(<SortList sort={checkSort()} onFlip={onFlip} onLevel={onLevel} />);
    const word = container.querySelectorAll('.sort-list-word')[1]!;
    fireEvent.pointerDown(word, { pointerType: 'mouse', pointerId: 1, button: 0 });
    fireEvent.pointerUp(word, { pointerType: 'mouse', pointerId: 1, button: 0 });
    fireEvent.click(word, { detail: 1 });
    expect(onFlip).toHaveBeenCalledWith(1);
    expect(onLevel).not.toHaveBeenCalled();
  });

  it('switches the row on Enter too (a click with no pointer)', () => {
    const onFlip = vi.fn();
    const { container } = render(<SortList sort={checkSort()} onFlip={onFlip} onLevel={vi.fn()} />);
    fireEvent.click(container.querySelectorAll('.sort-list-row')[0]!, { detail: 0 });
    expect(onFlip).toHaveBeenCalledWith(0);
  });
});
