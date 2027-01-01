import { renderHook, waitFor } from '@testing-library/preact';
import { expect, it } from 'vitest';
import { useBookScan, type Scan } from '../src/app/components/vocab/use-book-scan';
import type { Book } from '../src/types';

const BOOK: Book = {
  title: 'Test',
  author: 'Someone',
  language: 'es',
  toc: [],
  sectionCount: 1,
  section: async (index) => ({ index, html: '', css: '' }),
  textBlocks: async () => ['La casa es grande.'],
  resolve: () => null,
  close: () => {},
};

// The panel said "No readable words were found in this book" while the read had not begun (30 Dec 2026).
it('is under way from the first drawing until the book is read', async () => {
  const drawn: (Scan | null)[] = [];
  const { result } = renderHook(() => {
    const scan = useBookScan(true, BOOK, 'es', 0);
    drawn.push(scan);
    return scan;
  });
  expect(drawn[0]).toMatchObject({ progress: 0, index: null });
  await waitFor(() => expect(result.current?.index?.words.size).toBeGreaterThan(0));
});
