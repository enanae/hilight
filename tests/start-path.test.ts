/**
 * The start (story 23.2): with a book stored from the last visit the reading
 * screen comes first, with the book's title, and the start screen does not;
 * without one the start screen comes as before. index.html's frame, painted
 * before the script runs, makes the same choice.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeBook, ONE_BOOK_AT_A_TIME, openBookFile, openBookFiles, restoreLastBook } from '../src/app/open-book';
import '../src/app/actions';
import { openFailure } from '../src/app/open-failure';
import { OPENING_STEPS } from '../src/app/components/OpeningPage';
import { expectLastBook, LAST_TITLE_KEY, opening } from '../src/app/opening';
import { language, toasts } from '../src/app/state';
import { openEpub } from '../src/epub/epub';
import type { Book } from '../src/types';
import { loadBook, saveBook } from '../src/vocab/db';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

vi.mock('../src/epub/epub', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/epub/epub')>()), openEpub: vi.fn() }));
vi.mock('../src/vocab/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/vocab/db')>()),
  loadBook: vi.fn(),
  saveBook: vi.fn(async () => ({ id: 'x', removed: [] })),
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
      headedFor: () => null,
      progress: signal(null),
      close: () => void (book.value = null),
      setLanguage: vi.fn(),
      whenMarked: vi.fn(async () => {}),
      showLead: vi.fn(() => () => {}),
    }),
  };
});

const book = (title: string): Book => ({
  title,
  author: 'Someone',
  language: 'en',
  toc: [],
  sectionCount: 3,
  textBlocks: async () => ['Hola mundo'],
  section: async () => ({ index: 0, html: '', css: '' }),
  resolve: () => null,
  close: () => {},
});

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '');
  language.value = 'en';
  opening.value = null;
  seen.opening = [];
  closeBook();
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '');
});

describe('starting with a book stored from the last visit', () => {
  it('shows the reading screen with the title before the book is read, and the step', async () => {
    localStorage.setItem(LAST_TITLE_KEY, 'Cuentos');
    vi.mocked(loadBook).mockResolvedValue({ file: new File(['x'], 'book.epub'), name: 'book.epub', sectionIndex: 0, scrollFraction: 0 });
    vi.mocked(openEpub).mockResolvedValue(book('Cuentos de la selva'));
    expectLastBook();
    expect(opening.value).toEqual({ title: 'Cuentos', step: 'unpack', since: 0, first: true, file: { name: 'Cuentos', from: 'device', size: 0 } });
    await restoreLastBook();
    // Its place is kept: from unpacking straight to marking, with the file's name and size once it is read.
    expect(seen.opening).toEqual([{ title: 'Cuentos de la selva', step: 'mark', first: true, file: { name: 'book', from: 'device', size: 1 } }]);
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
  it('leaves a file chosen before the restore began alone (a slow phone, still loading the words)', async () => {
    let read: (b: unknown) => void = () => {};
    vi.mocked(openEpub).mockReturnValue(new Promise((resolve) => (read = resolve)) as never);
    vi.mocked(loadBook).mockResolvedValue(null);
    const chosen = openBookFile(new File(['x'], 'cuentos.epub'));
    await restoreLastBook();
    expect(opening.value).toMatchObject({ step: 'unpack', file: { name: 'cuentos', from: 'files' } });
    read(book('Cuentos'));
    await chosen;
  });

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
    expect(seen.opening).toEqual([{ title: 'Cuentos', step: 'mark', first: true, file: { name: 'cuentos', from: 'files', size: 1 } }]);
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
    document.documentElement.removeAttribute('data-top');
    document.documentElement.removeAttribute('data-older-picture');
    document.head.innerHTML = '<style>:root { --bg: #fbfaf7; --desk: #f0e7d4 }</style><meta name="theme-color" content="" />';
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

  it('gives the band behind the status bar the colour the app keeps there: the desk tone over a book, else the page', () => {
    const band = () => [document.documentElement.dataset.top, document.querySelector('meta[name="theme-color"]')?.getAttribute('content')];
    paint();
    expect(band()).toEqual([undefined, '#fbfaf7']);
    localStorage.setItem(LAST_TITLE_KEY, 'Cuentos');
    paint();
    expect(band()).toEqual(['desk', '#f0e7d4']);
  });

  it("glides from the older launch picture's edge only as an icon without a number is pressed", () => {
    localStorage.setItem(LAST_TITLE_KEY, 'Cuentos');
    const glides = (search: string, standalone: boolean) => {
      window.history.replaceState(null, '', `/hilight/${search}`);
      vi.stubGlobal('navigator', { standalone });
      paint();
      vi.unstubAllGlobals();
      return 'olderPicture' in document.documentElement.dataset;
    };
    expect(glides('', true)).toBe(true);
    expect(glides('', false)).toBe(false);
    // The number that new icons are given now.
    const { start_url: address } = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { start_url: string };
    expect(glides(address.slice(2), true)).toBe(false);
    window.history.replaceState(null, '', '/');
  });

  it('has letters enough for Safari to draw it before the script has come, none of them seen', () => {
    paint();
    expect(document.querySelector('.boot-letters')?.textContent?.length).toBeGreaterThan(200);
    expect(readFileSync('src/styles/loading.css', 'utf8')).toMatch(/\.boot-letters\s*\{[^}]*color:\s*transparent/);
  });

  it("says the step the app's first screen says, so that nothing changes when the app takes over", () => {
    paint();
    const steps = [...document.querySelectorAll('#boot-frame .hl-opening-steps li')].map((li) => li.textContent);
    // OpeningPage names the step it is at in words of its own: "Opening the book".
    expect(steps).toEqual(['Opening the book', OPENING_STEPS.start, OPENING_STEPS.mark]);
    expect(document.querySelector('#boot-frame .hl-opening-steps .now')?.textContent).toBe('Opening the book');
  });
});

describe('a book with no text, and several files at once', () => {
  beforeEach(() => {
    toasts.value = [];
    vi.mocked(openEpub).mockClear();
  });

  it('is not opened: the page says why, and no book is shown', async () => {
    vi.mocked(openEpub).mockResolvedValue({ ...book('Fotos'), textBlocks: async () => ['   ', '...'], section: async () => ({ html: '<img src="a.png"><img src="b.png">' }) } as never);
    await openBookFile(new File(['x'], 'fotos.epub'));
    expect(openFailure.value).toMatchObject({ cause: 'pictures', pictures: 6, file: { name: 'fotos.epub', kind: 'EPUB' } });
    expect(toasts.value).toEqual([]);
    expect(opening.value).toBeNull();
    expect(localStorage.getItem(LAST_TITLE_KEY)).toBeNull();
    expect(seen.opening).toEqual([]);
  });

  it('reads a PDF by its first bytes, even renamed, and says so when it has no text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await openBookFile(new File(['%PDF-1.7 ...'], 'libro.epub'));
    // Read as a PDF. Here pdf.js's worker cannot load (no such file in the test's page), and a reader that did not load
    // is not a damaged file (N-reading-02): the page says the internet is needed. e2e/file-types.e2e.mjs checks that a
    // damaged PDF in a real browser is called damaged.
    expect(openFailure.value).toMatchObject({ cause: 'offline', file: { name: 'libro.epub', kind: 'EPUB' } });
    expect(openFailure.value?.retry).toBeTypeOf('function');
    expect(openEpub).not.toHaveBeenCalled();
    expect(opening.value).toBeNull();
  });

  it('names a locked book', async () => {
    vi.mocked(openEpub).mockRejectedValue(Object.assign(new Error('locked'), { name: 'LockedBookError' }));
    await openBookFile(new File(['PK'], 'cerrado.epub'));
    expect(openFailure.value).toMatchObject({ cause: 'locked', file: { name: 'cerrado.epub' } });
    expect(toasts.value).toEqual([]);
  });

  it('says when there is no room for the book, and Try again keeps it once there is', async () => {
    vi.mocked(openEpub).mockResolvedValue(book('Grande'));
    vi.mocked(saveBook).mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
    await openBookFile(new File(['PK'], 'grande.epub'));
    await vi.waitFor(() => expect(openFailure.value?.cause).toBe('full'));
    expect(await openFailure.value!.retry!()).toBe(true);
    expect(saveBook).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'grande.epub' }), expect.any(Function));
  });

  it('a file chosen after a damaged one: what was said about that one goes', async () => {
    vi.mocked(openEpub).mockRejectedValueOnce(new Error('bad zip'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await openBookFile(new File(['PK'], 'roto.epub'));
    expect(toasts.value.map((t) => t.kind)).toEqual(['error']);
    await openBookFile(new File(['hello'], 'notes.docx'));
    expect(toasts.value).toEqual([]);
    expect(openFailure.value?.cause).toBe('other');
  });

  it('a file chosen after a failure takes its place', async () => {
    await openBookFile(new File(['hello'], 'a.docx'));
    expect(openFailure.value?.cause).toBe('other');
    vi.mocked(openEpub).mockResolvedValue(book('Bueno'));
    await openBookFile(new File(['PK'], 'bueno.epub'));
    expect(openFailure.value).toBeNull();
  });

  it('opens the first of two files and says that only one opens', async () => {
    vi.mocked(openEpub).mockResolvedValue(book('Primero'));
    openBookFiles([new File(['x'], 'uno.epub'), new File(['y'], 'dos.epub')]);
    expect(toasts.value.map((t) => t.message)).toEqual([ONE_BOOK_AT_A_TIME]);
    await vi.waitFor(() => expect(localStorage.getItem(LAST_TITLE_KEY)).toBe('Primero'));
    expect(vi.mocked(openEpub)).toHaveBeenCalledTimes(1);
  });

  it('takes one file without a notice, and none without one', async () => {
    openBookFiles([]);
    expect(vi.mocked(openEpub)).not.toHaveBeenCalled();
    vi.mocked(openEpub).mockResolvedValue(book('Solo'));
    openBookFiles([new File(['x'], 'solo.epub')]);
    expect(toasts.value).toEqual([]);
    await vi.waitFor(() => expect(localStorage.getItem(LAST_TITLE_KEY)).toBe('Solo'));
  });
});
