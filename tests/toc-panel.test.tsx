import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as actions from '../src/app/actions';
import { TocPanel } from '../src/app/components/TocPanel';
import { panel } from '../src/app/state';
import type { Book, TocItem } from '../src/types';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      sectionLengths: signal(null),
      rtl: signal(false),
      goTo: vi.fn(async () => {}),
    },
  };
});

// The mock's signals are writable; the real reader exposes them read-only.
const reader = actions.reader as unknown as {
  book: { value: Book | null };
  sectionIndex: { value: number };
  sectionLengths: { value: readonly number[] | null };
  rtl: { value: boolean };
  goTo: ReturnType<typeof vi.fn>;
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
const toggleFor = (label: string) => screen.getByRole('button', { name: `Subsections under ${label}` });

const scrollIntoView = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = scrollIntoView;
  reader.book.value = null;
  reader.sectionIndex.value = 0;
  reader.sectionLengths.value = null;
  panel.value = null;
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
    expect(current().map((b) => b.textContent)).toEqual(['3.2.4']);
    expect(toggleFor('Chapter 3').getAttribute('aria-expanded')).toBe('true');
    expect(toggleFor('3.2').getAttribute('aria-expanded')).toBe('true');
    expect(toggleFor('Chapter 2').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('2.1')).toBeNull();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(current()[0]);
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
    expect(screen.queryByRole('button', { name: 'Chapter 1' })).toBeTruthy();
    expect(screen.queryByText('1.1')).toBeNull();
    reader.sectionIndex.value = 1514;
    act(() => void (panel.value = 'toc'));
    expect(current().map((b) => b.textContent)).toEqual(['15.10.9']);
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
    expect(linkButtons().map((b) => b.firstElementChild?.tagName)).toEqual(['BDI', 'BDI']);
  });

  it('runs the panel right to left for a right-to-left book, its own labels left to right', () => {
    reader.book.value = book([entry('الفصل الأول', 0), entry('pottermore.com', 1)]);
    reader.rtl.value = true;
    panel.value = 'toc';
    render(<TocPanel />);
    const tocPanel = document.getElementById('toc-panel')!;
    expect(tocPanel.getAttribute('dir')).toBe('rtl');
    expect(tocPanel.querySelector('.toc-header')?.getAttribute('dir')).toBe('ltr');
    expect(tocPanel.querySelector('.toc-slider-label')?.getAttribute('dir')).toBe('ltr');
    // The slider inherits the panel's direction: it runs right to left.
    expect(tocPanel.querySelector('input[type="range"]')?.closest('[dir]')).toBe(tocPanel);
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
    expect(current().map((b) => b.textContent)).toEqual(['One']);
  });

  it('marks the entry chosen while its section is shown, and goes to its fragment', () => {
    reader.book.value = book(shared(), 10);
    reader.sectionIndex.value = 5;
    panel.value = 'toc';
    render(<TocPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Three' }));
    expect(reader.goTo).toHaveBeenCalledWith({ sectionIndex: 5, fragment: 'c3' });
    act(() => void (panel.value = 'toc'));
    expect(current().map((b) => b.textContent)).toEqual(['Three']);
    act(() => void (reader.sectionIndex.value = 6));
    expect(current().map((b) => b.textContent)).toEqual(['Four']);
  });

  it('names the entry of the slider position under the slider', () => {
    reader.book.value = book(shared(), 10);
    reader.sectionIndex.value = 7;
    panel.value = 'toc';
    render(<TocPanel />);
    expect(document.querySelector('.toc-slider output')?.textContent).toBe('Part 8 of 10');
    expect(document.querySelector('.toc-slider-entry')?.textContent).toBe('Four');
  });

  it('counts only the parts with text, so a cover is not part 1', () => {
    reader.book.value = book([entry('Cover', 0), entry('One', 1), entry('Two', 2)], 3);
    reader.sectionLengths.value = [0, 500, 800];
    reader.sectionIndex.value = 1;
    panel.value = 'toc';
    render(<TocPanel />);
    expect(document.querySelector('.toc-slider output')?.textContent).toBe('Part 1 of 2');
    const slider = document.querySelector<HTMLInputElement>('.toc-slider input')!;
    fireEvent.change(slider, { target: { value: '2' } });
    expect(reader.goTo).toHaveBeenCalledWith({ sectionIndex: 2, fragment: null });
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
    expect(current().map((b) => b.textContent)).toEqual(['Chapter 2000']);
  });
});

describe('the book heading', () => {
  it('shows the title and the author above the slider', () => {
    reader.book.value = { ...book([entry('One', 0)], 3), title: 'Fourth Wing', author: 'Rebecca Yarros' };
    render(<TocPanel />);
    const title = document.querySelector('.toc-book-title');
    expect(title?.textContent).toBe('Fourth Wing');
    expect(title?.getAttribute('title')).toBe('Fourth Wing');
    expect(document.querySelector('.toc-book-author')?.textContent).toBe('Rebecca Yarros');
    expect(document.querySelector('.toc-book')?.nextElementSibling?.className).toBe('toc-slider');
  });

  it('leaves out an empty author and shows nothing without a book', () => {
    reader.book.value = { ...book([], 1), title: 'Anonymous' };
    render(<TocPanel />);
    expect(document.querySelector('.toc-book-author')).toBeNull();
    cleanup();
    reader.book.value = null;
    render(<TocPanel />);
    expect(document.querySelector('.toc-book')).toBeNull();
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
    expect(current().map((b) => b.textContent)).toEqual([]);
    await act(() => {
      reader.sectionIndex.value = 0;
    });
    expect(current().map((b) => b.textContent)).toEqual(['Cubierta']);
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
    expect(current().map((b) => b.textContent)).toEqual(['1 El niño que vivió']);
  });
});

describe('the slider (audit finding 1)', () => {
  it('is named "Jump to part" and says the chapter it points at as its value', () => {
    reader.book.value = book([entry('Prologue', 0), entry('The river', 1), entry('The letter', 2)], 3);
    reader.sectionIndex.value = 1;
    panel.value = 'toc';
    render(<TocPanel />);
    const slider = screen.getByRole('slider', { name: 'Jump to part' });
    expect(slider.getAttribute('aria-valuetext')).toBe('The river, part 2 of 3');
    fireEvent.input(slider, { target: { value: '3' } });
    expect(slider.getAttribute('aria-valuetext')).toBe('The letter, part 3 of 3');
    // The book's title and the entry are its text, in its language.
    expect(document.querySelector('.toc-book-title')?.getAttribute('lang')).toBeTruthy();
  });
});
