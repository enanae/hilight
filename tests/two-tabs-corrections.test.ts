import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A second tab is the same code loaded again, over the same storage. */
async function openTab() {
  vi.resetModules();
  return { ...(await import('../src/app/sense-picks')), ...(await import('../src/app/book-titles')) };
}

/** The browser tells every tab but the one that stored it. */
const browserTells = (key: string) => window.dispatchEvent(new StorageEvent('storage', { key, newValue: localStorage.getItem(key) }));

const book = { title: 'raton_perez', author: 'Coloma' };

beforeEach(() => localStorage.clear());

describe('with HiLight open in two tabs', () => {
  it('a definition picked in one is the one shown in the other', async () => {
    const first = await openTab();
    const second = await openTab();
    second.pickSense('es', 'banco', 'bench');
    browserTells(first.SENSE_PICKS_KEY);
    expect(first.pickedSense('es', 'banco')).toBe('bench');
    second.forgetPick('es', 'banco');
    browserTells(first.SENSE_PICKS_KEY);
    expect(first.pickedSense('es', 'banco')).toBeNull();
  });

  it('a book named in one has that title in the other', async () => {
    const first = await openTab();
    const second = await openTab();
    second.nameBook(book, 'Ratón Pérez');
    browserTells(first.BOOK_TITLES_KEY);
    expect(first.titleOf(book)).toBe('Ratón Pérez');
  });
});
