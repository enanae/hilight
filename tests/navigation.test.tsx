import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { bottomBarShows } from '../src/app/bottom-bar';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader as mockedReader } from '../src/app/book-reader';
import { closeBook } from '../src/app/open-book';
import { Footline } from '../src/app/components/Footline';
import { RunningHead } from '../src/app/components/RunningHead';
import { TocPanel } from '../src/app/components/TocPanel';
import { closeLightSurfaces, textSheetOpen } from '../src/app/light-surfaces';
import { shelfRead } from '../src/app/shelf';
import { handleKeydown, SHORTCUTS } from '../src/app/shortcuts';
import { appLanguage, modal, panel } from '../src/app/state';
import { openPanelToChange } from '../src/app/word-mode';
import { sectionNoun } from '../src/reader/reader';
import type { Book, TocItem } from '../src/types';

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    // The top strip finds saved phrases in the open book (book-coverage.ts): none here.
    chunkSource: { patterns: () => null, subscribe: () => () => {} },
    reader: {
      screenSpan: () => null,
      marking: signal(false),
      book: signal(null),
      sectionIndex: signal(0),
      progress: signal(0),
      sectionLengths: signal(null),
      rtl: signal(false),
      counts: signal({ 0: 0, 1: 0, 2: 0 }),
      partLabel: signal<string | null>(null),
      partFragment: signal<string | null | undefined>(undefined),
      goTo: vi.fn(async () => {}),
      returnTo: vi.fn(async () => {}),
      position: vi.fn(() => ({ sectionIndex: 0, scrollFraction: 0 })),
      headedFor: () => null,
      firstStop: vi.fn(() => null),
      stepsStartAt: vi.fn(),
    },
  };
});
vi.mock('../src/app/open-book', () => ({ closeBook: vi.fn(), openShelfBook: vi.fn(async () => {}) }));
vi.mock('../src/app/word-mode', async (original) => ({ ...(await original<typeof import('../src/app/word-mode')>()), openPanelToChange: vi.fn() }));
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn(async () => {}) }));

// The mock's signals are writable; the real reader exposes them read-only.
const reader = mockedReader as unknown as {
  book: { value: Book | null };
  sectionIndex: { value: number };
  progress: { value: number };
  partLabel: { value: string | null };
  sectionLengths: { value: number[] | null };
  goTo: ReturnType<typeof vi.fn>;
};

const entry = (label: string, sectionIndex: number | null, children: TocItem[] = []): TocItem => ({
  label,
  location: sectionIndex === null ? null : { sectionIndex, fragment: null },
  children,
});

function book(sectionCount: number, toc: TocItem[]): Book {
  return { title: 'T', author: '', language: 'es', toc, sectionCount } as Partial<Book> as Book;
}

beforeEach(() => {
  vi.clearAllMocks();
  reader.book.value = null;
  reader.sectionIndex.value = 0;
  reader.progress.value = 0;
  reader.partLabel.value = null;
  panel.value = null;
});

afterEach(cleanup);

describe('position in the book', () => {
  const place = (container: Element) => container.querySelector<HTMLElement>('.footline-place')!.textContent?.replace(/\u00a0/g, ' ');

  it('the footline shows the contents entry on screen and how far through the book, when that is the choice (RK2)', () => {
    bottomBarShows.value = 'book';
    reader.book.value = book(25, []);
    reader.sectionLengths.value = Array.from({ length: 25 }, () => 1000);
    reader.sectionIndex.value = 21;
    reader.progress.value = 0.508;
    reader.partLabel.value = '第二章 消えたガラス';
    const { container } = render(<Footline />);
    // Rounded down (RK7).
    expect(place(container)).toBe('第二章 消えたガラス · 50% of the book');
    act(() => {
      reader.progress.value = 0.52;
      reader.partLabel.value = null;
    });
    expect(place(container)).toBe('52% of the book');
    reader.sectionLengths.value = null;
    bottomBarShows.value = 'pages-left';
  });

  it('the footline shows the pages left in the chapter by default (RK2)', () => {
    const toc = [1, 2, 3].map((n) => ({ label: `Capítulo ${n}`, href: `c${n}.xhtml`, location: { sectionIndex: n - 1, fragment: null }, children: [] }));
    reader.book.value = book(3, toc);
    reader.sectionLengths.value = [4500, 4500, 4500];
    reader.sectionIndex.value = 1;
    // On its first page, a chapter of three pages has two left after it; a third of the way in, on its second, one.
    reader.progress.value = 4500 / 13500;
    reader.partLabel.value = 'Capítulo 2';
    const { container } = render(<Footline />);
    expect(place(container)).toBe('Capítulo 2 · 2 pages left in this chapter');
    act(() => void (reader.progress.value = 6000 / 13500));
    expect(place(container)).toBe('Capítulo 2 · 1 page left in this chapter');
    act(() => void (reader.progress.value = 8900 / 13500));
    expect(place(container)).toBe('Capítulo 2 · Last page of this chapter');
    reader.sectionLengths.value = null;
  });

  it('the footline shows no percentage while the book is being measured', () => {
    reader.book.value = book(25, []);
    (reader.progress as { value: number | null }).value = null;
    reader.partLabel.value = '第二章 消えたガラス';
    const { container } = render(<Footline />);
    expect(place(container)).toBe('第二章 消えたガラス');
  });

  it('the footline is empty while no book is open', () => {
    const { container } = render(<Footline />);
    expect(container.querySelector('.footline-row')).toBeNull();
  });
});

describe('contents panel', () => {
  it('marks the last entry at or before the shown section as current', () => {
    reader.book.value = book(10, [
      entry('One', 0, [entry('One A', 2), entry('One B', 4)]),
      entry('Notes', null),
      entry('Two', 6),
    ]);
    reader.sectionIndex.value = 5;
    render(<TocPanel />);
    const current = () => screen.getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'true');
    const names = () => current().map((b) => b.querySelector('.toc-name')?.textContent);
    expect(names()).toEqual(['One B']);
    act(() => void (reader.sectionIndex.value = 9));
    expect(names()).toEqual(['Two']);
  });
});

describe('chapter or section', () => {
  const chapters = book(10, [entry('A', 0), entry('B', 5)]);
  const pages = book(99, [entry('Contents', 0, [entry('Part', 1)])]);

  it('sectionNoun counts the nested entries against a fifth of the sections', () => {
    expect(sectionNoun(chapters)).toBe('chapter');
    expect(sectionNoun(pages)).toBe('section');
    expect(sectionNoun(null)).toBe('chapter');
  });

  it('the K help uses it', () => {
    reader.book.value = pages;
    const markKnown = SHORTCUTS.find((s) => s.keys.includes('k'))!;
    expect(markKnown.help).toBe('Mark the unknown words of this section as known (other levels stay)');
    reader.book.value = chapters;
    expect(markKnown.help).toBe('Mark the unknown words of this chapter as known (other levels stay)');
  });
});

describe('the desk (R3)', () => {
  it('⋯ opens the tools menu in its groups, Vocabulary first (nearest the thumb); Close is the same button (SP4)', () => {
    reader.book.value = book(10, []);
    render(<Footline />);
    const row = screen.getByRole('button', { name: 'Menu' });
    expect(row.querySelector('.footline-end .icon')).toBeTruthy();
    fireEvent.click(row);
    const places = [...document.querySelectorAll('#desk .desk-place')];
    expect(places.map((b) => b.textContent)).toEqual(['Vocabulary', 'Practice', 'Sort words', 'Text', 'Word panel', 'Contents', 'Reading log', 'Backups', 'Settings', 'Help', 'Home']);
    expect(document.querySelectorAll('#desk .tools-menu-group').length).toBe(4);
    expect(row.textContent).toContain('Close');
    expect(row.getAttribute('aria-label')).toBe('Close');
    fireEvent.click(row);
    expect(document.querySelector('#desk')).toBeNull();
  });

  it('a place opens what it names and closes the desk; the footline then closes that panel', () => {
    reader.book.value = book(10, []);
    render(<Footline />);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Contents' }));
    expect(panel.value).toBe('toc');
    expect(document.querySelector('#desk')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(panel.value).toBeNull();
  });

  it('every place shows a key of its own, and the key opens what the row opens (Ane, 25 Dec 2026)', () => {
    reader.book.value = book(10, []);
    render(<Footline />);
    const menu = () => fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    /** What is open after `open`, everything closed again; Home opens nothing and closes the book instead, and Word panel opens a word of the book. */
    const openedBy = (open: () => void) => {
      vi.mocked(closeBook).mockClear();
      vi.mocked(openPanelToChange).mockClear();
      act(open);
      const opened = { panel: panel.value, modal: modal.value, text: textSheetOpen.value, home: vi.mocked(closeBook).mock.calls.length, wordPanel: vi.mocked(openPanelToChange).mock.calls.length };
      act(() => {
        closeLightSurfaces();
        panel.value = null;
        modal.value = null;
      });
      return opened;
    };
    const nothing = openedBy(() => {});
    menu();
    const places = [...document.querySelectorAll('#desk .desk-place')].map((row) => ({ name: row.textContent!, key: row.getAttribute('aria-keyshortcuts')! }));
    act(() => void closeLightSurfaces());
    expect(new Set(places.map((place) => place.key)).size).toBe(places.length);
    for (const { name, key } of places) {
      menu();
      const byRow = openedBy(() => void fireEvent.click(screen.getByRole('button', { name })));
      const byKey = openedBy(() => handleKeydown(new KeyboardEvent('keydown', { key: key.toLowerCase() })));
      expect(byKey, `${key} opens ${name}`).toEqual(byRow);
      expect(byKey, name).not.toEqual(nothing);
    }
  });

  it('Practice opens the practice start choice (Q4); other books are on the shelf, not the desk (DD7)', () => {
    reader.book.value = book(10, []);
    render(<Footline />);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(screen.queryByRole('button', { name: 'Other books' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
    expect(modal.value).toBe('practice');
  });
});

describe('the book in the bottom bar', () => {
  const pressBook = () => fireEvent.click(document.querySelector('#btn-contents')!);

  it('is named with its title, and opens and closes Contents', () => {
    reader.book.value = book(10, []);
    render(<Footline />);
    const name = screen.getByRole('button', { name: /^Contents: ?T/ });
    expect(name.getAttribute('aria-expanded')).toBe('false');
    pressBook();
    expect(panel.value).toBe('toc');
    expect(name.getAttribute('aria-expanded')).toBe('true');
    pressBook();
    expect(panel.value).toBeNull();
  });

  it('is the name alone: the pages left under it are not part of its button', () => {
    reader.book.value = book(10, []);
    render(<Footline />);
    expect(document.querySelector('.footline-place')!.closest('button')).toBeNull();
  });

  it('only closes the menu when the menu is open', () => {
    reader.book.value = book(10, []);
    render(<Footline />);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    pressBook();
    expect(document.querySelector('#desk')).toBeNull();
    expect(panel.value).toBeNull();
  });

  it('puts Contents in the place of Vocabulary', () => {
    reader.book.value = book(10, []);
    panel.value = 'vocab';
    render(<Footline />);
    pressBook();
    expect(panel.value).toBe('toc');
  });
});

describe('the way home (R21 D)', () => {
  it('the menu ends with Home, "Hi" in a house, which goes to the start page keeping the book', () => {
    reader.book.value = book(10, []);
    render(<Footline />);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const home = screen.getByRole('button', { name: 'Home' });
    expect(home.querySelector('.home-mark .house-letters')).not.toBeNull();
    expect(home.getAttribute('aria-keyshortcuts')).toBe('H');
    vi.mocked(closeBook).mockClear();
    fireEvent.click(home);
    expect(closeBook).toHaveBeenCalled();
  });
});

describe('the shelf (DD7)', () => {
  it('starts with Start page, which goes to the start page keeping the book (Q3, R21 D), and ends with Open a book', () => {
    reader.book.value = book(10, []);
    const openFile = vi.fn();
    render(<RunningHead onOpenBook={openFile} />);
    // Hidden until the shelf has been read, so that the house does not grow under the reader's eyes.
    expect(screen.queryByRole('button', { name: 'Home and your books' })).toBeNull();
    act(() => void (shelfRead.value = true));
    fireEvent.click(screen.getByRole('button', { name: 'Home and your books' }));
    const tiles = [...document.querySelectorAll('#shelf .shelf-tile')].map((tile) => tile.textContent);
    expect(tiles[0]).toBe('Home');
    expect(tiles.at(-1)).toBe('Open a book');
    expect(tiles).not.toContain('More books');
    // The same picture as the menu's Home row.
    expect(document.querySelector('#shelf .shelf-tile .home-mark .house-letters')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(closeBook).toHaveBeenCalled();
    expect(document.querySelector('#shelf')?.hasAttribute('hidden')).toBe(true);
  });
});

describe('appLanguage', () => {
  it('maps Norwegian codes to nb and drops codes the app has no entry for', () => {
    expect(appLanguage('no')).toBe('nb');
    expect(appLanguage('nn')).toBe('nb');
    expect(appLanguage('es')).toBe('es');
    expect(appLanguage('he')).toBeNull();
    expect(appLanguage(null)).toBeNull();
  });
});
