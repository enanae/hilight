import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { textLengthStore } from '../src/app/state';
import { createReader, type Reader } from '../src/reader/reader';
import { measureSections, textProgress, type TextLengthStore } from '../src/reader/text-lengths';
import type { Book, Section } from '../src/types';
import type { Vocabulary } from '../src/vocab/vocabulary';

beforeAll(() => {
  globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS;
});

/** 20 short title pages, then 5 long chapters: by files chapter 1 is 80% through. */
const TEXTS = [...Array.from({ length: 20 }, (_, i) => `Title ${i}`), ...Array.from({ length: 5 }, (_, i) => `Chapter ${i} `.repeat(500))];

function fakeBook(texts = TEXTS, title = 'Lengths'): Book {
  return {
    title,
    author: 'A',
    language: 'en',
    toc: [],
    sectionCount: texts.length,
    section: async (index: number): Promise<Section> => ({ index, html: `<p>${texts[index]}</p>`, css: '' }),
    textBlocks: vi.fn(async (index: number) => [texts[index]!]),
    resolve: () => null,
    close: () => {},
  };
}

const vocabulary = {
  load: async () => {},
  level: () => 0,
  levelWord: (_language: string, word: string) => word,
  saved: () => [],
  eachSaved: () => [],
  changedAt: () => undefined,
  set: async () => [],
  importRows: async () => 0,
  exportRows: () => [],
  couldNotRead: () => false,
  inMemory: () => false,
  apart: () => [],
  matchForms: async () => {},
  subscribe: () => () => {},
} satisfies Vocabulary;

/** Wait until the background measuring has finished (it yields between files). */
async function settle(reader: Reader): Promise<void> {
  await vi.waitFor(() => expect(reader.progress.value).not.toBeNull());
}

describe('textProgress', () => {
  it('counts the text before the place, not the files', () => {
    const lengths = [10, 10, 10, 970];
    expect(textProgress(lengths, 3, 0)).toBeCloseTo(0.03);
    expect(textProgress(lengths, 3, 0.5)).toBeCloseTo(0.515);
    expect(textProgress(lengths, 3, 1)).toBe(1);
  });

  it('is null for a book with no text', () => {
    expect(textProgress([0, 0], 1, 0.5)).toBeNull();
  });
});

describe('measureSections', () => {
  it('measures each file once, a file that fails counting 0', async () => {
    const book = fakeBook(['abc', 'de', 'f']);
    vi.mocked(book.textBlocks).mockImplementation(async (i) => {
      if (i === 1) throw new Error('broken');
      return [['abc', 'de', 'f'][i]!, 'gh'];
    });
    expect(await measureSections(book, new AbortController().signal)).toEqual([5, 0, 3]);
    expect(book.textBlocks).toHaveBeenCalledTimes(3);
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    const book = fakeBook();
    const measured = measureSections(book, controller.signal);
    controller.abort();
    expect(await measured).toBeNull();
    expect(vi.mocked(book.textBlocks).mock.calls.length).toBeLessThan(TEXTS.length);
  });
});

describe('the reader’s percentage', () => {
  let reader: Reader;
  let store: TextLengthStore & { saved: Map<Book, number[]> };

  beforeEach(() => {
    const saved = new Map<Book, number[]>();
    store = { saved, load: (book) => saved.get(book) ?? null, save: (book, lengths) => void saved.set(book, lengths) };
    reader = createReader({ vocabulary, onDefine: () => {}, textLengths: store });
  });

  afterEach(() => reader.close());

  it('is unknown while the book is measured, then counts text: chapter 1 after 20 title pages is near 0%', async () => {
    await reader.open(fakeBook(), 'en', { sectionIndex: 20, scrollFraction: 0 });
    expect(reader.progress.value).toBeNull();
    await settle(reader);
    expect(reader.progress.value!).toBeLessThan(0.01);
    await reader.goTo({ sectionIndex: 22, fragment: null });
    expect(reader.progress.value!).toBeCloseTo(0.4, 1);
  });

  it('keeps the lengths, so a book opened again has its percentage at once', async () => {
    const book = fakeBook();
    await reader.open(book, 'en');
    await settle(reader);
    expect(store.saved.get(book)).toHaveLength(TEXTS.length);
    reader.close();
    vi.mocked(book.textBlocks).mockClear();
    await reader.open(book, 'en', { sectionIndex: 24, scrollFraction: 0 });
    expect(reader.progress.value!).toBeCloseTo(0.8, 1);
    expect(book.textBlocks).not.toHaveBeenCalled();
  });

  it('a book closed while measuring is not measured on', async () => {
    const book = fakeBook();
    await reader.open(book, 'en');
    reader.close();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(store.saved.size).toBe(0);
    expect(reader.progress.value).toBeNull();
  });

  it('a book with only pictures counts files', async () => {
    reader = createReader({ vocabulary, onDefine: () => {} });
    await reader.open(fakeBook(['', '', '', '']), 'en', { sectionIndex: 2, scrollFraction: 0 });
    await settle(reader);
    expect(reader.progress.value).toBe(0.5);
  });
});

describe('the stored lengths', () => {
  beforeEach(() => localStorage.clear());

  it('are kept per book and ignored for another edition with a different number of files', () => {
    textLengthStore.save(fakeBook(['a', 'b']), [1, 1]);
    expect(textLengthStore.load(fakeBook(['x', 'y']))).toEqual([1, 1]);
    expect(textLengthStore.load(fakeBook(['x', 'y', 'z']))).toBeNull();
    expect(textLengthStore.load(fakeBook(['a', 'b'], 'Other'))).toBeNull();
  });

  it('keep the 200 books opened last, and drop malformed entries', () => {
    for (let i = 0; i < 205; i++) textLengthStore.save(fakeBook(['a'], `Book ${i}`), [i]);
    const stored = JSON.parse(localStorage.getItem('hilight-book-text-lengths')!) as unknown[];
    expect(stored).toHaveLength(200);
    expect(textLengthStore.load(fakeBook(['a'], 'Book 0'))).toBeNull();
    localStorage.setItem('hilight-book-text-lengths', JSON.stringify([{ book: 'Bad\nA', lengths: [-1] }, { book: 'Good\nA', lengths: [3] }]));
    expect(textLengthStore.load(fakeBook(['a'], 'Bad'))).toBeNull();
    expect(textLengthStore.load(fakeBook(['a'], 'Good'))).toEqual([3]);
  });
});
