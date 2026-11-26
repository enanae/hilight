import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as actions from '../src/app/actions';
import { Modal } from '../src/app/components/Modal';
import { TocPanel } from '../src/app/components/TocPanel';
import { Toasts } from '../src/app/components/Toasts';
import { Toolbar } from '../src/app/components/Toolbar';
import { focusMode, panel, referenceOpen, showError, showNotice, showUndo, toasts } from '../src/app/state';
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
  function Harness({ open }: { open: boolean }) {
    return (
      <>
        <button type="button">Opener</button>
        {open && (
          <Modal title="Things" onClose={() => {}}>
            <button type="button">First inside</button>
            <button type="button">Last inside</button>
          </Modal>
        )}
      </>
    );
  }

  it('is a labelled modal dialog that takes focus, keeps Tab inside, and gives focus back on closing', () => {
    const { rerender } = render(<Harness open={false} />);
    const opener = screen.getByRole('button', { name: 'Opener' });
    opener.focus();
    rerender(<Harness open />);
    const dialog = screen.getByRole('dialog', { name: 'Things' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const close = within(dialog).getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(close);

    const last = within(dialog).getByRole('button', { name: 'Last inside' });
    last.focus();
    expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(close);
    expect(fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(last);

    rerender(<Harness open={false} />);
    expect(document.activeElement).toBe(opener);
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
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close table of contents' }));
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
