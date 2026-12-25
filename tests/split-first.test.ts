/** A very long Korean book is split before it is shown only when the device's storage can keep the splits (24 Dec 2026). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../src/text/analysers/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/text/analysers/index')>()),
  isAnalyserLoaded: vi.fn(() => false),
  isAnalyserDownloaded: vi.fn(async () => true),
  analyserBytesStored: vi.fn(async () => 0),
  bookSplitterFor: vi.fn(async () => ({ kept: {} })),
}));
vi.mock('../src/text/analysers/split-ahead', () => ({ isSplitWhole: vi.fn(), splitAhead: vi.fn(async () => {}) }));
vi.mock('../src/text/analysers/kept-splits', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/text/analysers/kept-splits')>()), isKeptWhole: vi.fn() }));

import { noteShelfFile } from '../src/app/shown-book-name';
import { beginSplitFirst } from '../src/app/split-first';
import { PACK_STANDSTILL_SECONDS } from '../src/app/analysers';
import { analyserStates } from '../src/app/state';
import { isKeptWhole } from '../src/text/analysers/kept-splits';
import { isSplitWhole, splitAhead } from '../src/text/analysers/split-ahead';
import type { Book } from '../src/types';

const NEVER = new Promise<never>(() => {});
const LONG_MS = 60_000;

/** A book on the shelf of as many characters. */
function bookOf(characters: number): Book {
  const book = { title: '책', sectionCount: 1, textBlocks: async () => ['가'.repeat(characters)] } as unknown as Book;
  noteShelfFile(book, { id: String(characters), bytes: characters });
  return book;
}

/** Whether the book is split first; undefined when that is not settled within a minute. */
async function isSplitFirst(book: Book): Promise<boolean | undefined> {
  let first: boolean | undefined;
  void beginSplitFirst(book, 'ko', () => false).then((split) => (first = split !== null));
  await vi.advanceTimersByTimeAsync(LONG_MS);
  return first;
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' }));
  vi.mocked(isKeptWhole).mockResolvedValue(false);
  vi.mocked(isSplitWhole).mockResolvedValue(false);
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

it('a very long book is split first, a shorter one is not', async () => {
  expect(await isSplitFirst(bookOf(400_000))).toBe(true);
  expect(await isSplitFirst(bookOf(200_000))).toBe(false);
});

it('a book split already is not', async () => {
  vi.mocked(isSplitWhole).mockResolvedValue(true);
  expect(await isSplitFirst(bookOf(400_000))).toBe(false);
});

it('a book is shown when the storage does not answer whether it was split', async () => {
  vi.mocked(isSplitWhole).mockReturnValue(NEVER);
  expect(await isSplitFirst(bookOf(400_000))).toBe(false);
  vi.mocked(isKeptWhole).mockReturnValue(NEVER);
  expect(await isSplitFirst(bookOf(400_001))).toBe(false);
});

it('a book is shown when its split stops getting further, and not before', async () => {
  let progress: (fraction: number) => void = () => {};
  vi.mocked(splitAhead).mockImplementation((_splitter, _texts, _words, onProgress) => {
    progress = onProgress;
    return NEVER;
  });
  let shown = false;
  void beginSplitFirst(bookOf(400_000), 'ko', () => false).then((split) => split?.done.then(() => (shown = true)));
  const almost = (PACK_STANDSTILL_SECONDS - 5) * 1000;
  await vi.advanceTimersByTimeAsync(almost);
  progress(0.5);
  await vi.advanceTimersByTimeAsync(almost);
  expect(shown).toBe(false);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(shown).toBe(true);
  // A late answer from it does not move the bar of the pack loaded since.
  progress(0.9);
  expect(analyserStates.value['ko']).toEqual({ kind: 'loading', progress: 0 });
});
