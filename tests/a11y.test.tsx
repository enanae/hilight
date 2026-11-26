import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as actions from '../src/app/actions';
import { Modal } from '../src/app/components/Modal';
import { TocPanel } from '../src/app/components/TocPanel';
import { Toasts } from '../src/app/components/Toasts';
import { Toolbar } from '../src/app/components/Toolbar';
import { focusMode, markUnknown, panel, referenceOpen, showError, showNotice, showUndo, toasts } from '../src/app/state';
import type { Book } from '../src/types';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      partLabel: signal(null),
      rtl: signal(false),
      goTo: vi.fn(async () => {}),
      startReview: vi.fn(() => true),
    },
    changeLanguage: vi.fn(),
    closeBook: vi.fn(),
    markChapterKnown: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
  };
});

const reader = actions.reader as unknown as { book: { value: Book | null } };

const book = { title: 'T', author: '', language: 'en', toc: [], sectionCount: 3 } as Partial<Book> as Book;

beforeEach(() => {
  reader.book.value = book;
  panel.value = null;
  referenceOpen.value = false;
  focusMode.value = false;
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

  it('asks to close on Escape and on a click on the backdrop, not on a press that only ends there', () => {
    const onClose = vi.fn();
    render(<Harness open onClose={onClose} />);
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: 'Things' });
    fireEvent.keyDown(within(dialog).getByRole('button', { name: 'First inside' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(dialog.open).toBe(true);

    // jsdom lays nothing out: the box is 0 × 0 at the origin, so (50, 50) is outside it, on the backdrop.
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Last inside' }));
    fireEvent.click(dialog, { clientX: 50, clientY: 50 });
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.pointerDown(dialog, { clientX: 50, clientY: 50 });
    fireEvent.click(dialog, { clientX: 50, clientY: 50 });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('the contents panel', () => {
  it('is a labelled region that is inert while closed, takes focus on opening and returns it on closing', async () => {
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
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close contents' }));
    await act(() => {
      panel.value = null;
    });
    expect(document.activeElement).toBe(opener);
  });
});

describe('the toolbar', () => {
  it('says which panel is open and whether focus mode and the reference pane are on', async () => {
    render(<Toolbar onOpenBook={() => {}} />);
    const contents = screen.getByRole('button', { name: 'Contents' });
    const vocab = screen.getByRole('button', { name: 'Vocab' });
    expect(contents.getAttribute('aria-expanded')).toBe('false');
    await act(() => {
      panel.value = 'toc';
    });
    expect(contents.getAttribute('aria-expanded')).toBe('true');
    expect(vocab.getAttribute('aria-expanded')).toBe('false');

    const focus = screen.getByRole('button', { name: 'Focus' });
    const reference = screen.getByRole('button', { name: 'Reference' });
    expect(focus.getAttribute('aria-pressed')).toBe('false');
    await act(() => {
      focusMode.value = true;
      referenceOpen.value = true;
    });
    expect(focus.getAttribute('aria-pressed')).toBe('true');
    expect(reference.getAttribute('aria-pressed')).toBe('true');
  });

  it('names the menu items without reading out their icons', () => {
    render(<Toolbar onOpenBook={() => {}} />);
    for (const name of ['Help', 'Reference', 'Focus', 'Settings', 'Open book', 'Close book']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    const more = screen.getByRole('button', { name: 'More' });
    expect(more.getAttribute('aria-controls')).toBe('overflow-menu');
  });

  it('switches the line under unknown words from the menu, as a check item that leaves the menu open', async () => {
    markUnknown.value = true;
    render(<Toolbar onOpenBook={() => {}} />);
    const more = screen.getByRole('button', { name: 'More' });
    fireEvent.click(more);
    const item = screen.getByRole('menuitemcheckbox', { name: 'Underline unknown words' });
    expect(item.getAttribute('aria-checked')).toBe('true');
    expect(item.querySelector('svg')).toBeTruthy();
    await act(() => void fireEvent.click(item));
    expect(markUnknown.value).toBe(false);
    expect(item.getAttribute('aria-checked')).toBe('false');
    expect(item.querySelector('svg')).toBeNull();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    await act(() => void fireEvent.click(item));
    expect(markUnknown.value).toBe(true);
  });

  it('closes the menu on Escape and puts focus back on its button', async () => {
    render(<Toolbar onOpenBook={() => {}} />);
    const more = screen.getByRole('button', { name: 'More' });
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    screen.getByRole('button', { name: 'Settings' }).focus();
    await act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(more);
  });
});

describe('the toasts', () => {
  it('announce errors as alerts, and notices and undo messages as status without the undo buttons', () => {
    showError('Bad');
    showNotice('Fine');
    showUndo('Marked 3 words', async () => {});
    render(<Toasts />);
    expect(screen.getByRole('alert').textContent).toBe('Bad');
    expect(screen.getAllByRole('status').map((s) => s.textContent)).toEqual(['Fine', 'Marked 3 words']);
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo.closest('[role="status"]')).toBeNull();
  });
});
