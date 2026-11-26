/**
 * Where functions sit (docs/real-book-test-report.md, "Planned: where each
 * function sits"): the toolbar's Text sheet in place of Mark known, the
 * bottom bar's counts and position as buttons, the book language only in
 * Settings, the start screen's links, the review filter beside Exit, and the
 * practice dialog's link to its settings.
 */
import type { Signal } from '@preact/signals';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { reader } from '../src/app/actions';
import { BottomBar } from '../src/app/components/BottomBar';
import { Toolbar } from '../src/app/components/Toolbar';
import { fontSize, lineSpacing, modal, panel, settingsFromPractice, theme, vocabFilter } from '../src/app/state';
import type { Book } from '../src/types';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  const includeKnown = signal(false);
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      progress: signal(0.25),
      busy: signal(false),
      counts: signal({ 0: 12, 1: 3, 2: 40 }),
      partLabel: signal('Capítulo uno'),
      rtl: signal(false),
      review: {
        active: signal(false),
        includeKnown,
        focusMoved: signal(null),
        focused: () => null,
        toggleFilter: vi.fn(() => (includeKnown.value = !includeKnown.value)),
      },
      mount: vi.fn(() => () => {}),
      startReview: vi.fn(),
      reviewMove: vi.fn(async () => {}),
    },
    changeLanguage: vi.fn(async () => {}),
    openBookFile: vi.fn(async () => {}),
    closeBook: vi.fn(),
    markChapterKnown: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
    retryDefinition: vi.fn(),
    exitReview: vi.fn(),
    gradeFocused: vi.fn(async () => {}),
    defineFocused: vi.fn(),
    wordPieces: (span: HTMLElement) => [span],
    pressedWordRect: () => null,
    pressedWordSpan: () => null,
    pressedWordScroller: () => null,
  };
});

const book = reader.book as unknown as Signal<Book | null>;
const reviewing = reader.review.active as unknown as Signal<boolean>;
const fakeBook = { title: 'Test', author: '', language: 'es', toc: [], sectionCount: 3 } as unknown as Book;

beforeAll(async () => {
  await import('../src/app/components/SettingsModal');
  await import('../src/app/components/VocabPanel');
  await import('../src/app/components/PracticeView');
}, 30_000);

afterEach(() => {
  cleanup();
  book.value = null;
  reviewing.value = false;
  panel.value = null;
  modal.value = null;
  vocabFilter.value = 'all';
  fontSize.value = 18;
  lineSpacing.value = 'normal';
  theme.value = 'system';
});

describe('the toolbar', () => {
  it('has no Mark known and no language in its More menu', () => {
    render(<Toolbar onOpenBook={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Mark known' })).toBeNull();
    expect(document.querySelector('#overflow-menu select')).toBeNull();
    const items = [...document.querySelectorAll('#overflow-menu .overflow-item')].map((el) => el.textContent?.trim());
    expect(items).toEqual(['Help', 'Reference', 'Focus', 'Underline unknown words', 'Settings', 'Open book', 'Close book']);
  });
});

describe('the Text sheet', () => {
  const button = () => screen.getByRole('button', { name: 'Text' });
  const sheet = () => document.getElementById('text-sheet')!;

  it('opens from its button and changes the text size, colour scheme and line spacing that Settings changes', () => {
    render(<Toolbar onOpenBook={() => {}} />);
    expect(button().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button());
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(sheet().classList.contains('open')).toBe(true);
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Larger text' }));
    expect(fontSize.value).toBe(19);
    fireEvent.click(within(sheet()).getByRole('radio', { name: /Sepia/ }));
    expect(theme.value).toBe('sepia');
    fireEvent.click(within(sheet()).getByRole('radio', { name: 'Loose' }));
    expect(lineSpacing.value).toBe('loose');
    // Still open after the changes: the reader sees the page change behind it.
    expect(sheet().classList.contains('open')).toBe(true);
  });

  it('closes with Escape, returning focus from inside it to the button', () => {
    render(<Toolbar onOpenBook={() => {}} />);
    fireEvent.click(button());
    within(sheet()).getByRole('button', { name: 'Smaller text' }).focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sheet().classList.contains('open')).toBe(false);
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button());
  });

  it('closes with a click outside it and with its button again', () => {
    render(
      <>
        <Toolbar onOpenBook={() => {}} />
        <p>outside</p>
      </>,
    );
    fireEvent.click(button());
    fireEvent.click(screen.getByText('outside'));
    expect(sheet().classList.contains('open')).toBe(false);
    fireEvent.click(button());
    expect(sheet().classList.contains('open')).toBe(true);
    fireEvent.click(button());
    expect(sheet().classList.contains('open')).toBe(false);
  });
});

describe('the bottom bar', () => {
  it('has no K in its key hints', () => {
    book.value = fakeBook;
    render(<BottomBar />);
    expect(document.querySelector('.bottom-bar-hints')?.textContent).toBe('Tab review · R reference · ? help');
  });

  it('opens the vocabulary panel filtered to a count’s level, and unfiltered from the saved count', () => {
    book.value = fakeBook;
    render(<BottomBar />);
    fireEvent.click(screen.getByRole('button', { name: /^3\s*learning$/ }));
    expect(panel.value).toBe('vocab');
    expect(vocabFilter.value).toBe(1);
    panel.value = null;
    fireEvent.click(screen.getByRole('button', { name: /saved$/ }));
    expect(panel.value).toBe('vocab');
    expect(vocabFilter.value).toBe('all');
  });

  it('opens Contents from the position', () => {
    book.value = fakeBook;
    render(<BottomBar />);
    const position = screen.getByRole('button', { name: /^Capítulo uno\s*·\s*25%$/ });
    expect(position.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(position);
    expect(panel.value).toBe('toc');
  });

  it('the panel opened by a count shows that level’s filter pressed, also when the panel is first fetched then', async () => {
    book.value = fakeBook;
    render(<App />);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^40\s*known$/ })));
    const pressed = await vi.waitFor(() => {
      const found = document.querySelector('#vocab-panel .vocab-lvl-btn[aria-pressed="true"]');
      if (!found) throw new Error('no filter pressed yet');
      return found;
    });
    expect(pressed.textContent).toMatch(/^Known/);
  });
});

describe('the review filter', () => {
  it('sits beside Exit in review and switches between all words and words not yet known', () => {
    book.value = fakeBook;
    reviewing.value = true;
    render(<BottomBar />);
    const all = screen.getByRole('button', { name: 'All words' });
    expect(all.getAttribute('aria-pressed')).toBe('false');
    expect(all.nextElementSibling?.getAttribute('aria-label')).toBe('Exit review');
    fireEvent.click(all);
    expect(reader.review.toggleFilter).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'All words' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('the book language', () => {
  it('is in Settings under "This book", first, while a book is open', async () => {
    book.value = fakeBook;
    render(<App />);
    await act(() => void (modal.value = 'settings'));
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    const first = dialog.querySelector('.settings-section h3');
    expect(first?.textContent).toBe('This book');
    expect(within(dialog).getByRole('combobox', { name: 'Book language' })).toBeTruthy();
  });

  it('is "Default language", not first, with no book open', async () => {
    render(<App />);
    await act(() => void (modal.value = 'settings'));
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    const headings = [...dialog.querySelectorAll('.settings-section h3')].map((h) => h.textContent);
    expect(headings).not.toContain('This book');
    expect(headings).toContain('Default language');
    expect(headings[0]).toBe('Appearance');
  });
});

describe('the start screen', () => {
  it('opens the vocabulary panel, without "In this book" or Mark known', async () => {
    render(<App />);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Vocabulary' })));
    expect(panel.value).toBe('vocab');
    const vocab = await vi.waitFor(() => {
      const found = document.querySelector('#vocab-panel.open');
      if (!found) throw new Error('the panel is not open yet');
      return found as HTMLElement;
    });
    expect(within(vocab).queryByRole('checkbox', { name: 'In this book' })).toBeNull();
    expect(vocab.querySelector('.vocab-mark-page-btn')).toBeNull();
  });

  it('opens practice', async () => {
    render(<App />);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Practice' })));
    expect(modal.value).toBe('practice');
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});

describe('practice settings from the practice dialog', () => {
  it('opens Settings, and closing Settings goes back to practice', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    await vocabulary.set('en', [{ word: 'house', level: 1 }]);
    render(<App />);
    await act(() => void (modal.value = 'practice'));
    fireEvent.click(await screen.findByRole('button', { name: 'Practice settings' }));
    expect(modal.value).toBe('settings');
    expect(settingsFromPractice.value).toBe(true);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await act(() => void fireEvent.click(within(dialog).getByRole('button', { name: 'Close' })));
    expect(modal.value).toBe('practice');
    expect(settingsFromPractice.value).toBe(false);
    await vocabulary.set('en', [{ word: 'house', level: 0 }]);
  });
});

