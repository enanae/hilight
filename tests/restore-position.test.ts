import { beforeEach, describe, expect, it, vi } from 'vitest';
import { restoreLastBook } from '../src/app/open-book';
import '../src/app/actions';
import { keptPlace } from '../src/app/kept-place';
import { language, rememberedPosition, rememberPosition } from '../src/app/state';
import { openEpub } from '../src/epub/epub';
import type { Book } from '../src/types';
import { loadBook } from '../src/vocab/db';

const { openedAt } = vi.hoisted(() => ({ openedAt: { value: undefined as unknown } }));

vi.mock('../src/epub/epub', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/epub/epub')>()), openEpub: vi.fn() }));
vi.mock('../src/vocab/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/vocab/db')>()),
  loadBook: vi.fn(),
}));
vi.mock('../src/reader/reader', async () => {
  const { signal } = await import('@preact/signals');
  const book = signal<Book | null>(null);
  return {
    createReader: () => ({
      book,
      busy: signal(false),
      progress: signal(null),
      sectionLengths: signal(null),
      open: vi.fn(async (opened: Book, _language: string, at?: unknown) => {
        book.value = opened;
        openedAt.value = at;
      }),
      position: () => ({ sectionIndex: 0, scrollFraction: 0 }),
      headedFor: () => null,
      close: () => void (book.value = null),
      setLanguage: vi.fn(),
      // A reader with no words yet is asked "Before you start" again after the book is restored (offerSetupAgain).
      whenMarked: async () => {},
    }),
  };
});

const book = (title: string): Book => ({
  title,
  author: 'Someone',
  language: 'en',
  toc: [],
  sectionCount: 3,
  textBlocks: async () => [],
  section: async () => ({ index: 0, html: '', css: '' }),
  resolve: () => null,
  close: () => {},
});

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  localStorage.clear();
  language.value = 'en';
  openedAt.value = undefined;
  // The stored book's record, written when the chapter was opened.
  vi.mocked(loadBook).mockResolvedValue({ file: new File(['x'], 'book.epub'), name: 'book.epub', sectionIndex: 1, scrollFraction: 0.04 });
});

describe('reopening the last book after a reload', () => {
  it('goes to the place kept for the book, which is written at once, over the stored record', async () => {
    vi.mocked(openEpub).mockResolvedValue(book('Cuentos'));
    rememberPosition('Cuentos\nSomeone', { sectionIndex: 1, scrollFraction: 0.64 });
    await restoreLastBook();
    expect(openedAt.value).toEqual({ sectionIndex: 1, scrollFraction: 0.64 });
  });

  it('keeps the place left by a jump as the reader’s place, and opens without one that is damaged', async () => {
    const left = { place: { sectionIndex: 0, scrollFraction: 0.2 }, label: 'Uno', path: [0], done: 0.2, progress: 0.1 };
    vi.mocked(openEpub).mockResolvedValue(book('Cuentos'));
    rememberPosition('Cuentos\nSomeone', { sectionIndex: 2, scrollFraction: 0, left });
    await restoreLastBook();
    expect(openedAt.value).toEqual({ sectionIndex: 2, scrollFraction: 0, left });
    expect(keptPlace.value).toEqual(left);
    localStorage.setItem('hilight-book-positions', JSON.stringify([{ book: 'Cuentos\nSomeone', sectionIndex: 2, scrollFraction: 0, left: { place: { sectionIndex: -1 } } }]));
    expect(rememberedPosition('Cuentos\nSomeone')).toEqual({ sectionIndex: 2, scrollFraction: 0 });
    keptPlace.value = null;
  });

  it("goes to the stored record's place when no place is kept for the book", async () => {
    vi.mocked(openEpub).mockResolvedValue(book('Cuentos'));
    rememberPosition('Other\nSomeone', { sectionIndex: 2, scrollFraction: 0.5 });
    await restoreLastBook();
    expect(openedAt.value).toEqual({ sectionIndex: 1, scrollFraction: 0.04 });
  });
});
