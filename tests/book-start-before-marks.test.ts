// @vitest-environment node
// R21 B (lucia-8): "when you began" is taken before the first mark. A book's start is kept once its words are read,
// which can be after a first round of Sort or a first mark: each word then counts at the level it had at the book's
// first opening, rebuilt from the diary, so that a reader who began with nothing marked begins at 0%.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return { reader: { book: signal(null), sectionIndex: signal(0), sectionLengths: signal(null), progress: signal(null) } };
});
const today = new Map<string, number>([['el', 2], ['la', 2], ['casa', 1]]);

const { bookStart } = await import('../src/app/book-words');
const { sittings } = await import('../src/app/diary');
const { vocabulary } = await import('../src/vocab/vocabulary');
vi.spyOn(vocabulary, 'level').mockImplementation((_lang: string, word: string) => (today.get(word) ?? 0) as never);

const OPENED = Date.UTC(2026, 11, 2, 18);
const words = new Map([['el', 50], ['la', 30], ['casa', 10], ['reloj', 10]]);

describe("a book's start (R21 B)", () => {
  it('counts each word at its level before the first mark since the book was opened', () => {
    sittings.value = [
      {
        id: 's1', language: 'es', book: 'reloj', title: 'El reloj', start: OPENED + 60_000, end: OPENED + 600_000, startSection: 0, endSection: 0,
        // A first round of Sort gave el and la Known; casa was marked Learning one by one.
        words: [{ word: 'casa', from: 0, to: 1 }],
        bulk: [{ at: OPENED + 120_000, level: 2, words: ['el', 'la'] }],
      } as never,
    ];
    expect(bookStart(words, 'es')).toEqual({ known: 0.8, marked: 3 });
    expect(bookStart(words, 'es', OPENED)).toEqual({ known: 0, marked: 0 });
  });

  it('keeps marks made before the book was opened', () => {
    sittings.value = [];
    expect(bookStart(words, 'es', OPENED).known).toBe(0.8);
  });
});
