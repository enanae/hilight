import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SavedPhrase } from '../src/phrases/db';
import type { Book } from '../src/types';

const pause = vi.fn(async () => {});
vi.mock('../src/reader/slices', async (original) => ({ ...(await original<object>()), slicePauses: () => pause }));
const { shapesInBook } = await import('../src/phrases/also-seen');

const phrase: SavedPhrase = { language: 'es', id: 'tomar decisión', text: 'tomar decisión', words: ['tomar', 'decisión'], translation: null, sentence: null, book: null, level: 1, saved: '' };
const bookOf = (blocks: string[]) => ({ title: 'T', author: 'A', language: 'es', toc: [], sectionCount: 1, section: async () => ({ html: '' }), textBlocks: async () => blocks, resolve: () => null, close: () => undefined }) as unknown as Book;

afterEach(() => pause.mockReset());

describe('the other forms of a phrase in a long chapter', () => {
  const blocks = ['Hay que tomar la decisión hoy.', 'Nada más.', 'Todo sigue igual.'];

  it('are looked for with a turn for the page after each paragraph', async () => {
    const shapes = await shapesInBook(bookOf(blocks), 'es', phrase, (word) => word);
    expect(shapes.map((shape) => shape.text)).toEqual(['tomar la decisión']);
    expect(pause).toHaveBeenCalledTimes(blocks.length);
  });

  it('are no longer looked for once the reader has left the page', async () => {
    const leaving = new AbortController();
    pause.mockImplementation(async () => leaving.abort());
    const shapes = await shapesInBook(bookOf(blocks), 'es', phrase, (word) => word, leaving.signal);
    expect(shapes.map((shape) => shape.text)).toEqual(['tomar la decisión']);
    expect(pause).toHaveBeenCalledTimes(1);
  });
});
