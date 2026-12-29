/** Which places of the open book have been read: up to the end of the page on screen, and the chapters ticked as read further on. */
import { expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import type { Book } from '../src/types';

const toc = [0, 1, 2, 3].map((section) => ({ label: `${section + 1}`, section, children: [] }));
const book = { title: 'Libro', author: '', toc, sectionCount: 4 } as unknown as Book;
let span: { to: number } | null = { to: 0.4 };
vi.mock('../src/app/book-reader', () => ({ reader: { book: signal(book), sectionIndex: signal(1), screenSpan: () => span, placeInSection: () => 0.1 } }));

const { pagesRead, readUpToThisPage } = await import('../src/app/pages-read');

it('counts the section open now up to the end of the page on screen', () => {
  const isRead = readUpToThisPage();
  expect([isRead(0, 0.9), isRead(1, 0.4), isRead(1, 0.41), isRead(2, 0)]).toEqual([true, true, false, false]);
});

it('counts it up to the place in the section while the page is not laid out', () => {
  span = null;
  const isRead = readUpToThisPage();
  expect([isRead(1, 0.1), isRead(1, 0.2)]).toEqual([true, false]);
});

it("counts all of the section open now for a card's sentence", () => {
  expect([0, 1, 2].map((section) => pagesRead().some((pages) => pages(section)))).toEqual([true, true, false]);
});
