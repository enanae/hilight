import { signal } from '@preact/signals';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NameCandidate } from '../src/text/names';
import type { Book } from '../src/types';

const book = signal<Book | null>(null);
const rtl = signal(false);
vi.mock('../src/app/actions', () => ({ reader: { book, rtl, sectionLengths: signal(null), position: () => null }, markChapterKnown: vi.fn(), changeLanguage: vi.fn() }));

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

const { corrections } = await import('../src/app/corrections');
const { FixPage } = await import('../src/app/components/settings/FixPage');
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
  render(<FixPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Find names' }));
  await act(async () => finish(names));
}

const chip = (text: string, on: boolean) => screen.getByRole('button', { name: `${text}: ${on ? 'a name' : 'not a name'}` });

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

describe('names on the Fix page', () => {
  it('shows the section for an open Chinese book, and not for another language or without a book', () => {
    const { unmount } = render(<FixPage />);
    expect(screen.getByRole('heading', { name: 'Names in this book' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Find names' })).toBeTruthy();
    unmount();
    language.value = 'en';
    const second = render(<FixPage />);
    expect(screen.queryByRole('heading', { name: 'Names in this book' })).toBeNull();
    second.unmount();
    language.value = 'zh';
    book.value = null;
    render(<FixPage />);
    expect(screen.queryByRole('heading', { name: 'Names in this book' })).toBeNull();
  });

  it('asks for the word data when it is not in use', () => {
    ready = false;
    render(<FixPage />);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Find names' }).disabled).toBe(true);
    expect(screen.getByText(/Turn on the language pack for this language \(on the Data page\) first/)).toBeTruthy();
  });

  it('shows progress while it looks, announcing only the start and the end', async () => {
    render(<FixPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Find names' }));
    expect(suggestNames).toHaveBeenCalledWith(book.value, 'zh', expect.any(Function));
    expect(screen.getByText('Looking through the book for names… 0%')).toBeTruthy();
    act(() => report(0.5));
    expect(screen.getByText('Looking through the book for names… 50%')).toBeTruthy();
    await act(async () => void (await new Promise((r) => setTimeout(r, 200))));
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe('Looking through the book for names');
    await act(async () => finish(NAMES));
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe('3 names found');
  });

  it('makes every name found a name at once, quietly, and says how many places stop being unknown words', async () => {
    await search(NAMES);
    expect(corrections.value.zh?.joins).toEqual(['骆闻舟', '费渡', '燕城']);
    expect(corrections.value.zh?.names).toEqual(['骆闻舟', '费渡', '燕城']);
    expect(toasts.value).toEqual([]);
    expect(screen.getByText('3 names found')).toBeTruthy();
    expect(screen.getByText("822 places in the book are no longer unknown words. Tap a name that isn't one.")).toBeTruthy();
    // Shown once: as chips under Names in this book, which comes before Word corrections, and not again there as corrections.
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Language', 'Names in this book', 'Word corrections']);
    expect(screen.queryByRole('button', { name: /^Undo: 骆闻舟/ })).toBeNull();
    expect(screen.getByText('No corrections in this language yet.')).toBeTruthy();
  });

  it('crosses out a name that is not one, and gives it back on a second tap', async () => {
    await search(NAMES);
    fireEvent.click(chip('燕城', true));
    expect(corrections.value.zh?.names).toEqual(['骆闻舟', '费渡']);
    expect(corrections.value.zh?.joins).toEqual(['骆闻舟', '费渡']);
    expect(screen.getByText('2 names found')).toBeTruthy();
    // The chip stays where it was, under the finger.
    fireEvent.click(chip('燕城', false));
    expect(corrections.value.zh?.names).toContain('燕城');
    expect(screen.getByText('3 names found')).toBeTruthy();
  });

  it('keeps the result and the answers when Settings is opened again, without making the names again', async () => {
    await search(NAMES);
    fireEvent.click(chip('燕城', true));
    cleanup();
    render(<FixPage />);
    expect(screen.queryByRole('button', { name: 'Find names' })).toBeNull();
    expect(chip('燕城', false)).toBeTruthy();
    expect(corrections.value.zh?.names).toEqual(['骆闻舟', '费渡']);
  });

  it('keeps a name the reader set aside from a definition in Word corrections', async () => {
    const { addName } = await import('../src/app/corrections');
    await search(NAMES);
    addName('zh', '小白', '小白');
    cleanup();
    render(<FixPage />);
    expect(screen.getByRole('button', { name: 'Undo: 小白 is ignored' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Undo: 骆闻舟/ })).toBeNull();
  });

  it('has a line on the contents page that says what the search found', async () => {
    const { ContentsPage } = await import('../src/app/components/settings/ContentsPage');
    const onGo = vi.fn();
    const { unmount } = render(<ContentsPage onGo={onGo} />);
    const line = () => screen.getByRole('button', { name: /^Names in this book/ });
    expect(line().textContent).toContain('Not looked for yet');
    fireEvent.click(line());
    expect(onGo).toHaveBeenCalledWith({ page: 'fix' });
    unmount();
    await search(NAMES);
    fireEvent.click(chip('燕城', true));
    cleanup();
    render(<ContentsPage onGo={onGo} />);
    expect(line().textContent).toContain('2 found');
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
    render(<FixPage />);
    expect(screen.getByRole('button', { name: '骆闻舟: a name' })).toBeTruthy();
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
