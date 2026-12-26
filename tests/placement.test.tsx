/**
 * Where functions sit (docs/real-book-test-report.md, "Planned: where each
 * function sits"), as the reading screen has them since stories R2 and R3:
 * the desk's Text sheet, the book language only in Settings, the start screen's links, and the
 * practice dialog's link to its settings.
 */
import type { Signal } from '@preact/signals';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { findDialog } from './find-dialog';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { loadReadingPart } from '../src/app/reading-part-loader';
import { reader } from '../src/app/book-reader';
import { Footline } from '../src/app/components/Footline';
import { TextSheet } from '../src/app/components/TextSheet';
import { closeDialog, closeSettings, escapeDialog, fontSize, lineSpacing, modal, openDataPage, panel, theme, vocabFilter } from '../src/app/state';
import type { Book } from '../src/types';
import { takeSettingsPlace } from '../src/app/settings-book';
import { textSheetOpen } from '../src/app/light-surfaces';

// Taps and changes to the words are not answered here: the reader is a stand-in.
vi.mock('../src/app/actions', () => ({}));
vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    // The top strip finds saved phrases in the open book (book-coverage.ts): none here.
    chunkSource: { patterns: () => null, subscribe: () => () => {} },
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      progress: signal(0.25),
      busy: signal(false),
      counts: signal({ 0: 12, 1: 3, 2: 40 }),
      partLabel: signal('Capítulo uno'),
      partFragment: signal<string | null | undefined>(undefined),
      rtl: signal(false),
      sectionLengths: signal(null),
      jumps: signal(0),
      screenSpan: () => null,
      position: () => null,
      headedFor: () => null,
      mount: vi.fn(() => () => {}),
      firstStop: vi.fn(() => null),
      stepsStartAt: vi.fn(),
    },
  };
});
vi.mock('../src/app/book-language', () => ({ changeLanguage: vi.fn(async () => {}) }));
vi.mock('../src/app/open-book', () => ({ openBookFile: vi.fn(async () => {}), closeBook: vi.fn() }));
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn(async () => {}) }));
vi.mock('../src/app/open-word', () => ({ retryDefinition: vi.fn() }));
vi.mock('../src/app/pressed-word', () => ({
  wordPieces: (span: HTMLElement) => [span],
  pressedWordRect: () => null,
  pressedSentenceRect: () => null,
  pressedWordSpan: () => null,
  pressedWordScroller: () => null,
}));

const book = reader.book as unknown as Signal<Book | null>;
const fakeBook = { title: 'Test', author: '', language: 'es', toc: [], sectionCount: 3 } as unknown as Book;

beforeAll(async () => {
  // The reading app comes after the start page (main.tsx): here it is there before the first render.
  await loadReadingPart();
  await import('../src/app/components/settings/SettingsBook');
  await import('../src/app/components/VocabPanel');
  await import('../src/app/components/PracticeView');
}, 30_000);

afterEach(async () => {
  cleanup();
  // Preact runs the effects' clean-ups of the unmounted app after a frame (a timer under jsdom): let them run while
  // the document is still there, or one fires after the file's environment is gone and fails the whole run.
  await new Promise((resolve) => setTimeout(resolve, 100));
  book.value = null;
  panel.value = null;
  modal.value = null;
  vocabFilter.value = 'all';
  fontSize.value = 18;
  lineSpacing.value = 'normal';
  theme.value = 'system';
});

describe('the Text sheet, from the desk', () => {
  const sheet = () => document.getElementById('text-sheet')!;
  function openText(): HTMLElement {
    book.value = fakeBook;
    render(
      <>
        <TextSheet />
        <Footline />
        <p>outside</p>
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    return screen.getByRole('button', { name: 'Close' });
  }

  it('opens from the desk and changes the text size, colour scheme and line spacing that Settings changes', () => {
    const close = openText();
    expect(close.getAttribute('aria-expanded')).toBe('true');
    expect(sheet().classList.contains('open')).toBe(true);
    // The same nine stops as Settings › Try on › Page (DD3): from 18 px, the next is 20.
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Larger text' }));
    expect(fontSize.value).toBe(20);
    fireEvent.click(within(sheet()).getByRole('radio', { name: /Sepia/ }));
    expect(theme.value).toBe('sepia');
    fireEvent.click(within(sheet()).getByRole('radio', { name: 'Loose' }));
    expect(lineSpacing.value).toBe('loose');
    // Still open after the changes: the reader sees the page change behind it.
    expect(sheet().classList.contains('open')).toBe(true);
  });

  it('is titled Text and opens Settings at Try on › Page for fonts, margins and more (D1)', () => {
    openText();
    expect(within(sheet()).getByRole('heading', { name: 'Text' })).toBeTruthy();
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Settings' }));
    expect(document.getElementById('text-sheet')).toBeNull(); // drawn only while open (it leaves as a copy, motion.ts)
    expect(modal.value).toBe('settings');
    expect(takeSettingsPlace()).toEqual({ page: 'text' });
  });

  it('comes back open one step back out of Settings (Escape, the phone’s back); Close closes to the book (R23 sam-6)', async () => {
    for (const close of ['button', 'escape'] as const) {
      openText();
      fireEvent.click(within(sheet()).getByRole('button', { name: 'Settings' }));
      takeSettingsPlace(); // What the settings book does as it opens; it is not drawn here.
      await act(() => (close === 'button' ? closeSettings() : escapeDialog()));
      expect(modal.value).toBe(null);
      if (close === 'escape') expect(sheet().classList.contains('open')).toBe(true);
      else expect(textSheetOpen.value).toBe(false);
      cleanup();
      textSheetOpen.value = false;
    }
  });

  it('closes with Escape, returning focus from inside it to the footline', () => {
    const close = openText();
    within(sheet()).getByRole('button', { name: 'Smaller text' }).focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.getElementById('text-sheet')).toBeNull(); // drawn only while open (it leaves as a copy, motion.ts)
    expect(document.activeElement).toBe(close);
  });

  it('closes with a click outside it, and with the footline’s Close where ⋯ was', () => {
    openText();
    fireEvent.click(screen.getByText('outside'));
    expect(document.getElementById('text-sheet')).toBeNull(); // drawn only while open (it leaves as a copy, motion.ts)
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    expect(sheet().classList.contains('open')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.getElementById('text-sheet')).toBeNull(); // drawn only while open (it leaves as a copy, motion.ts)
  });
});

describe('the book language', () => {
  /** Opens Settings and turns to the Language tab. */
  async function fixPage() {
    render(<App />);
    await act(() => void (modal.value = 'settings'));
    const settings = await findDialog('Settings');
    await act(() => void fireEvent.click(within(settings).getByRole('tab', { name: 'Language' })));
    return findDialog('Settings');
  }

  it('is the first choice on Language while a book is open', async () => {
    book.value = fakeBook;
    const dialog = await fixPage();
    const pills = dialog.querySelectorAll('.ink-pill');
    expect(pills[0]?.getAttribute('aria-label')).toMatch(/^Book language: /);
  });

  it('is "Default book language" with no book open', async () => {
    const dialog = await fixPage();
    expect(within(dialog).getByRole('button', { name: /^Default book language: / })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /^Book language: / })).toBeNull();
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
  it('fold out in place, so practice is never left', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    await vocabulary.set('en', [{ word: 'house', level: 1 }]);
    render(<App />);
    await act(() => void (modal.value = 'practice'));
    const button = await screen.findByRole('button', { name: 'Practice settings' });
    await act(() => void fireEvent.click(button));
    expect(modal.value).toBe('practice');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    // The Practice page's practice choices, here.
    expect(within(document.getElementById('practice-settings')!).getByRole('checkbox', { name: 'Include saved phrases in practice' })).toBeTruthy();
    await act(() => void fireEvent.click(button));
    expect(document.getElementById('practice-settings')).toBeNull();
    await vocabulary.set('en', [{ word: 'house', level: 0 }]);
  });
});

describe('closing Settings opened from somewhere else', () => {
  it('goes back to Help when Help opened it, one step back; its Close closes', () => {
    modal.value = 'help';
    openDataPage('help');
    expect(modal.value).toBe('settings');
    escapeDialog();
    expect(modal.value).toBe('help');
    openDataPage('help');
    closeDialog();
    expect(modal.value).toBe(null);
  });

  it('goes back to the page when the start page or the desk opened it', () => {
    openDataPage();
    closeSettings();
    expect(modal.value).toBe(null);
    modal.value = 'settings';
    closeDialog();
    expect(modal.value).toBe(null);
  });

  it('forgets where it came from once something else replaced it', () => {
    openDataPage('help');
    modal.value = null;
    modal.value = 'settings';
    closeSettings();
    expect(modal.value).toBe(null);
  });
});
