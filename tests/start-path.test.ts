/**
 * The start (story 23.2): with a book stored from the last visit the reading
 * screen comes first, with the book's title, and the start screen does not;
 * without one the start screen comes as before. index.html's frame, painted
 * before the script runs, makes the same choice.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeBook, openBookFile, restoreLastBook } from '../src/app/actions';
import { OPENING_STEPS } from '../src/app/components/ReaderArea';
import { expectLastBook, LAST_TITLE_KEY, opening } from '../src/app/opening';
import { language } from '../src/app/state';
import { openEpub } from '../src/epub/epub';
import type { Book } from '../src/types';
import { loadBook } from '../src/vocab/db';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

vi.mock('../src/epub/epub', () => ({ openEpub: vi.fn() }));
vi.mock('../src/vocab/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/vocab/db')>()),
  loadBook: vi.fn(),
  saveBook: vi.fn(async () => {}),
  clearBook: vi.fn(async () => {}),
}));
const { seen } = vi.hoisted(() => ({ seen: { opening: [] as unknown[] } }));
vi.mock('../src/reader/reader', async () => {
  const { signal } = await import('@preact/signals');
  const { opening: open } = await import('../src/app/opening');
  const book = signal<Book | null>(null);
  return {
    sectionNoun: () => 'chapter',
    createReader: () => ({
      book,
      busy: signal(false),
      open: vi.fn(async (opened: Book) => {
        // What the reading screen shows while the book is read.
        seen.opening.push(open.value);
        book.value = opened;
      }),
      position: () => ({ sectionIndex: 0, scrollFraction: 0 }),
      close: () => void (book.value = null),
      review: { exit: () => {} },
      setLanguage: vi.fn(),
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
  opening.value = null;
  seen.opening = [];
  closeBook();
  localStorage.clear();
});

describe('starting with a book stored from the last visit', () => {
  it('shows the reading screen with the title before the book is read, and the step', async () => {
    localStorage.setItem(LAST_TITLE_KEY, 'Cuentos');
    vi.mocked(loadBook).mockResolvedValue({ file: new File(['x'], 'book.epub'), name: 'book.epub', sectionIndex: 0, scrollFraction: 0 });
    vi.mocked(openEpub).mockResolvedValue(book('Cuentos de la selva'));
    expectLastBook();
    expect(opening.value).toEqual({ title: 'Cuentos', step: 'unpack', first: true });
    await restoreLastBook();
    expect(seen.opening).toEqual([{ title: 'Cuentos de la selva', step: 'read', first: true }]);
    expect(opening.value).toBeNull();
    // The title is kept for the next start.
    expect(localStorage.getItem(LAST_TITLE_KEY)).toBe('Cuentos de la selva');
  });

  it('goes to the start screen and forgets the title when the book itself is gone', async () => {
    localStorage.setItem(LAST_TITLE_KEY, 'Cuentos');
    vi.mocked(loadBook).mockResolvedValue(null);
    expectLastBook();
    await restoreLastBook();
    expect(opening.value).toBeNull();
    expect(localStorage.getItem(LAST_TITLE_KEY)).toBeNull();
  });

  it('goes to the start screen when the stored book cannot be read', async () => {
    localStorage.setItem(LAST_TITLE_KEY, 'Cuentos');
    vi.mocked(loadBook).mockResolvedValue({ file: new File(['x'], 'book.epub'), name: 'book.epub', sectionIndex: 0, scrollFraction: 0 });
    vi.mocked(openEpub).mockRejectedValue(new Error('damaged'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expectLastBook();
    await restoreLastBook();
    expect(opening.value).toBeNull();
    expect(localStorage.getItem(LAST_TITLE_KEY)).toBeNull();
  });
});

describe('starting with no stored book', () => {
  it('keeps the start screen', async () => {
    vi.mocked(loadBook).mockResolvedValue(null);
    expectLastBook();
    expect(opening.value).toBeNull();
    await restoreLastBook();
    expect(opening.value).toBeNull();
  });

  it('shows the steps while a chosen file opens, and forgets the title when the book is closed', async () => {
    vi.mocked(openEpub).mockResolvedValue(book('Cuentos'));
    await openBookFile(new File(['x'], 'cuentos.epub'));
    expect(seen.opening).toEqual([{ title: 'Cuentos', step: 'read', first: true }]);
    expect(opening.value).toBeNull();
    expect(localStorage.getItem(LAST_TITLE_KEY)).toBe('Cuentos');
    closeBook();
    expect(localStorage.getItem(LAST_TITLE_KEY)).toBeNull();
  });
});

describe('a file chosen while the stored book is still being looked for', () => {
  it('keeps its title and its screen when the look finds nothing', async () => {
    let answer!: (value: null) => void;
    vi.mocked(loadBook).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    vi.mocked(openEpub).mockResolvedValue(book('Cuentos'));
    const restoring = restoreLastBook();
    await openBookFile(new File(['x'], 'cuentos.epub'));
    answer(null);
    await restoring;
    expect(localStorage.getItem(LAST_TITLE_KEY)).toBe('Cuentos');
  });
});

describe("index.html's frame before the script", () => {
  const html = readFileSync('index.html', 'utf8');
  const body = /<body>([\s\S]*)<\/body>/.exec(html)![1]!;
  const script = /<script>([\s\S]*?hilight-last-title[\s\S]*?)<\/script>/.exec(body)![1]!;

  function paint(): void {
    document.documentElement.removeAttribute('data-boot');
    document.body.innerHTML = body.replace(/<script[\s\S]*?<\/script>/g, '');
    new Function(script)();
  }

  it('is the reading screen with the stored title when a book was open', () => {
    localStorage.setItem(LAST_TITLE_KEY, 'Cuentos <b>');
    paint();
    expect(document.documentElement.dataset.boot).toBe('book');
    expect([...document.querySelectorAll('#boot-frame .boot-title')].map((e) => e.textContent)).toEqual(['Cuentos <b>', 'Cuentos <b>']);
  });

  it('is the start screen otherwise', () => {
    paint();
    expect(document.documentElement.dataset.boot).toBeUndefined();
  });

  it("says the step the app's first screen says, so that nothing changes when the app takes over", () => {
    paint();
    expect(document.querySelector('#boot-frame .hl-loading-step')?.textContent).toBe(OPENING_STEPS.unpack);
  });
});
