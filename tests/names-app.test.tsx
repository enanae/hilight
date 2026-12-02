import { signal } from '@preact/signals';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NameCandidate } from '../src/text/names';
import type { Book } from '../src/types';

const book = signal<Book | null>(null);
const rtl = signal(false);
vi.mock('../src/app/actions', () => ({ reader: { book, rtl, position: () => null }, markChapterKnown: vi.fn() }));

let ready = true;
let finish: (names: NameCandidate[]) => void = () => {};
let report: (fraction: number) => void = () => {};
const suggestNames = vi.fn(
  (_book: Book, _language: string, onProgress?: (fraction: number) => void) =>
    new Promise<NameCandidate[]>((resolve) => {
      finish = resolve;
      report = (fraction) => onProgress?.(fraction);
    }),
);
vi.mock('../src/app/names', () => ({
  suggestsNames: (language: string) => language === 'zh',
  canSuggestNames: () => ready,
  suggestNames: (b: Book, l: string, onProgress?: (fraction: number) => void) => suggestNames(b, l, onProgress),
}));

const { corrections, joinWords } = await import('../src/app/corrections');
const { CorrectionSettings } = await import('../src/app/components/CorrectionSettings');
const { language, modal, panel, toasts } = await import('../src/app/state');
const { VocabPanel } = await import('../src/app/components/VocabPanel');
const { setCorrections } = await import('../src/text/corrections');

const NAMES: NameCandidate[] = [
  { text: '骆闻舟', count: 520, sample: '…找骆闻舟，让他带人亲自跑一趟…' },
  { text: '费渡', count: 280, sample: '费渡徒步溜达过去的时候…' },
  { text: '燕城', count: 22, sample: '燕城花市区南平大道北…' },
];

let bookCount = 0;
const fakeBook = (): Book => ({ title: `Book ${++bookCount}`, author: '', language: 'zh', toc: [], sectionCount: 1 }) as unknown as Book;

async function search(names: NameCandidate[]) {
  render(<CorrectionSettings />);
  fireEvent.click(screen.getByRole('button', { name: 'Find names in this book' }));
  await act(async () => finish(names));
}

beforeEach(() => {
  localStorage.clear();
  corrections.value = {};
  setCorrections('zh', null);
  toasts.value = [];
  language.value = 'zh';
  book.value = fakeBook();
  ready = true;
  suggestNames.mockClear();
});

afterEach(() => cleanup());

describe('name suggestions in Settings', () => {
  it('shows the section for an open Chinese book with no corrections yet, and not for another language', () => {
    const { unmount } = render(<CorrectionSettings />);
    expect(screen.getByRole('heading', { name: 'Word corrections' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Find names in this book' })).toBeTruthy();
    unmount();
    language.value = 'en';
    const { container } = render(<CorrectionSettings />);
    expect(container.textContent).toBe('');
  });

  it('asks for the analyser when it is not in use', () => {
    ready = false;
    render(<CorrectionSettings />);
    expect(screen.queryByRole('button', { name: 'Find names in this book' })).toBeNull();
    expect(screen.getByText('Turn on Chinese word data above first so the app can scan this book for names.')).toBeTruthy();
  });

  it('shows progress while it looks, then the names, most frequent first, with a sample each', async () => {
    render(<CorrectionSettings />);
    fireEvent.click(screen.getByRole('button', { name: 'Find names in this book' }));
    expect(suggestNames).toHaveBeenCalledWith(book.value, 'zh', expect.any(Function));
    const region = document.querySelector<HTMLElement>('[aria-live="polite"]')!;
    expect(screen.getByText('Scanning the book for names… 0%')).toBeTruthy();
    expect(region.textContent).toBe('Looking through the book for names');
    act(() => report(0.5));
    expect(screen.getByText('Scanning the book for names… 50%')).toBeTruthy();
    // Not every percent is announced: the region is the same element, its text unchanged.
    expect(document.querySelector('[aria-live="polite"]')).toBe(region);
    expect(region.textContent).toBe('Looking through the book for names');
    await act(async () => finish(NAMES));
    expect(document.querySelector('[aria-live="polite"]')).toBe(region);
    expect(region.textContent).toBe('Found 3 likely names');
    expect(screen.getByText('These words appear often and look like character or place names. Check each one, since some may be ordinary words.')).toBeTruthy();
    const rows = [...document.querySelectorAll('.names-row .names-word')].map((row) => row.textContent);
    expect(rows).toEqual(['骆闻舟 (appears 520 times)', '费渡 (appears 280 times)', '燕城 (appears 22 times)']);
    expect(screen.getByText('…找骆闻舟，让他带人亲自跑一趟…')).toBeTruthy();
  });

  it('stores "Name" as a join and a name in one change without an undo toast, and lists both with the corrections', async () => {
    await search(NAMES);
    fireEvent.click(screen.getByRole('button', { name: 'Name: 骆闻舟' }));
    expect(corrections.value.zh?.joins).toEqual(['骆闻舟']);
    expect(corrections.value.zh?.names).toEqual(['骆闻舟']);
    expect(toasts.value).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Name: 骆闻舟' })).toBeNull();
    // The join and the name are one row, and its Remove takes out both.
    expect(screen.getByText('骆闻舟 is marked as a name (one word)')).toBeTruthy();
    expect(screen.queryByText('骆闻舟 is treated as one word')).toBeNull();
    expect(screen.getByRole('button', { name: 'Name: 费渡' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove correction: 骆闻舟 is marked as a name (one word)' }));
    expect(corrections.value.zh).toBeUndefined();
    // One change, one undo, and the undo brings back both.
    expect(toasts.value.map((toast) => toast.message)).toEqual(['Removed word correction for 骆闻舟']);
    await act(async () => {
      await toasts.value[0]!.undo?.();
    });
    expect(corrections.value.zh?.joins).toEqual(['骆闻舟']);
    expect(corrections.value.zh?.names).toEqual(['骆闻舟']);
  });

  it('disables the list for a moment after an answer, so that a double tap does not answer the next row', async () => {
    await search(NAMES);
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Name: 骆闻舟' }));
      // The next row has moved up under the finger.
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Name: 费渡' }).disabled).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: 'Name: 费渡' }));
      expect(corrections.value.zh?.names).toEqual(['骆闻舟']);
      act(() => void vi.advanceTimersByTime(400));
      fireEvent.click(screen.getByRole('button', { name: 'Not a name: 费渡' }));
      expect(screen.queryByText('费渡')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('still offers a suggestion that is joined but not yet a name, and keeps the join when it is confirmed', async () => {
    await search(NAMES);
    joinWords('zh', '费渡', { quiet: true });
    fireEvent.click(screen.getByRole('button', { name: 'Name: 费渡' }));
    expect(corrections.value.zh).toEqual({ joins: ['费渡'], splits: [], forms: [], names: ['费渡'] });
  });

  it('removes a name on "Not a name", for as long as the session lasts', async () => {
    await search(NAMES);
    fireEvent.click(screen.getByRole('button', { name: 'Not a name: 燕城' }));
    expect(screen.queryByText('燕城')).toBeNull();
    expect(corrections.value.zh).toBeUndefined();
    cleanup();
    // Settings closed and opened again: the result and the answer are kept.
    render(<CorrectionSettings />);
    expect(screen.queryByRole('button', { name: 'Find names in this book' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Name: 骆闻舟' })).toBeTruthy();
    expect(screen.queryByText('燕城')).toBeNull();
  });

  it('lists at most 30 at a time', async () => {
    const many = Array.from({ length: 35 }, (_, i) => ({ text: `名${String.fromCodePoint(0x4e00 + i)}`, count: 100 - i, sample: '' }));
    await search(many);
    expect(screen.getAllByRole('button', { name: /^Name:/ })).toHaveLength(30);
    fireEvent.click(screen.getByRole('button', { name: `Not a name: ${many[0]!.text}` }));
    expect(screen.getByRole('button', { name: `Name: ${many[30]!.text}` })).toBeTruthy();
  });

  it('says so when nothing is found', async () => {
    await search([]);
    expect(screen.getByText('No likely names found.')).toBeTruthy();
  });
});

describe('name suggestions from the vocabulary panel', () => {
  afterEach(() => {
    panel.value = null;
    modal.value = null;
  });

  it('runs the same search there, with its progress, and its result opens Settings, which lists the names', async () => {
    render(<VocabPanel />);
    await act(() => void (panel.value = 'vocab'));
    fireEvent.click(screen.getByRole('button', { name: 'Find names in this book' }));
    expect(suggestNames).toHaveBeenCalledWith(book.value, 'zh', expect.any(Function));
    expect(screen.getByText('Scanning the book for names… 0%')).toBeTruthy();
    act(() => report(0.5));
    expect(screen.getByText('Scanning the book for names… 50%')).toBeTruthy();
    await act(async () => finish(NAMES));
    fireEvent.click(screen.getByRole('button', { name: 'Check 3 likely names' }));
    expect(modal.value).toBe('settings');
    // Settings shows the same search's result, without searching again.
    render(<CorrectionSettings />);
    expect(screen.getByRole('button', { name: 'Name: 骆闻舟' })).toBeTruthy();
    expect(suggestNames).toHaveBeenCalledTimes(1);
  });

  it('says so in the panel when nothing is found', async () => {
    render(<VocabPanel />);
    await act(() => void (panel.value = 'vocab'));
    fireEvent.click(screen.getByRole('button', { name: 'Find names in this book' }));
    await act(async () => finish([]));
    expect(screen.getByText('No likely names found.')).toBeTruthy();
  });

  it('opens Settings when the search cannot run (no word data)', async () => {
    ready = false;
    render(<VocabPanel />);
    await act(() => void (panel.value = 'vocab'));
    fireEvent.click(screen.getByRole('button', { name: 'Find names in this book' }));
    expect(suggestNames).not.toHaveBeenCalled();
    expect(modal.value).toBe('settings');
  });
});
