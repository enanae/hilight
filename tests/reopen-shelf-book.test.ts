/**
 * The book open at the last visit, from the shelf (code health week, 23 Dec 2026; see open-book.test.ts). In a file of
 * its own: once a file was chosen in a visit, the last book is not reopened. start-path.test.ts has the title shown
 * meanwhile, restore-position.test.ts the places kept outside the shelf.
 */
import { signal } from '@preact/signals';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '../src/types';

vi.mock('../src/epub/epub', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/epub/epub')>()), openEpub: vi.fn() }));
vi.mock('../src/reader/reader', () => {
  const book = signal<Book | null>(null);
  return {
    createReader: () => ({
      book,
      busy: signal(false),
      progress: signal(null),
      open: vi.fn(async (opened: Book) => void (book.value = opened)),
      position: () => ({ sectionIndex: 0, scrollFraction: 0 }),
      close: () => void (book.value = null),
      setLanguage: vi.fn(),
      whenMarked: async () => {},
      showLead: () => () => {},
    }),
  };
});

const { reader } = await import('../src/app/book-reader');
const { openBookFile, restoreLastBook } = await import('../src/app/open-book');
await import('../src/app/actions');
const { language, rememberBookLanguage, rememberPosition, toasts } = await import('../src/app/state');
const { opening } = await import('../src/app/opening');
const { openOnShelf } = await import('../src/app/shelf');
const { openEpub } = await import('../src/epub/epub');
const { vocabulary } = await import('../src/vocab/vocabulary');
const { saveBook, shelfBooks } = await import('../src/vocab/db');

const ID = 'Cuentos\nAutora';
const book: Book = {
  title: 'Cuentos',
  author: 'Autora',
  language: 'es',
  toc: [],
  sectionCount: 4,
  textBlocks: async () => ['Había una vez una casa.'],
  section: async (index) => ({ index, html: '<p>Había una vez una casa.</p>', css: '' }),
  resolve: () => null,
  close: () => {},
};

beforeEach(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  localStorage.clear();
  localStorage.setItem('hilight-sort-first-shown', JSON.stringify(['es']));
  language.value = 'es';
  toasts.value = [];
  openOnShelf.value = null;
  reader.close();
  vi.mocked(openEpub).mockReset();
  await saveBook({ id: ID, name: 'cuentos.epub', title: 'Cuentos', author: 'Autora', language: 'es', sectionCount: 4, sectionIndex: 2, scrollFraction: 0.5, file: new Blob(['PKcuentos']) });
});

describe('the last book, at the next visit', () => {
  it('opens from its kept bytes where the shelf says it was left, and is known to be on the shelf', async () => {
    vi.mocked(openEpub).mockResolvedValue(book);
    await restoreLastBook();
    expect(await (vi.mocked(openEpub).mock.calls[0]![0] as Blob).text()).toBe('PKcuentos');
    expect(reader.open).toHaveBeenLastCalledWith(book, 'es', { sectionIndex: 2, scrollFraction: 0.5, textOffset: undefined });
    expect(openOnShelf.value).toEqual({ book, id: ID });
    expect(opening.value).toBeNull();
  });

  it('is read in its own language when HiLight was closed while a book in another was opening (25 Dec 2026)', async () => {
    language.value = 'ja';
    vi.mocked(openEpub).mockResolvedValue(book);
    await restoreLastBook();
    expect(language.value).toBe('es');
    expect(reader.open).toHaveBeenLastCalledWith(book, 'es', expect.anything());
  });

  it('is read in the language the reader chose for it, not the one it was kept in', async () => {
    rememberBookLanguage(ID, 'pt');
    vi.mocked(openEpub).mockResolvedValue(book);
    await restoreLastBook();
    expect(language.value).toBe('pt');
  });

  it('opens at its start when its kept place is beyond its end', async () => {
    vi.mocked(openEpub).mockResolvedValue(book);
    rememberPosition(ID, { sectionIndex: 40, scrollFraction: 0 });
    await restoreLastBook();
    expect(reader.open).toHaveBeenLastCalledWith(book, 'es', undefined);
  });

  it('that cannot be read any more is taken off the shelf, with one message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(openEpub).mockRejectedValue(new Error('damaged'));
    await restoreLastBook();
    expect(toasts.value.map((t) => t.kind)).toEqual(['error']);
    expect(reader.book.value).toBeNull();
    expect(opening.value).toBeNull();
    await vi.waitFor(async () => expect(await shelfBooks()).toEqual([]));
  });

  // Last in this file: once a file was chosen in a visit, the last book is not reopened.
  it('gives way to a file chosen while the saved words are still being read (23 Dec 2026)', async () => {
    const chosen: Book = { ...book, title: 'Otro' };
    vi.mocked(openEpub).mockResolvedValueOnce(book).mockResolvedValue(chosen);
    let wordsAreRead = () => {};
    const load = vi.spyOn(vocabulary, 'load').mockImplementationOnce(() => new Promise((resolve) => (wordsAreRead = resolve)));
    const restored = restoreLastBook();
    await vi.waitFor(() => expect(load).toHaveBeenCalled());
    await openBookFile(new File(['PKotro'], 'otro.epub'));
    wordsAreRead();
    await restored;
    expect(reader.book.value).toBe(chosen);
    expect(opening.value).toBeNull();
  });
});
