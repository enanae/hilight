import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SavedPhrase } from '../src/phrases/db';
import type { Book } from '../src/types';

const pause = vi.fn(async () => {});
vi.mock('../src/reader/slices', async (original) => ({ ...(await original<object>()), slicePauses: () => pause }));
const { shapesInBook } = await import('../src/phrases/also-seen');
const { readBook } = await import('../src/vocab/book-scan');

const phrase: SavedPhrase = { language: 'es', id: 'tomar decisión', text: 'tomar decisión', words: ['tomar', 'decisión'], translation: null, sentence: null, book: null, level: 1, saved: '' };
const bookOf = (blocks: string[]) => ({ title: 'T', author: 'A', language: 'es', toc: [], sectionCount: 1, section: async () => ({ html: '' }), textBlocks: async () => blocks, resolve: () => null, close: () => undefined }) as unknown as Book;

afterEach(() => pause.mockReset());

describe('the other forms of a phrase in a long chapter', () => {
  const blocks = ['Hay que tomar la decisión hoy.', 'Nada más.', 'Todo sigue igual.'];

  const text = { book: bookOf(blocks), language: 'es', splitting: 0 };

  it('are looked for only in the paragraphs that hold its words, with a turn for the page after each', async () => {
    await readBook(text);
    pause.mockClear();
    const shapes = await shapesInBook(text, phrase, (word) => word);
    expect(shapes.map((shape) => shape.text)).toEqual(['tomar la decisión']);
    // One turn while the book's words are asked about, one after the paragraph that holds the phrase's words.
    expect(pause).toHaveBeenCalledTimes(2);
  });

  it('are no longer looked for once the reader has left the page', async () => {
    await readBook(text);
    const leaving = new AbortController();
    pause.mockImplementation(async () => leaving.abort());
    expect(await shapesInBook(text, phrase, (word) => word, leaving.signal)).toEqual([]);
  });
});
