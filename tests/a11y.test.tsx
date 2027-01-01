import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader as mockedReader } from '../src/app/book-reader';
import { resetSaid } from '../src/app/announce';
import { Modal } from '../src/app/components/Modal';
import { TocPanel } from '../src/app/components/TocPanel';
import { Toasts } from '../src/app/components/Toasts';
import { Footline } from '../src/app/components/Footline';
import { panel, referenceOpen, showError, showNotice, showUndo, toasts } from '../src/app/state';
import type { Book } from '../src/types';

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    // The book's strip finds saved phrases in the open book (book-coverage.ts): none here.
    chunkSource: { patterns: () => null, subscribe: () => () => {} },
    reader: {
      screenSpan: () => null,
      marking: signal(false),
      book: signal(null),
      sectionIndex: signal(0),
      partLabel: signal(null),
      partFragment: signal<string | null | undefined>(undefined),
      progress: signal(0),
      sectionLengths: signal(null),
      counts: signal({}),
      rtl: signal(false),
      goTo: vi.fn(async () => {}),
      firstStop: vi.fn(() => null),
      stepsStartAt: vi.fn(),
    },
  };
});
vi.mock('../src/app/book-language', () => ({ changeLanguage: vi.fn() }));
vi.mock('../src/app/open-book', () => ({ closeBook: vi.fn() }));
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn(async () => {}) }));

const reader = mockedReader as unknown as { book: { value: Book | null } };

const book = { title: 'T', author: '', language: 'en', toc: [], sectionCount: 3 } as Partial<Book> as Book;

beforeEach(() => {
  reader.book.value = book;
  panel.value = null;
  referenceOpen.value = false;
  toasts.value = [];
});
afterEach(cleanup);

describe('the modal dialog', () => {
  function Harness({ open, onClose = () => {} }: { open: boolean; onClose?: () => void }) {
    return (
      <>
        <button type="button">Opener</button>
        {open && (
          <Modal title="Things" onClose={onClose}>
            <button type="button">First inside</button>
            <button type="button">Last inside</button>
          </Modal>
        )}
      </>
    );
  }

  // Tab staying inside and the page behind being inert are the browser's; see e2e/keyboard.e2e.mjs.
  it('is a labelled <dialog> opened as a modal that takes focus and gives it back on closing', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const { rerender } = render(<Harness open={false} />);
    const opener = screen.getByRole('button', { name: 'Opener' });
    opener.focus();
    rerender(<Harness open />);
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: 'Things' });
    expect(dialog.tagName).toBe('DIALOG');
    expect(showModal).toHaveBeenCalledOnce();
    expect(dialog.open).toBe(true);
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close' }));

    rerender(<Harness open={false} />);
    expect(document.activeElement).toBe(opener);
    showModal.mockRestore();
  });

  it('stays open when a file chooser inside it is cancelled (story M6)', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Things" onClose={onClose}>
        <input type="file" aria-label="A file" />
      </Modal>,
    );
    // A cancelled file chooser fires cancel on its input, and the event bubbles.
    screen.getByLabelText('A file').dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText('A file'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('is one frame: a handle, its title, the body, and one Close in the last row (round E, CF1, CF2)', () => {
    const onClose = vi.fn();
    render(<Harness open onClose={onClose} />);
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: 'Things' });
    // After the last row, the dialog's live region and its toasts (Toasts.tsx), which are no part of the frame.
    expect([...dialog.children].map((c) => c.className.split(' ').find((n) => n.startsWith('frame-')))).toEqual(['frame-handle', 'frame-head', 'frame-body', 'frame-last', undefined, undefined]);
    expect(within(dialog).getAllByRole('button', { name: 'Close' })).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('goes one step back on Escape, then closes; nothing dimmed, so no click outside closes it (CF5, CF8)', () => {
    const onClose = vi.fn();
    const onBack = vi.fn();
    const { rerender } = render(
      <Modal title="Things" onClose={onClose} back={{ label: 'Things', onBack }}>
        <button type="button">First inside</button>
      </Modal>,
    );
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: 'Things' });
    // One step in, the last row is "‹ Things" and Close.
    expect([...dialog.querySelectorAll('.frame-last button')].map((b) => b.textContent)).toEqual(['Things', 'Close']);
    fireEvent.keyDown(within(dialog).getByRole('button', { name: 'First inside' }), { key: 'Escape' });
    expect(onBack).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    rerender(
      <Modal title="Things" onClose={onClose}>
        <button type="button">First inside</button>
      </Modal>,
    );
    fireEvent.keyDown(within(dialog).getByRole('button', { name: 'First inside' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.click(dialog, { clientX: 50, clientY: 50 });
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('the contents panel', () => {
  it('is a labelled region that is inert while closed, takes focus on opening and returns it on closing', async () => {
    // jsdom has no scrollIntoView; the panel scrolls the current entry into view.
    Element.prototype.scrollIntoView ??= () => {};
    reader.book.value = { ...book, toc: [{ label: 'Chapter one', location: { sectionIndex: 0, fragment: null }, children: [] }] };
    render(
      <>
        <button type="button">Contents</button>
        <TocPanel />
      </>,
    );
    const region = document.getElementById('toc-panel')!;
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('aria-labelledby')).toBe('toc-panel-title');
    expect(document.getElementById('toc-panel-title')?.tagName).toBe('H2');
    const opener = screen.getByRole('button', { name: 'Contents' });
    opener.focus();
    await act(() => {
      panel.value = 'toc';
    });
    // Its Close is in the last row (round E, CF2; on a computer the footline's Close stands in for it, panel-frame.css),
    // so focus goes to the panel's first entry.
    expect(screen.getByRole('button', { name: 'Close contents' }).closest('.frame-last')).not.toBeNull();
    expect(region.contains(document.activeElement)).toBe(true);
    await act(() => {
      panel.value = null;
    });
    expect(document.activeElement).toBe(opener);
  });
});

describe('the footline and the desk', () => {
  it('says whether the desk is open, and names its places without reading out their icons', () => {
    render(<Footline />);
    const row = screen.getByRole('button', { name: 'Menu' });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(row.getAttribute('aria-controls')).toBe('desk');
    expect(screen.getByRole('navigation', { name: 'Menu' })).toBeTruthy();
    for (const name of ['Vocabulary', 'Practice', 'Backups', 'Contents', 'Text', 'Settings', 'Help', 'Sort words']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(document.querySelectorAll('#desk svg[aria-hidden="true"]').length).toBe(11);
  });

  it('opened from the keyboard, puts focus on its first place; Escape closes it and puts focus back on the footline', async () => {
    render(<Footline />);
    const row = screen.getByRole('button', { name: 'Menu' });
    // A click without a pointer, as Enter or Space on a button gives.
    await act(() => void fireEvent.click(row, { detail: 0 }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Vocabulary' }));
    await act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(document.querySelector('#desk')).toBeNull();
    expect(document.activeElement).toBe(row);
  });
});

describe('the toasts', () => {
  it('announce errors as alerts, and say notices and undo messages through the page live region that is there before them, without the undo buttons', async () => {
    resetSaid();
    render(<Toasts />);
    const region = document.getElementById('live-region')!;
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.textContent).toBe('');
    act(() => {
      showError('Bad');
      showNotice('Fine');
      showUndo('Marked 3 words', async () => {});
    });
    expect(screen.getByRole('alert').textContent).toBe('Bad');
    // Two messages at once are said together; the region is the same element, its text swapped in.
    await waitFor(() => expect(region.textContent).toBe('Fine Marked 3 words'));
    expect(document.getElementById('live-region')).toBe(region);
    expect(document.querySelectorAll('[aria-live], [role="status"]')).toHaveLength(1);
    // One slip at a time (story Q10): the undo comes once the error has gone.
    act(() => void (toasts.value = toasts.value.filter((toast) => toast.kind !== 'error')));
    const undo = screen.getByRole('button', { name: 'Undo 3 words' });
    expect(undo.closest('[aria-live]')).toBeNull();
  });
});
