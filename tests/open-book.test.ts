/**
 * Opening a book, from the file chosen to the page shown and the book on the shelf (code health week, 23 Dec 2026):
 * what actions.ts does today, written down before that code moves to a file of its own. The shelf is the real one in
 * the tests' database, and text files and subtitles are really made into books; only the reader is a stand-in.
 * start-path.test.ts and reopen-shelf-book.test.ts have the start of a visit, editions.test.ts another edition's place, analyser-app.test.tsx the
 * question about a word list; PDF and Kindle files need a browser (e2e/file-types.e2e.mjs).
 */
import { signal, type Signal } from '@preact/signals';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book } from '../src/types';

vi.mock('../src/epub/epub', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/epub/epub')>();
  return { ...actual, openEpub: vi.fn(actual.openEpub) };
});
vi.mock('../src/vocab/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/vocab/db')>();
  return {
    ...actual,
    putBackShelfBook: vi.fn(actual.putBackShelfBook),
    saveBook: vi.fn(actual.saveBook),
    saveBookPosition: vi.fn(actual.saveBookPosition),
    shelfBookFile: vi.fn(actual.shelfBookFile),
  };
});
vi.mock('../src/app/copies', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/app/copies')>()), openCopyFile: vi.fn(async () => true) }));
vi.mock('../src/app/edition-places', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/edition-places')>();
  return { ...actual, carriedPlace: vi.fn(actual.carriedPlace) };
});
vi.mock('../src/text/vietnamese-words', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/text/vietnamese-words')>()), loadVietnameseWords: vi.fn(async () => false) }));
vi.mock('../src/app/give-back-levels', () => ({ giveBackMovedLevels: vi.fn(async () => {}) }));
vi.mock('../src/app/fold-patterns', () => ({ foldPhrasesIntoPatterns: vi.fn(async () => {}) }));
/** The place of the chapter still loading, as the real reader tells it. */
const headed = vi.hoisted(() => ({ value: null as { sectionIndex: number; scrollFraction: number; fragment?: string } | null }));
vi.mock('../src/reader/reader', () => {
  const book = signal<Book | null>(null);
  const place = { value: { sectionIndex: 0, scrollFraction: 0 } as { sectionIndex: number; scrollFraction: number; textOffset?: number } };
  return {
    sectionNoun: () => 'chapter',
    createReader: () => ({
      book,
      busy: signal(false),
      marking: signal(false),
      sectionIndex: signal(0),
      partLabel: signal('Capítulo 1'),
      progress: signal(0.25),
      sectionLengths: signal(null),
      open: vi.fn(async (opened: Book, _language: string, at?: typeof place.value) => {
        book.value = opened;
        place.value = at ?? { sectionIndex: 0, scrollFraction: 0 };
      }),
      goTo: vi.fn(async (location: { sectionIndex: number }) => void (place.value = { sectionIndex: location.sectionIndex, scrollFraction: 0 })),
      position: () => place.value,
      headedFor: () => headed.value,
      close: () => void (book.value = null),
      setLanguage: vi.fn(),
      whenMarked: async () => {},
      showLead: () => () => {},
    }),
  };
});

const { closeBook, openBookFile, openShelfBook, renameOpenBook, roomMadeDetail, roomMadeMessage } = await import('../src/app/open-book');
const { reader } = await import('../src/app/book-reader');
const { saveReadingPosition } = await import('../src/app/reading-place');
await import('../src/app/actions');
const { actionToast, language, modal, placedMessage, positionsOf, rememberBookLanguage, rememberedLanguage, toasts, wordSplitting } = await import('../src/app/state');
const { openFailure } = await import('../src/app/open-failure');
const { opening } = await import('../src/app/opening');
const { openCopyFile } = await import('../src/app/copies');
const { carriedPlace } = await import('../src/app/edition-places');
const { refreshShelf, removedFromShelf, removeFromShelf, SHELF_BOOK_GONE, shelf, shelfIdOf } = await import('../src/app/shelf');
const { keptPlace } = await import('../src/app/kept-place');
const { titleOf } = await import('../src/app/book-titles');
const { openEpub } = await import('../src/epub/epub');
const { putBackShelfBook, removeShelfBook, saveBook, saveBookPosition, shelfBookFile, shelfBooks } = await import('../src/vocab/db');
const { retrySaving, unsavedThings } = await import('../src/storage');
const { loadVietnameseWords } = await import('../src/text/vietnamese-words');
const { giveBackMovedLevels } = await import('../src/app/give-back-levels');
const { foldPhrasesIntoPatterns } = await import('../src/app/fold-patterns');
const { analyserBookText } = await import('../src/text/analysers/index');

const book = (title: string, more: Partial<Book> = {}): Book => ({
  title,
  author: 'Autora',
  language: 'es',
  toc: [],
  sectionCount: 4,
  textBlocks: async (i) => [`Había una vez una casa en el pueblo de ${title}, parte ${i}.`],
  section: async (index) => ({ index, html: `<p>Había una vez una casa en el pueblo de ${title}.</p>`, css: '' }),
  resolve: () => null,
  close: vi.fn(),
  ...more,
});
/** The stand-in's own signals, which only the real reader sets. */
const shownBook = reader.book as Signal<Book | null>;
const readerBusy = reader.busy as Signal<boolean>;
const key = (title: string) => `${title}\nAutora`;
const epub = (name: string, bytes = name) => new File([`PK${bytes}`], name, { type: 'application/epub+zip' });
/** The next file read as an epub is this book. */
const reads = (opened: Book) => vi.mocked(openEpub).mockResolvedValueOnce(opened);
/** Opens a file that is this book, and waits until the shelf holds it. */
const opensBook = async (opened: Book, name = `${opened.title}.epub`, ...as: [language: string, from: 'starter'] | []) => {
  reads(opened);
  await openBookFile(epub(name), ...as);
  await vi.waitFor(() => expect(shelfIdOf(opened)).not.toBeNull());
};
/** The place last kept for the book (kept for its edition). */
const placeIn = (title: string) => positionsOf(key(title))[0];
const notices = () => toasts.value.filter((t) => t.kind === 'notice').map((t) => t.message);
const errors = () => toasts.value.filter((t) => t.kind === 'error').map((t) => t.message);
const titlesOnShelf = async () => (await shelfBooks()).map((b) => b.title);

/** A promise and the function that settles it. */
function later<T>(): { promise: Promise<T>; settle: (value: T) => void } {
  let settle: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => (settle = resolve));
  return { promise, settle };
}

beforeEach(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  closeBook();
  for (const kept of await shelfBooks()) await removeShelfBook(kept.id);
  refreshShelf();
  await vi.waitFor(() => expect(shelf.value).toEqual([]));
  localStorage.clear();
  // Every book here is one whose "Before you start" was answered before (sort-first.tsx).
  localStorage.setItem('hilight-sort-first-shown', JSON.stringify(['es', 'en', 'vi', 'ja']));
  language.value = 'es';
  modal.value = null;
  openFailure.value = null;
  removedFromShelf.value = null;
  keptPlace.value = null;
  actionToast.value = null;
  toasts.value = [];
  // Back to the real ones, with no answer left over from another test.
  for (const mock of [openEpub, putBackShelfBook, saveBook, saveBookPosition, shelfBookFile, carriedPlace]) vi.mocked(mock as () => unknown).mockReset();
  vi.mocked(openCopyFile).mockClear();
});

describe('a file chosen as a book', () => {
  it('is shown, then kept first on the shelf with its bytes', async () => {
    const opened = book('Cuentos');
    await opensBook(opened);
    expect(reader.book.value).toBe(opened);
    expect(opening.value).toBeNull();
    const [kept] = await shelfBooks();
    expect(kept).toMatchObject({ id: key('Cuentos'), title: 'Cuentos', author: 'Autora', name: 'Cuentos.epub', language: 'es', sectionCount: 4 });
    expect(await (await shelfBookFile(kept!.id))!.text()).toBe('PKCuentos.epub');
  });

  it('takes the title printed inside when its own is only the file’s name, and the reader’s title over both', async () => {
    const opened = book('mi_libro', { section: async (index) => ({ index, html: '<h1>La casa del río</h1><p>Texto.</p>', css: '' }) });
    await opensBook(opened, 'mi_libro.epub');
    expect(titleOf(opened)).toBe('La casa del río');
    expect(await titlesOnShelf()).toEqual(['La casa del río']);
    renameOpenBook('El río');
    expect(titleOf(opened)).toBe('El río');
    await vi.waitFor(async () => expect(await titlesOnShelf()).toEqual(['El río']));
  });

  it('is the one renamed, not a book opened since in another tab', async () => {
    const opened = book('La casa');
    await opensBook(opened);
    // Another tab opens a book: it is the one the device opens again.
    await saveBook({ id: 'other', name: 'other.epub', title: 'Otro libro', author: '', language: 'ja', sectionCount: 1, sectionIndex: 0, scrollFraction: 0, file: epub('other.epub') });
    renameOpenBook('La casa del río');
    await vi.waitFor(async () => expect([...(await titlesOnShelf())].sort()).toEqual(['La casa del río', 'Otro libro']));
  });

  it('opens in the language the app knows for it, unless the reader chose another for this book before', async () => {
    await opensBook(book('Primero', { language: 'en' }), 'a.epub', 'es', 'starter');
    expect(language.value).toBe('es');
    expect(rememberedLanguage(key('Primero'))).toBe('es');
    rememberBookLanguage(key('Segundo'), 'pt');
    await opensBook(book('Segundo'), 'b.epub', 'es', 'starter');
    expect(language.value).toBe('pt');
  });

  it('opens where it was left, and leaves the book open before it at its own place', async () => {
    await opensBook(book('Uno'));
    await reader.goTo({ sectionIndex: 2, fragment: null });
    await opensBook(book('Dos'));
    expect(placeIn('Uno')).toMatchObject({ sectionIndex: 2 });
    const again = book('Uno');
    await opensBook(again);
    expect(reader.open).toHaveBeenLastCalledWith(again, 'es', expect.objectContaining({ sectionIndex: 2 }));
  });

  it('opens in front of Settings, Help or Practice, and a file that is no book leaves them open', async () => {
    modal.value = 'settings';
    await openBookFile(new File(['hello'], 'notes.docx'));
    expect(modal.value).toBe('settings');
    await opensBook(book('Cuentos'));
    expect(modal.value).toBeNull();
  });

  it('that is a copy of the reader’s words is opened as one', async () => {
    const copy = new File(['{"app":"hilight","backup":1}'], 'HiLight words.json');
    await openBookFile(copy);
    expect(openCopyFile).toHaveBeenCalledWith(copy, expect.any(Function));
    expect(openFailure.value).toBeNull();
    expect(opening.value).toBeNull();
    // With a book open, its language is not switched under the reader.
    shownBook.value = book('Abierto');
    await openBookFile(copy);
    expect(openCopyFile).toHaveBeenLastCalledWith(copy, undefined);
  });
});

describe('a file of another kind', () => {
  it('a text file is made into a book and opened, named after itself', async () => {
    const text = Array.from({ length: 12 }, (_, i) => `Había una vez una casa grande en el pueblo, y en la casa vivía una niña número ${i}.`).join('\n\n');
    await openBookFile(new File([text], 'la casa.txt', { type: 'text/plain' }));
    expect(openFailure.value).toBeNull();
    expect(titleOf(reader.book.value!)).toBe('la casa');
    expect(language.value).toBe('es');
    expect((await reader.book.value!.textBlocks(0)).join(' ')).toContain('en la casa vivía una niña número 3');
    await vi.waitFor(async () => expect(await titlesOnShelf()).toEqual(['la casa']));
  });

  it('subtitles are made into a book of what is said', async () => {
    const said = ['¿Dónde está la casa?', 'Está en el pueblo, cerca del río.', 'Vamos a verla mañana por la mañana.'];
    const srt = said.map((line, i) => `${i + 1}\n00:00:0${i + 1},000 --> 00:00:0${i + 2},000\n${line}\n`).join('\n');
    await openBookFile(new File([srt], 'episodio.srt'));
    expect(openFailure.value).toBeNull();
    const text = (await reader.book.value!.textBlocks(0)).join(' ');
    for (const line of said) expect(text).toContain(line);
    expect(text).not.toContain('-->');
  });

  it('an empty text file says so, and the book open stays open', async () => {
    const open = book('Abierto');
    await opensBook(open);
    await openBookFile(new File(['   \n'], 'nada.txt'));
    expect(openFailure.value).toMatchObject({ cause: 'empty', file: { name: 'nada.txt', kind: 'TXT' } });
    expect(reader.book.value).toBe(open);
    expect(opening.value).toBeNull();
  });
});

describe('a file chosen while another is still opening', () => {
  /** Where the first file is held up; each answers with the function that lets it go on. */
  const HELD: Record<string, (first: Book) => () => void> = {
    'while its file is read': (first) => {
      const file = later<Book>();
      vi.mocked(openEpub).mockReturnValueOnce(file.promise);
      return () => file.settle(first);
    },
    'while its text is looked for': (first) => {
      const text = later<string[]>();
      reads(Object.assign(first, { textBlocks: () => text.promise }));
      return () => text.settle(['Hola']);
    },
    'while its first page is read': (first) => {
      const section = later<Awaited<ReturnType<Book['section']>>>();
      reads(Object.assign(first, { section: () => section.promise }));
      return () => section.settle({ index: 0, html: '<p>Hola</p>', css: '' });
    },
  };

  it.each(Object.keys(HELD))('wins: the first, held up %s, is neither shown nor kept', async (where) => {
    const first = book('Primero');
    const second = book('Segundo');
    const letGo = HELD[where]!(first);
    const opened = openBookFile(epub('primero.epub'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    await opensBook(second);
    letGo();
    await opened;
    expect(reader.book.value).toBe(second);
    expect(opening.value).toBeNull();
    expect(await titlesOnShelf()).toEqual(['Segundo']);
  });
});

describe('what is said when a book opens', () => {
  it('another edition opened at the place left in the first says so', async () => {
    vi.mocked(carriedPlace).mockResolvedValueOnce({ at: { sectionIndex: 3, scrollFraction: 0, textOffset: 40 }, from: 'VII', chapter: null });
    const opened = book('Cuentos');
    await opensBook(opened);
    expect(reader.open).toHaveBeenLastCalledWith(opened, 'es', { sectionIndex: 3, scrollFraction: 0, textOffset: 40 });
    expect(notices()).toEqual(['Opened where you were in your other copy of Cuentos.']);
  });

  it('another edition without that place offers the chapter of the same name, and goes there', async () => {
    const location = { sectionIndex: 2, fragment: null };
    vi.mocked(carriedPlace).mockResolvedValueOnce({ at: null, from: 'VII. El camino', chapter: { label: 'Capítulo 7', location, children: [] } });
    await opensBook(book('Cuentos'));
    expect(actionToast.value).toMatchObject({ label: 'Go to that chapter', detail: 'You were in VII. El camino. In this edition, the chapter you were in is Capítulo 7.' });
    actionToast.value!.run();
    expect(reader.goTo).toHaveBeenLastCalledWith(location);
    await vi.waitFor(() => expect(placeIn('Cuentos')).toMatchObject({ sectionIndex: 2 }));
  });

  it('another edition with neither says where it opened', async () => {
    vi.mocked(carriedPlace).mockResolvedValueOnce({ at: null, from: null, chapter: null });
    await opensBook(book('Cuentos'));
    expect(notices()).toEqual(['Could not find your place from your other copy of Cuentos in this edition.']);
  });

  it('books taken off the shelf to make room are named', async () => {
    vi.mocked(saveBook).mockResolvedValueOnce({ id: key('Nuevo'), removed: ['Niebla', 'Marianela'] });
    await opensBook(book('Nuevo'));
    expect(notices()).toEqual([roomMadeMessage(['Niebla', 'Marianela'])]);
    expect(roomMadeMessage(['Niebla', 'Marianela'])).toContain('Niebla and Marianela were taken off');
    expect(roomMadeMessage(['Niebla'])).toContain('Niebla was taken off');
    expect([roomMadeDetail(1), roomMadeDetail(2)].map((t) => /that book|those books/.exec(t)?.[0])).toEqual(['that book', 'those books']);
  });

  it('nothing is said when a book could not be kept for a reason other than room: it can be read all the same', async () => {
    vi.mocked(saveBook).mockRejectedValueOnce(new Error('refused'));
    const opened = book('Cuentos');
    reads(opened);
    await openBookFile(epub('cuentos.epub'));
    await vi.waitFor(() => expect(saveBook).toHaveBeenCalled());
    expect(reader.book.value).toBe(opened);
    expect(openFailure.value).toBeNull();
    expect(errors()).toEqual([]);
  });
});

describe('a book on the shelf', () => {
  it('opens from its kept bytes', async () => {
    await opensBook(book('Uno'));
    await opensBook(book('Dos'));
    const again = book('Uno');
    reads(again);
    await openShelfBook({ id: key('Uno'), name: 'Uno.epub' });
    expect(reader.book.value).toBe(again);
    await vi.waitFor(async () => expect((await titlesOnShelf())[0]).toBe('Uno'));
    expect(await titlesOnShelf()).toHaveLength(2);
  });

  it('whose bytes are gone says so and leaves the shelf', async () => {
    await opensBook(book('Uno'));
    await openShelfBook({ id: 'Perdido\nAutora', name: 'Perdido.epub' });
    expect(errors()).toEqual([SHELF_BOOK_GONE]);
    expect(opening.value).toBeNull();
    expect(await titlesOnShelf()).toEqual(['Uno']);
  });

  it('taken off can be put back where it was, bytes and all; Undo stands in its row, or alone when it was the last', async () => {
    await opensBook(book('Uno'));
    await opensBook(book('Dos'));
    refreshShelf();
    await vi.waitFor(() => expect(shelf.value).toHaveLength(2));
    await removeFromShelf(key('Uno'));
    expect(await titlesOnShelf()).toEqual(['Dos']);
    expect(removedFromShelf.value).toMatchObject({ book: { title: 'Uno' }, index: 1 });
    expect(toasts.value.filter((t) => t.kind === 'undo')).toEqual([]);
    expect(placedMessage.value).toMatchObject({ place: 'shelf-row', key: key('Uno'), message: 'Removed Uno from Recent books.' });
    await vi.waitFor(() => expect(shelf.value).toHaveLength(1));
    await removeFromShelf(key('Dos'));
    expect(await titlesOnShelf()).toEqual([]);
    const alone = toasts.value.find((t) => t.kind === 'undo')!;
    expect(alone.message).toBe('Removed Dos from Recent books.');
    await alone.undo!();
    expect(await titlesOnShelf()).toEqual(['Dos']);
    expect(await (await shelfBookFile(key('Dos')))!.text()).toBe('PKDos.epub');
  });

  it('taken off is gone from the list and offers Undo at once, before its file is removed; Undo pressed at once keeps it', async () => {
    await opensBook(book('Uno'));
    await opensBook(book('Dos'));
    refreshShelf();
    await vi.waitFor(() => expect(shelf.value).toHaveLength(2));
    const removing = removeFromShelf(key('Uno'));
    expect(shelf.value.map((b) => b.title)).toEqual(['Dos']);
    // A shelf read again while the file is being removed does not bring the row back.
    refreshShelf();
    const undoing = placedMessage.value!.undo!();
    expect(shelf.value.map((b) => b.title)).toEqual(['Dos', 'Uno']);
    await Promise.all([removing, undoing]);
    expect(await titlesOnShelf()).toEqual(['Dos', 'Uno']);
    expect(await (await shelfBookFile(key('Uno')))!.text()).toBe('PKUno.epub');
  });

  it('pressed right after Undo, before its file is back, waits for the file and opens', async () => {
    await opensBook(book('Uno'));
    refreshShelf();
    await vi.waitFor(() => expect(shelf.value).toHaveLength(1));
    await removeFromShelf(key('Uno'));
    const mayPutBack = later<void>();
    const { putBackShelfBook: putBack } = await vi.importActual<typeof import('../src/vocab/db')>('../src/vocab/db');
    vi.mocked(putBackShelfBook).mockImplementationOnce(async (removed) => {
      await mayPutBack.promise;
      await putBack(removed);
    });
    const undoing = toasts.value.find((t) => t.kind === 'undo')!.undo!();
    const again = book('Uno');
    reads(again);
    const opened = openShelfBook({ id: key('Uno'), name: 'Uno.epub' });
    // Long enough for the file to be asked for, had the press not waited for it.
    await shelfBooks();
    await shelfBooks();
    mayPutBack.settle();
    await Promise.all([undoing, opened]);
    expect(errors()).toEqual([]);
    expect(reader.book.value).toBe(again);
    expect(await titlesOnShelf()).toEqual(['Uno']);
  });

  it('stays on the shelf when its file could not be read this time, and the failure is reported', async () => {
    await opensBook(book('Uno'));
    const lost = new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
    vi.mocked(shelfBookFile).mockRejectedValueOnce(lost);
    await expect(openShelfBook({ id: key('Uno'), name: 'Uno.epub' })).rejects.toBe(lost);
    expect(errors()).toEqual([]);
    expect(opening.value).toBeNull();
    expect(await titlesOnShelf()).toEqual(['Uno']);
  });

  it('shows as being opened from the press, by its title, before its file is read', async () => {
    await opensBook(book('Uno'));
    reads(book('Uno'));
    const opened = openShelfBook({ id: key('Uno'), name: 'Uno.epub', title: 'Uno' });
    expect(opening.value).toMatchObject({ title: 'Uno', step: 'unpack', file: { name: 'Uno', from: 'device' } });
    await opened;
    expect(opening.value).toBeNull();
  });
});

describe('the reader’s place', () => {
  it('is kept once a chapter still loading is shown, not before', async () => {
    await opensBook(book('Cuentos'));
    localStorage.removeItem('hilight-book-positions');
    readerBusy.value = true;
    await reader.goTo({ sectionIndex: 1, fragment: null });
    saveReadingPosition();
    expect(placeIn('Cuentos')).toBeUndefined();
    readerBusy.value = false;
    expect(placeIn('Cuentos')).toMatchObject({ sectionIndex: 1 });
  });

  it('is the start of the chapter just chosen when the book is closed before that chapter is shown', async () => {
    await opensBook(book('Cuentos'));
    readerBusy.value = true;
    headed.value = { sectionIndex: 2, scrollFraction: 0, fragment: 'ch3' };
    closeBook();
    expect(placeIn('Cuentos')).toMatchObject({ sectionIndex: 2, fragment: 'ch3' });
    readerBusy.value = false;
    headed.value = null;
  });

  it('stays the place left while the reader only looks at a sentence elsewhere', async () => {
    await opensBook(book('Cuentos'));
    keptPlace.value = { place: { sectionIndex: 1, scrollFraction: 0.5 }, label: null, done: null, progress: 0.3, onlyLooking: true };
    await reader.goTo({ sectionIndex: 3, fragment: null });
    saveReadingPosition();
    expect(placeIn('Cuentos')).toMatchObject({ sectionIndex: 1, scrollFraction: 0.5 });
    expect(saveBookPosition).toHaveBeenLastCalledWith(expect.objectContaining({ sectionIndex: 1, scrollFraction: 0.5, progress: 0.3, bookId: key('Cuentos') }));
  });

  it('after a jump chosen in Contents opens again where the reader went, with how much is read as it was', async () => {
    await opensBook(book('Cuentos'));
    const left = { place: { sectionIndex: 1, scrollFraction: 0.5 }, label: 'Uno', path: [0], done: 0.5, progress: 0.3 };
    keptPlace.value = left;
    await reader.goTo({ sectionIndex: 3, fragment: null });
    saveReadingPosition();
    expect(placeIn('Cuentos')).toMatchObject({ sectionIndex: 3, left });
    expect(vi.mocked(saveBookPosition).mock.lastCall![0]).toMatchObject({ sectionIndex: 3, progress: 0.3 });
    // Closed and opened again, the place left is still theirs, with the way back.
    closeBook();
    keptPlace.value = null;
    await opensBook(book('Cuentos'));
    expect(keptPlace.value).toEqual(left);
  });

  it('that could not be stored is stored once there is room', async () => {
    await opensBook(book('Cuentos'));
    vi.mocked(saveBookPosition).mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
    await reader.goTo({ sectionIndex: 2, fragment: null });
    saveReadingPosition();
    await vi.waitFor(() => expect(unsavedThings()).toEqual(['place']));
    await retrySaving();
    expect(unsavedThings()).toEqual([]);
    await vi.waitFor(async () => expect((await shelfBooks())[0]).toMatchObject({ sectionIndex: 2 }));
  });
});

describe('what a language needs', () => {
  it('a word list that comes too late for the first page splits the page again; one in time does not', async () => {
    const wait = globalThis.setTimeout;
    // The three seconds a book waits for its list, over at once.
    vi.stubGlobal('setTimeout', (run: () => void, ms?: number) => wait(run, ms === 3000 ? 1 : ms));
    try {
      vi.mocked(loadVietnameseWords).mockResolvedValueOnce(true);
      const before = wordSplitting.value.count;
      await opensBook(book('Một', { language: 'vi' }));
      expect(language.value).toBe('vi');
      expect(wordSplitting.value.count).toBe(before);
      const list = later<boolean>();
      vi.mocked(loadVietnameseWords).mockReturnValueOnce(list.promise);
      await opensBook(book('Hai', { language: 'vi' }));
      expect(wordSplitting.value.count).toBe(before);
      list.settle(true);
      await vi.waitFor(() => expect(wordSplitting.value).toEqual({ count: before + 1, language: 'vi' }));
    } finally {
      vi.stubGlobal('setTimeout', wait);
    }
  });

  it('one step of the one-time work on saved words that fails does not keep the later ones from being done', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(giveBackMovedLevels).mockRejectedValueOnce(new Error('refused'));
    vi.mocked(foldPhrasesIntoPatterns).mockClear();
    await opensBook(book('Cuentos'));
    await vi.waitFor(() => expect(foldPhrasesIntoPatterns).toHaveBeenCalledWith('es'));
    expect(said).toHaveBeenCalledWith(expect.stringContaining('could not give levels back'), expect.any(Error));
  });

  it('a language pack is given the text of the whole book, and none once it is closed', async () => {
    await opensBook(book('Cuentos', { textBlocks: async (i) => (i === 1 ? Promise.reject(new Error('damaged')) : [`parte ${i}`]) }));
    expect(await analyserBookText.blocks!()).toEqual(['parte 0', 'parte 2', 'parte 3']);
    closeBook();
    expect(await analyserBookText.blocks!()).toEqual([]);
    expect(analyserBookText.holdsAny!(['parte 0'])).toBe(false);
  });
});
