/** A book whose pack is made ready before its page is drawn never waits for the pack without end (24 Dec 2026). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/text/analysers/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/text/analysers/index')>()),
  isAnalyserLoaded: vi.fn(() => false),
  isAnalyserDownloaded: vi.fn(async () => true),
  analyserBytesStored: vi.fn(async () => 0),
  loadAnalyser: vi.fn(),
  analyserOpensKeptBook: vi.fn(),
}));
vi.mock('../src/text/analysers/kept-splits', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/text/analysers/kept-splits')>()), isKeptWhole: vi.fn() }));

import { packForKeptBook } from '../src/app/analysers';
import { CONVERTED_KEY } from '../src/app/marked-without-pack';
import { namingShownBook, noteShelfFile } from '../src/app/shown-book-name';
import { analyserOpensKeptBook, isAnalyserLoaded, loadAnalyser } from '../src/text/analysers/index';
import { isKeptWhole } from '../src/text/analysers/kept-splits';
import type { Book } from '../src/types';

const NEVER = new Promise<never>(() => {});
const LONG_MS = 60_000;

const onTheShelf = (id: string): Book => {
  const book = { title: id } as Book;
  noteShelfFile(book, { id, bytes: 10 });
  return book;
};

/** Whether the book may be shown at once, and after a minute. */
async function mayBeShown(book: Book): Promise<{ atOnce: boolean; inTheEnd: boolean }> {
  let ready = false;
  void packForKeptBook(book, 'ko').then(() => (ready = true));
  await vi.advanceTimersByTimeAsync(0);
  const atOnce = ready;
  await vi.advanceTimersByTimeAsync(LONG_MS);
  return { atOnce, inTheEnd: ready };
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' }));
  // The words saved before the pack was first used have been moved to its words already.
  localStorage.setItem(CONVERTED_KEY, JSON.stringify(['ko']));
  vi.mocked(isAnalyserLoaded).mockReturnValue(false);
  vi.mocked(isKeptWhole).mockResolvedValue(true);
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe('a book whose splits are all kept', () => {
  it('is shown without its pack when the device’s storage does not answer', async () => {
    vi.mocked(isKeptWhole).mockReturnValue(NEVER);
    expect(await mayBeShown(onTheShelf('a'))).toEqual({ atOnce: false, inTheEnd: true });
  });

  it('is shown without its splits when the pack in use does not open them', async () => {
    vi.mocked(isAnalyserLoaded).mockReturnValue(true);
    vi.mocked(analyserOpensKeptBook).mockReturnValue(NEVER);
    expect(await mayBeShown(onTheShelf('b'))).toEqual({ atOnce: false, inTheEnd: true });
  });

  it('is shown without its pack when that does not load, and a book opened next is not taken for it', async () => {
    vi.mocked(loadAnalyser).mockReturnValue(NEVER);
    const shown = packForKeptBook(onTheShelf('c'), 'ko');
    await vi.advanceTimersByTimeAsync(10);
    expect(namingShownBook(() => 'pack')()).toContain('c');
    await vi.advanceTimersByTimeAsync(LONG_MS);
    await shown;
    expect(loadAnalyser).toHaveBeenCalled();
    expect(namingShownBook(() => 'pack')()).toBeNull();
  });
});

it('a book not kept whole does not wait', async () => {
  vi.mocked(isKeptWhole).mockResolvedValue(false);
  expect(await mayBeShown(onTheShelf('d'))).toEqual({ atOnce: true, inTheEnd: true });
});
