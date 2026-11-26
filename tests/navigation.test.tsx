import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as actions from '../src/app/actions';
import { BottomBar } from '../src/app/components/BottomBar';
import { TocPanel } from '../src/app/components/TocPanel';
import { Toolbar } from '../src/app/components/Toolbar';
import { SHORTCUTS } from '../src/app/shortcuts';
import { appLanguage, panel } from '../src/app/state';
import { sectionNoun } from '../src/reader/reader';
import type { Book, TocItem } from '../src/types';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      progress: signal(0),
      rtl: signal(false),
      counts: signal({ unknown: 0, learning: 0, known: 0 }),
      partLabel: signal<string | null>(null),
      review: { active: signal(false) },
      goTo: vi.fn(async () => {}),
      startReview: vi.fn(),
    },
    closeBook: vi.fn(),
    exitReview: vi.fn(),
    markChapterKnown: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
  };
});

// The mock's signals are writable; the real reader exposes them read-only.
const reader = actions.reader as unknown as {
  book: { value: Book | null };
  sectionIndex: { value: number };
  progress: { value: number };
  partLabel: { value: string | null };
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
  it('the bottom bar shows the contents entry on screen and the percentage, and the section number in its tooltip', () => {
    reader.book.value = book(25, []);
    reader.sectionIndex.value = 21;
    reader.progress.value = 0.508;
    reader.partLabel.value = '第二章 消えたガラス';
    const { container } = render(<BottomBar />);
    const position = container.querySelector<HTMLElement>('.bottom-bar-position')!;
    expect(position.textContent).toBe('第二章 消えたガラス · 51%');
    expect(position.title).toBe('第二章 消えたガラス — File 22 of 25, 51% through the book');
    act(() => {
      reader.progress.value = 0.52;
      reader.partLabel.value = null;
    });
    expect(position.textContent).toBe('52%');
    expect(position.title).toBe('File 22 of 25, 52% through the book');
  });

  it('the bottom bar shows no percentage while the book is being measured', () => {
    reader.book.value = book(25, []);
    reader.sectionIndex.value = 21;
    (reader.progress as { value: number | null }).value = null;
    reader.partLabel.value = '第二章 消えたガラス';
    const { container } = render(<BottomBar />);
    const position = container.querySelector<HTMLElement>('.bottom-bar-position')!;
    expect(position.textContent).toBe('第二章 消えたガラス');
    expect(position.title).toBe('第二章 消えたガラス — File 22 of 25');
  });

  it('the bottom bar shows no position while no book is open', () => {
    const { container } = render(<BottomBar />);
    expect(container.querySelector('.bottom-bar-position')).toBeNull();
  });
});

describe('contents panel', () => {
  it('the slider shows the target while dragging and goes there on release', () => {
    reader.book.value = book(99, []);
    reader.sectionIndex.value = 4;
    render(<TocPanel />);
    const slider = screen.getByRole<HTMLInputElement>('slider');
    expect(slider.value).toBe('5');
    expect(slider.max).toBe('99');
    fireEvent.input(slider, { target: { value: '50' } });
    expect(screen.getByText('File 50 of 99')).toBeTruthy();
    expect(reader.goTo).not.toHaveBeenCalled();
    fireEvent.change(slider, { target: { value: '50' } });
    expect(reader.goTo).toHaveBeenCalledWith({ sectionIndex: 49, fragment: null });
  });

  it('marks the last entry at or before the shown section as current', () => {
    reader.book.value = book(10, [
      entry('One', 0, [entry('One A', 2), entry('One B', 4)]),
      entry('Notes', null),
      entry('Two', 6),
    ]);
    reader.sectionIndex.value = 5;
    render(<TocPanel />);
    const current = () => screen.getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'true');
    expect(current().map((b) => b.textContent)).toEqual(['One B']);
    act(() => void (reader.sectionIndex.value = 9));
    expect(current().map((b) => b.textContent)).toEqual(['Two']);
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

  it('the toolbar, the bottom bar and the K help use it', () => {
    reader.book.value = pages;
    render(<Toolbar onOpenBook={() => {}} />);
    render(<BottomBar />);
    expect(screen.getByRole('button', { name: 'Mark known' }).title).toBe('Mark all unknown words in this section as known (K)');
    expect(screen.getByTitle(/^Unknown words in this section/)).toBeTruthy();
    const markKnown = SHORTCUTS.find((s) => s.keys.includes('k'))!;
    expect(markKnown.help).toBe('Mark current section as known');
    reader.book.value = chapters;
    expect(markKnown.help).toBe('Mark current chapter as known');
  });

  it('the mark-known button names the chapter on screen', () => {
    const partLabel = (actions.reader as unknown as { partLabel: { value: string | null } }).partLabel;
    partLabel.value = '第二章';
    render(<Toolbar onOpenBook={() => {}} />);
    expect(screen.getByRole('button', { name: 'Mark known' }).title).toBe('Mark all unknown words in “第二章” as known (K)');
    partLabel.value = null;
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
