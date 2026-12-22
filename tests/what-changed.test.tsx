import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import type { Signal } from '@preact/signals';
import type { Book } from '../src/types';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return { reader: { book: signal(null) } };
});

const POSITIONS = 'hilight-book-positions';
const fakeBook = { title: 'Test', author: '', language: 'es', toc: [], sectionCount: 3 } as unknown as Book;

/** The card's modules as a fresh load of the app sees them, with these values stored, and a book open. */
async function loaded(stored: Record<string, string> = {}) {
  localStorage.clear();
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
  vi.resetModules();
  const { reader } = await import('../src/app/actions');
  (reader.book as unknown as Signal<Book | null>).value = fakeBook;
  const state = await import('../src/app/what-changed');
  const { WhatChanged } = await import('../src/app/components/WhatChanged');
  return { ...state, WhatChanged };
}

describe('What changed (story Q12)', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('shows a reader who read before one card with the three changes and one button', async () => {
    const { WhatChanged } = await loaded({ [POSITIONS]: '[]' });
    render(<WhatChanged />);
    const card = screen.getByRole('dialog', { name: 'What’s new' });
    // The three moves, and the bottom bar's "% known" now hidden while reading (story PG1).
    expect(card.querySelectorAll('.what-changed-row')).toHaveLength(4);
    expect(card.textContent).toContain('The bottom bar no longer shows how much you know while you read. You can bring it back in Settings, under Reading, then Text.');
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Back to the book']);
  });

  it('tells a reader who already saw the moves only that the bottom bar hides how much they know, once (PG1)', async () => {
    const { WhatChanged, reloadWhatChanged, knownHiddenToTell } = await loaded({ [POSITIONS]: '[]', 'hilight-told-quieter-screen': '1' });
    render(<WhatChanged />);
    const card = screen.getByRole('dialog', { name: 'What’s new' });
    expect([...card.querySelectorAll('.what-changed-row')].map((row) => row.textContent)).toEqual([
      '2 pages left · ⋯The bottom bar no longer shows how much you know while you read. You can bring it back in Settings, under Reading, then Text.',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Back to the book' }));
    reloadWhatChanged();
    expect(knownHiddenToTell.value).toBe(false);
  });

  it('goes for good after Back to the book', async () => {
    const { WhatChanged, reloadWhatChanged, whatChangedDue } = await loaded({ [POSITIONS]: '[]' });
    render(<WhatChanged />);
    fireEvent.click(screen.getByRole('button', { name: 'Back to the book' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    reloadWhatChanged();
    expect(whatChangedDue.value).toBe(false);
  });

  it('goes for good after Escape', async () => {
    const { WhatChanged, whatChangedDue } = await loaded({ [POSITIONS]: '[]' });
    render(<WhatChanged />);
    // An Escape at once is a press meant for something else, made as the card came up (unasked.ts): it stays.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(whatChangedDue.value).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 550));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(whatChangedDue.value).toBe(false);
    expect(localStorage.getItem('hilight-told-quieter-screen')).toBe('1');
  });

  it('never shows a new reader, also after they have read', async () => {
    const { whatChangedDue } = await loaded();
    expect(whatChangedDue.value).toBe(false);
    localStorage.setItem(POSITIONS, '[]');
    const again = await import('../src/app/what-changed');
    again.reloadWhatChanged();
    expect(again.whatChangedDue.value).toBe(false);
  });
});
