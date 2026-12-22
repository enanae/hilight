/** Failures that name the cause (story O4): what a file is, and the screen in the page's place. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAILURE_TEXT, failureKind, fileCause, fileKind, isCopyOfWords, openFailure } from '../src/app/open-failure';
import { OpenFailurePage } from '../src/app/components/OpenFailure';
import { removeShelfBook, shelfBookFile, shelfBooks } from '../src/vocab/db';

vi.mock('../src/vocab/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/vocab/db')>()),
  shelfBooks: vi.fn(async () => []),
  shelfBookFile: vi.fn(async () => null),
  shelfProgress: (b: { sectionIndex: number; sectionCount: number }) => b.sectionIndex / b.sectionCount,
  removeShelfBook: vi.fn(async () => {}),
}));

const named = (bytes: Uint8Array<ArrayBuffer> | string, name: string) => new File([bytes], name);

describe('what a file is', () => {
  it('reads its first bytes before its name', async () => {
    expect(await fileCause(named('%PDF-1.4', 'book.epub'))).toBe('pdf');
    const mobi = new Uint8Array(80);
    mobi.set(new TextEncoder().encode('BOOKMOBI'), 60);
    expect(await fileCause(named(mobi, 'book.epub'))).toBe('kindle');
    expect(await fileCause(named('PK\u0003\u0004', 'book.pdf'))).toBe('epub');
  });

  it("tells a copy of the reader's words from other JSON", async () => {
    expect(await isCopyOfWords(named('{"app":"hilight","backup":1,"created":"2026-12-21"}', 'HiLight words, iPhone, 9 Dec 2026, 20.15.json'))).toBe(true);
    expect(await isCopyOfWords(named('\ufeff{ "app" : "hilight" }', 'renamed.txt'))).toBe(true);
    expect(await isCopyOfWords(named('{"name":"something else","app":"hilight"}', 'other.json'))).toBe(false);
    expect(await isCopyOfWords(named('Once upon a time', 'story.txt'))).toBe(false);
  });

  it('falls back on its name', async () => {
    expect(await fileCause(named('', 'a.azw3'))).toBe('kindle');
    expect(await fileCause(named('', 'a.PDF'))).toBe('pdf');
    expect(await fileCause(named('', 'a.epub'))).toBe('epub');
    expect(await fileCause(named('hello', 'a.txt'))).toBe('text');
    expect(await fileCause(named('1', 'film.srt'))).toBe('subtitles');
    expect(await fileCause(named('WEBVTT\n', 'film'))).toBe('subtitles');
    expect(await fileCause(named('hello', 'a.docx'))).toBe('other');
  });

  it('names its kind as its badge shows it', () => {
    expect(fileKind('a.pdf')).toBe('PDF');
    expect(fileKind('a.kf8')).toBe('AZW3');
    expect(fileKind('a.prc')).toBe('MOBI');
    expect(fileKind('README')).toBe('FILE');
  });

  it('a badge says what the file is, over its name', () => {
    expect(failureKind('libro.epub', 'scanned')).toBe('PDF');
    expect(failureKind('libro.pdf', 'unreadable')).toBe('PDF');
    expect(failureKind('libro.azw3', 'locked')).toBe('AZW3');
    expect(failureKind('libro.zip', 'locked')).toBe('EPUB');
    expect(failureKind('notes.docx', 'other')).toBe('DOCX');
  });

});

describe('the failure screen', () => {
  afterEach(cleanup);
  beforeEach(() => {
    openFailure.value = null;
    vi.mocked(removeShelfBook).mockClear();
  });

  it('names the cause, the file and the next step; Choose another file is the main button', () => {
    const choose = vi.fn();
    openFailure.value = { cause: 'scanned', file: { name: 'libro.pdf', kind: 'PDF', size: 3 * 1024 * 1024 } };
    render(<OpenFailurePage onChooseFile={choose} />);
    expect(screen.getByRole('heading').textContent).toBe('This PDF has no text to read');
    expect(screen.getByText('3.0 MB')).toBeTruthy();
    expect(screen.getByText(FAILURE_TEXT.scanned.next('PDF'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose another file' }));
    expect(choose).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }));
    expect(openFailure.value).toBeNull();
  });

  it('an empty .txt is not told to save itself as .txt, and its size is in bytes (red team 21 Dec, F9)', () => {
    openFailure.value = { cause: 'empty', file: { name: 'empty.txt', kind: 'TXT', size: 4 } };
    render(<OpenFailurePage onChooseFile={vi.fn()} />);
    expect(screen.getByText('4 bytes')).toBeTruthy();
    expect(screen.getByText(/Save it again as plain text \(UTF-8\)/u)).toBeTruthy();
    expect(screen.queryByText(/plain text file \(\.txt\)/u)).toBeNull();
  });

  it('with no room, lists the stored books, finished first, each with Remove; Try again closes it once the book is kept', async () => {
    vi.mocked(shelfBooks).mockResolvedValue([
      { id: 'a', title: 'Marianela', sectionIndex: 1, sectionCount: 10 },
      { id: 'b', title: 'Platero y yo', sectionIndex: 10, sectionCount: 10 },
    ] as never);
    vi.mocked(shelfBookFile).mockImplementation(async (id: string) => new Blob([new Uint8Array(id === 'a' ? 2048 : 4096)]) as never);
    const retry = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    openFailure.value = { cause: 'full', file: { name: 'nuevo.epub', kind: 'EPUB', size: 1 }, retry };
    render(<OpenFailurePage onChooseFile={() => {}} />);
    await waitFor(() => expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Platero y yo · finishedRemove · 4 KB', 'MarianelaRemove · 2 KB']));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Platero y yo, 4 KB' }));
    await waitFor(() => expect(removeShelfBook).toHaveBeenCalledWith('b'));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
    expect(openFailure.value).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(openFailure.value).toBeNull());
  });
});

describe('a reader that could not load is not a damaged file (N-reading-02)', () => {
  afterEach(cleanup);

  it('tells a failed code load from a bad file', async () => {
    const { CodeNotLoadedError, isCodeLoadFailure, loadCode } = await import('../src/import/code-load');
    expect(isCodeLoadFailure(new TypeError('Failed to fetch dynamically imported module: https://x/assets/pdf-1.js'))).toBe(true);
    expect(isCodeLoadFailure(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isCodeLoadFailure(new Error('Setting up fake worker failed: "Failed to fetch".'))).toBe(true);
    expect(isCodeLoadFailure(new Error('Invalid PDF structure.'))).toBe(false);
    await expect(loadCode(() => Promise.reject(new TypeError('x')))).rejects.toBeInstanceOf(CodeNotLoadedError);
  });

  it('says the file is fine and needs the internet once, with Try again opening it again', async () => {
    const retry = vi.fn(async () => false);
    openFailure.value = { cause: 'offline', file: { name: 'libro.pdf', kind: 'PDF', size: 1000 }, retry };
    render(<OpenFailurePage onChooseFile={() => {}} />);
    expect(screen.getByRole('heading').textContent).toBe(FAILURE_TEXT.offline.heading);
    expect(screen.getByText('The file is fine. To read a PDF file for the first time, HiLight needs the internet.')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/damaged/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
});
