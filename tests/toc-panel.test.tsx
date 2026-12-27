import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { bookReading, updateReading } from '../src/app/book-reading';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader as mockedReader } from '../src/app/book-reader';
import { TocPanel } from '../src/app/components/TocPanel';
import { actionToast, panel } from '../src/app/state';
import { keptPlace } from '../src/app/back-to-place';
import { readShare } from '../src/app/reader-place';
import type { Book, TocItem } from '../src/types';

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      screenSpan: () => null,
      marking: signal(false),
      sectionScreens: vi.fn(() => null),
      screensLeft: vi.fn(() => null),
      charsPerScreen: vi.fn(() => null),
      book: signal(null),
      sectionIndex: signal(0),
      partFragment: signal(undefined),
      sectionLengths: signal(null),
      progress: signal(null),
      rtl: signal(false),
      goTo: vi.fn(async () => {}),
      returnTo: vi.fn(async () => {}),
      position: vi.fn(() => ({ sectionIndex: 1, scrollFraction: 0.5 })),
      headedFor: () => null,
    },
  };
});

// The mock's signals are writable; the real reader exposes them read-only.
const reader = mockedReader as unknown as {
  book: { value: Book | null };
  sectionIndex: { value: number };
  partFragment: { value: string | null | undefined };
  sectionLengths: { value: readonly number[] | null };
  progress: { value: number | null };
  rtl: { value: boolean };
  goTo: ReturnType<typeof vi.fn>;
  returnTo: ReturnType<typeof vi.fn>;
  screensLeft: ReturnType<typeof vi.fn>;
  charsPerScreen: ReturnType<typeof vi.fn>;
  sectionScreens: ReturnType<typeof vi.fn>;
};

const entry = (label: string, sectionIndex: number | null, children: TocItem[] = []): TocItem => ({
  label,
  location: sectionIndex === null ? null : { sectionIndex, fragment: null },
  children,
});

function book(toc: TocItem[], sectionCount = 2000): Book {
  return { title: 'T', author: '', language: 'en', toc, sectionCount } as Partial<Book> as Book;
}

/** 15 chapters of 10 sections of 9 subsections: 1,515 entries, one section each, in reading order. */
function textbook(): TocItem[] {
  let section = 0;
  return Array.from({ length: 15 }, (_, c) =>
    entry(`Chapter ${c + 1}`, section++, Array.from({ length: 10 }, (_, s) =>
      entry(`${c + 1}.${s + 1}`, section++, Array.from({ length: 9 }, (_, u) => entry(`${c + 1}.${s + 1}.${u + 1}`, section++))),
    )),
  );
}

const linkButtons = () => [...document.querySelectorAll<HTMLButtonElement>('.toc-link')];
const current = () => linkButtons().filter((b) => b.getAttribute('aria-current') === 'true');
/** An entry's name, without the note under it ("You are here", "11 pages"). */
const nameOf = (b: Element) => b.querySelector('.toc-name')?.textContent;
const toggleFor = (label: string) => screen.getByRole('button', { name: `Subsections under ${label}` });

const scrollIntoView = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  bookReading.value = {};
  Element.prototype.scrollIntoView = scrollIntoView;
  reader.book.value = null;
  reader.sectionIndex.value = 0;
  reader.sectionLengths.value = null;
  reader.progress.value = null;
  panel.value = null;
  actionToast.value = null;
  keptPlace.value = null;
});

afterEach(cleanup);

describe('a long nested table of contents', () => {
  it('opens with the top level and the branch of the current section only, the current entry scrolled into view', () => {
    reader.book.value = book(textbook());
    // Chapter 3 starts at 2 * 101 = 202; its section 3.2 at 213, and 3.2.4 at 217.
    reader.sectionIndex.value = 217;
    panel.value = 'toc';
    render(<TocPanel />);
    expect(screen.getAllByRole('button').length).toBeLessThan(100);
    expect(current().map(nameOf)).toEqual(['3.2.4']);
    expect(toggleFor('Chapter 3').getAttribute('aria-expanded')).toBe('true');
    expect(toggleFor('3.2').getAttribute('aria-expanded')).toBe('true');
    expect(toggleFor('Chapter 2').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('2.1')).toBeNull();
    // Only the list scrolls: scrollIntoView would scroll the document too, which in Safari pushed the screen up.
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('scrolls the current entry to the middle of the list by scrolling the list alone', () => {
    const box = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) });
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.classList.contains('toc-list')) return box(100, 400);
      if (this.getAttribute('aria-current') === 'true') return box(900, 950);
      return box(0, 0);
    });
    try {
      reader.book.value = book(textbook());
      reader.sectionIndex.value = 217;
      panel.value = 'toc';
      render(<TocPanel />);
      // The entry's middle (925) to the list's middle (250).
      expect(document.querySelector<HTMLElement>('.toc-list')!.scrollTop).toBe(675);
      expect(scrollIntoView).not.toHaveBeenCalled();
    } finally {
      rect.mockRestore();
    }
  });

  it('expands and collapses a branch', () => {
    reader.book.value = book(textbook());
    panel.value = 'toc';
    render(<TocPanel />);
    expect(screen.queryByText('2.1')).toBeNull();
    fireEvent.click(toggleFor('Chapter 2'));
    expect(toggleFor('Chapter 2').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('2.10')).toBeTruthy();
    expect(screen.queryByText('2.1.1')).toBeNull();
    fireEvent.click(toggleFor('Chapter 2'));
    expect(screen.queryByText('2.1')).toBeNull();
  });

  it('expands the branch of the section shown when the panel opens again', () => {
    reader.book.value = book(textbook());
    render(<TocPanel />);
    expect(screen.queryByText('Chapter 1')).toBeTruthy();
    expect(screen.queryByText('1.1')).toBeNull();
    reader.sectionIndex.value = 1514;
    act(() => void (panel.value = 'toc'));
    expect(current().map(nameOf)).toEqual(['15.10.9']);
  });

  it('starts over when another book is opened', () => {
    reader.book.value = book(textbook());
    panel.value = 'toc';
    render(<TocPanel />);
    fireEvent.click(toggleFor('Chapter 2'));
    act(() => void (reader.book.value = book(textbook())));
    expect(screen.queryByText('2.1')).toBeNull();
  });

  it('goes to an entry and closes the panel', () => {
    reader.book.value = book(textbook());
    panel.value = 'toc';
    render(<TocPanel />);
    fireEvent.click(toggleFor('Chapter 2'));
    fireEvent.click(screen.getByRole('button', { name: '2.3' }));
    expect(reader.goTo).toHaveBeenCalledWith({ sectionIndex: 122, fragment: null });
    expect(panel.value).toBeNull();
  });
});

describe('right-to-left titles', () => {
  afterEach(() => void (reader.rtl.value = false));

  it('lets each entry take its direction from its own text, isolated, the entry itself following the list', () => {
    reader.book.value = book([entry('الفصل الأول', 0), entry('Chapter 2', 1)]);
    panel.value = 'toc';
    render(<TocPanel />);
    expect(linkButtons().map((b) => b.getAttribute('dir'))).toEqual([null, null]);
    expect(linkButtons().map((b) => b.querySelector('.toc-name')?.tagName)).toEqual(['BDI', 'BDI']);
  });

  it('runs the panel right to left for a right-to-left book, its own labels left to right', () => {
    reader.book.value = book([entry('الفصل الأول', 0), entry('pottermore.com', 1)]);
    reader.rtl.value = true;
    panel.value = 'toc';
    render(<TocPanel />);
    const tocPanel = document.getElementById('toc-panel')!;
    expect(tocPanel.getAttribute('dir')).toBe('rtl');
    expect(tocPanel.querySelector('.toc-header')?.getAttribute('dir')).toBe('ltr');
    expect(tocPanel.querySelector('.toc-list')?.closest('[dir]')).toBe(tocPanel);
  });

  it('leaves a left-to-right book’s panel without a direction of its own', () => {
    reader.book.value = book([entry('One', 0)]);
    panel.value = 'toc';
    render(<TocPanel />);
    expect(document.getElementById('toc-panel')?.hasAttribute('dir')).toBe(false);
  });
});

describe('entries that share a section', () => {
  const at = (label: string, sectionIndex: number, fragment: string | null): TocItem => ({
    label,
    location: { sectionIndex, fragment },
    children: [],
  });
  // Chapters 1 to 3 in section 5, told apart by fragment; chapter 4 at the top of section 6.
  const shared = () => [at('One', 5, null), at('Two', 5, 'c2'), at('Three', 5, 'c3'), at('Four', 6, null)];

  it('marks the first entry of the shown section, not the last', () => {
    reader.book.value = book(shared(), 10);
    reader.sectionIndex.value = 5;
    panel.value = 'toc';
    render(<TocPanel />);
    expect(current().map(nameOf)).toEqual(['One']);
  });

  it('marks the entry chosen while its section is shown, and goes to its fragment', () => {
    reader.book.value = book(shared(), 10);
    reader.sectionIndex.value = 5;
    panel.value = 'toc';
    render(<TocPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Three' }));
    expect(reader.goTo).toHaveBeenCalledWith({ sectionIndex: 5, fragment: 'c3' });
    act(() => void (panel.value = 'toc'));
    expect(current().map(nameOf)).toEqual(['Three']);
    act(() => void (reader.sectionIndex.value = 6));
    expect(current().map(nameOf)).toEqual(['Four']);
  });

  it('marks the chapter on screen, followed by scrolling, over the one chosen before (bug check, 4 Dec)', () => {
    reader.book.value = book(shared(), 10);
    reader.sectionIndex.value = 5;
    reader.partFragment.value = 'c2';
    panel.value = 'toc';
    render(<TocPanel />);
    expect(current().map(nameOf)).toEqual(['Two']);
    fireEvent.click(screen.getByRole('button', { name: 'One' }));
    act(() => void (reader.partFragment.value = null));
    act(() => void (panel.value = 'toc'));
    expect(current().map(nameOf)).toEqual(['One']);
    act(() => void (reader.partFragment.value = 'c3'));
    expect(current().map(nameOf)).toEqual(['Three']);
    reader.partFragment.value = undefined;
  });
});

describe('a short or flat table of contents', () => {
  it('is fully expanded when it has at most 60 entries', () => {
    reader.book.value = book([
      entry('One', 0, [entry('One A', 1, [entry('One A i', 2)]), entry('One B', 3)]),
      ...Array.from({ length: 16 }, (_, i) => entry(`Chapter ${i + 2}`, i + 4)),
    ]);
    render(<TocPanel />);
    expect(linkButtons()).toHaveLength(20);
    expect(toggleFor('One').getAttribute('aria-expanded')).toBe('true');
    expect(toggleFor('One A').getAttribute('aria-expanded')).toBe('true');
  });

  it('renders every entry of a flat list, with no disclosure buttons', () => {
    reader.book.value = book(Array.from({ length: 2000 }, (_, i) => entry(`Chapter ${i + 1}`, i)));
    reader.sectionIndex.value = 1999;
    panel.value = 'toc';
    render(<TocPanel />);
    expect(linkButtons()).toHaveLength(2000);
    expect(document.querySelector('.toc-toggle')).toBeNull();
    expect(current().map(nameOf)).toEqual(['Chapter 2000']);
  });
});

describe('a book that opens on a cover', () => {
  // As the Spanish novel of the test readers: file 1 the cover (an image, its own entry), file 2 a blurb with no entry, file 3 the title page.
  const coverBook = (): Book =>
    ({
      ...book([entry('Cubierta', 0), entry('Harry Potter', 2, [entry('1 El niño que vivió', 6)])], 23),
      textBlocks: vi.fn(async (index: number) => (index === 0 ? [] : ['Some text.'])),
    }) as Book;

  it('marks no entry while the file after the cover is shown, and the cover entry on the cover', async () => {
    reader.book.value = coverBook();
    reader.sectionIndex.value = 1;
    panel.value = 'toc';
    render(<TocPanel />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(current().map(nameOf)).toEqual([]);
    await act(() => {
      reader.sectionIndex.value = 0;
    });
    expect(current().map(nameOf)).toEqual(['Cubierta']);
  });

  it('still marks the entry before a section with none when that entry has text', async () => {
    reader.book.value = coverBook();
    // Section 7 is inside chapter 1, whose entry points at section 6.
    reader.sectionIndex.value = 7;
    panel.value = 'toc';
    render(<TocPanel />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(current().map(nameOf)).toEqual(['1 El niño que vivió']);
  });
});

describe('a contents page (D2)', () => {
  // Four chapters, one section each, of 3,000, 1,500, 6,000 and 1,500 characters: 2, 1, 4 and 1 pages.
  const chapters = () => book([entry('Uno', 0), entry('Dos', 1), entry('Tres', 2), entry('Cuatro', 3)], 4);
  const row = (name: string) => linkButtons().find((b) => nameOf(b) === name)!;
  // What the row says beside the name: "You are here" under it and the pages at its end, read together.
  const noteOf = (name: string) =>
    [row(name).querySelector('.toc-number-read')?.textContent, row(name).querySelector('.toc-note')?.textContent, row(name).querySelector('.toc-pages')?.textContent].filter(Boolean).join(' · ') || null;

  beforeEach(() => {
    reader.book.value = chapters();
    reader.sectionLengths.value = [3000, 1500, 6000, 1500];
    // Halfway into Tres: 4,500 + 3,000 of 12,000 characters, on its third page of four, one after it.
    reader.sectionIndex.value = 2;
    reader.progress.value = 7500 / 12000;
    // A jump lands at the start of its section.
    reader.goTo.mockImplementation(async ({ sectionIndex }: { sectionIndex: number }) => {
      reader.progress.value = ([0, 3000, 4500, 10500][sectionIndex] ?? 0) / 12000;
    });
    panel.value = 'toc';
  });

  it('is titled Contents and has no slider', () => {
    render(<TocPanel />);
    expect(screen.getByRole('heading', { name: 'Contents' })).toBeTruthy();
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('ticks only the chapters read to their end, keeping their pages, says the pages left in the one the reader is in, and gives the rest in pages (RK1)', () => {
    // Uno was read to its end; Dos was jumped over.
    updateReading(reader.book.value!, (entry) => ({ ...entry, read: ['0'] }));
    render(<TocPanel />);
    expect([noteOf('Uno'), noteOf('Dos'), noteOf('Tres'), noteOf('Cuatro')]).toEqual(['Read · 2 pages', '1 page', 'You are here · 1 page left', '1 page']);
    const entries = [...document.querySelectorAll('.toc-entry')];
    expect(entries.map((li) => li.className)).toEqual(['toc-entry read', 'toc-entry ahead', 'toc-entry here', 'toc-entry ahead']);
    // A plain list (open points P3): no tick or dot in front of the names.
    expect(document.querySelectorAll('.toc-mark')).toHaveLength(0);
  });

  it('counts pages in the reader\'s screens once they are measured, the pages left as the bottom bar does', () => {
    reader.charsPerScreen.mockReturnValue(750);
    reader.screensLeft.mockReturnValue(5.4);
    render(<TocPanel />);
    expect(linkButtons().map((b) => b.querySelector('.toc-pages')?.textContent)).toEqual(['4 pages', '2 pages', '6 pages left', '2 pages']);
    reader.charsPerScreen.mockReturnValue(null);
    reader.screensLeft.mockReturnValue(null);
  });

  it('counts a chapter shown in the screens it filled, so its first page says one page fewer (R21 kasia-1, inspect-3)', () => {
    reader.charsPerScreen.mockReturnValue(750);
    // Cuatro was shown: 2.3 screens, with a picture its characters do not count. Dos was not.
    reader.sectionScreens.mockImplementation((index: number) => (index === 3 ? 2.3 : null));
    try {
      render(<TocPanel />);
      expect(linkButtons().map((b) => b.querySelector('.toc-pages')?.textContent)).toEqual(['4 pages', '2 pages', '3 pages left', '3 pages']);
    } finally {
      reader.charsPerScreen.mockReturnValue(null);
      reader.sectionScreens.mockImplementation(() => null);
    }
  });

  it('says "last page" near a chapter\'s end, as the bottom bar does', () => {
    reader.progress.value = 10000 / 12000;
    render(<TocPanel />);
    expect(noteOf('Tres')).toBe('You are here · last page');
  });

  it('puts the pages in grey at the row\'s end, and a thin bar for how far in only on the row the reader is in (P3)', () => {
    render(<TocPanel />);
    expect(linkButtons().map((b) => b.querySelector('.toc-pages')?.textContent)).toEqual(['2 pages', '1 page', '1 page left', '1 page']);
    const bars = [...document.querySelectorAll<HTMLElement>('.toc-progress > i')];
    expect(bars.map((bar) => bar.style.width)).toEqual(['50%']);
    expect(bars[0]!.closest('.toc-entry')!.classList.contains('here')).toBe(true);
  });

  it('after a jump, offers the way back to the place left in the slip, and goes back there', async () => {
    render(<TocPanel />);
    fireEvent.click(row('Cuatro'));
    expect(panel.value).toBeNull();
    expect(reader.goTo).toHaveBeenCalledWith({ sectionIndex: 3, fragment: null });
    await act(async () => {
      await Promise.resolve();
    });
    expect(actionToast.value).toMatchObject({ message: 'You were 50% into Tres.', label: 'Back to my place' });
    actionToast.value!.run();
    expect(reader.returnTo).toHaveBeenCalledWith({ sectionIndex: 1, scrollFraction: 0.5 });
    expect(keptPlace.value).toBeNull();
  });

  it('keeps the first place over a second jump, and lets it go once the reader reads on for a page', async () => {
    render(<TocPanel />);
    fireEvent.click(row('Cuatro'));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => void (panel.value = 'toc'));
    fireEvent.click(row('Uno'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(actionToast.value).toMatchObject({ message: 'You were 50% into Tres.' });
    // Gone back further (Previous chapter), they read on from there.
    act(() => void (reader.progress.value = 0.1));
    expect(actionToast.value).toMatchObject({ message: 'You were 50% into Tres.' });
    act(() => void (reader.progress.value = 0.12));
    expect(keptPlace.value).not.toBeNull();
    act(() => void (reader.progress.value = 0.23));
    expect(keptPlace.value).toBeNull();
    expect(actionToast.value).toBeNull();
  });

  it('marks the place left in Contents on a phone too when it is opened again, with the way back', async () => {
    reader.goTo.mockImplementationOnce(async () => {
      reader.sectionIndex.value = 3;
      reader.progress.value = 11000 / 12000;
    });
    render(<TocPanel />);
    fireEvent.click(row('Cuatro'));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => void (panel.value = 'toc'));
    expect([noteOf('Tres'), noteOf('Cuatro')]).toEqual(['Your place · 1 page left', 'Viewing · 1 page']);
    expect(document.querySelector('.toc-back-btn')?.textContent).toBe('Back to my place: Tres, 50%');
    // How much is read is what it was: nothing was read by going there.
    expect(readShare.value).toBeCloseTo(7500 / 12000);
    act(() => void (reader.progress.value = 1));
    expect(readShare.value).toBe(1);
  });

  it('offers nothing when the jump lands within a page of where the reader was', async () => {
    reader.sectionIndex.value = 1;
    reader.progress.value = 3100 / 12000;
    render(<TocPanel />);
    fireEvent.click(row('Dos'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(reader.goTo).toHaveBeenCalled();
    expect(actionToast.value).toBeNull();
    expect(keptPlace.value).toBeNull();
  });

  it('gives no length to entries that share one file, and still offers the way back from one to another', async () => {
    // Three tales in the first file (told apart by anchors), a fourth in its own file.
    const tale = (label: string, sectionIndex: number, fragment: string): TocItem => ({ label, location: { sectionIndex, fragment }, children: [] });
    reader.book.value = book([tale('Peter', 0, 'p'), tale('Benjamin', 0, 'b'), tale('Tod', 0, 't'), entry('Notes', 1)], 2);
    reader.sectionLengths.value = [100_000, 3000];
    reader.sectionIndex.value = 0;
    reader.progress.value = 0.02;
    reader.goTo.mockImplementation(async () => void (reader.progress.value = 0.5));
    render(<TocPanel />);
    expect([noteOf('Peter'), noteOf('Benjamin'), noteOf('Tod'), noteOf('Notes')]).toEqual(['You are here', null, null, '2 pages']);
    expect(row('Benjamin').querySelector('.toc-pages')).toBeNull();
    fireEvent.click(row('Tod'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(actionToast.value).toMatchObject({ message: 'You were in Peter.', label: 'Back to my place' });
    // Going back marks the tale left as where the reader is again, so the next jump names it.
    await act(async () => {
      actionToast.value?.run();
      await Promise.resolve();
    });
    panel.value = 'toc';
    await act(async () => {
      await Promise.resolve();
    });
    expect([noteOf('Peter'), noteOf('Tod')]).toEqual(['You are here', null]);
  });
});
