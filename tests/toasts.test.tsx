import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from '../src/app/components/Toasts';
import { tipInSlip } from '../src/app/slip';
import { dismissToast, showError, showNotice, showUndo, toasts } from '../src/app/state';

beforeEach(() => {
  for (const toast of toasts.value) dismissToast(toast);
});
afterEach(cleanup);

describe('the toast stack', () => {
  it('in a dialog, keeps the whole message in the title and the buttons beside it', () => {
    const message = 'Marked 1,076 words in 第二章 消えたガラス as known, 1 learning word kept';
    showUndo(message, async () => {});
    render(<Toasts place="dialog" />);
    const text = document.querySelector('.undo-toast .toast-message');
    expect(text?.getAttribute('title')).toBe(message);
    const toast = text?.parentElement as HTMLElement;
    expect([...toast.children].map((c) => c.tagName)).toEqual(['SPAN', 'BUTTON', 'BUTTON']);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
  });

  it('in a dialog, puts the three kinds in one stack', () => {
    showError('Bad');
    showNotice('Fine');
    showUndo('Done', async () => {});
    render(<Toasts place="dialog" />);
    const area = document.querySelector('.toast-area') as HTMLElement;
    expect([...area.children].map((c) => c.className)).toEqual(['error-toast', 'notice-toast', 'undo-toast']);
  });

  it('in a dialog, dismisses an undo toast from its close button', () => {
    showUndo('Done', async () => {});
    render(<Toasts place="dialog" />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(toasts.value).toEqual([]);
  });
});

describe('the slip on the page (story Q10)', () => {
  afterEach(() => {
    tipInSlip.value = false;
  });

  it('shows one toast at a time, its action a real button; the others wait with their time held', () => {
    vi.useFakeTimers();
    try {
      showNotice('Fine');
      showUndo('Marked 14 words Known.', async () => {});
      render(<Toasts />);
      const area = document.querySelector('.toast-area') as HTMLElement;
      expect([...area.children].map((c) => c.textContent)).toEqual(['Marked 14 words Known.Undo']);
      expect(area.querySelector('.slip .slip-act')?.textContent).toBe('Undo');
      act(() => void vi.advanceTimersByTime(19_000));
      expect(toasts.value.map((t) => t.kind)).toEqual(['notice', 'undo']);
      act(() => void vi.advanceTimersByTime(1000));
      // The notice's turn: its full time starts now.
      expect(area.textContent).toBe('Fine');
      act(() => void vi.advanceTimersByTime(7000));
      expect(area.textContent).toBe('Fine');
      act(() => void vi.advanceTimersByTime(1000));
      expect(toasts.value).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a toast waiting while a tip is in the slip, but not an error', () => {
    tipInSlip.value = true;
    showUndo('Done', async () => {});
    render(<Toasts />);
    const area = document.querySelector('.toast-area') as HTMLElement;
    expect(area.children).toHaveLength(0);
    act(() => showError('Bad'));
    expect(area.textContent).toBe('Bad');
    act(() => void (tipInSlip.value = false));
    expect(area.textContent).toBe('Bad');
  });
});

describe('the toasts, either place', () => {
  it('removes an undo toast after 20 s, but not while the pointer is over it or focus is inside it', () => {
    vi.useFakeTimers();
    try {
      showUndo('Done', async () => {});
      vi.advanceTimersByTime(19_000);
      expect(toasts.value).toHaveLength(1);
      vi.advanceTimersByTime(1000);
      expect(toasts.value).toEqual([]);

      showUndo('Again', async () => {});
      render(<Toasts />);
      const toast = document.querySelector('.undo-toast') as HTMLElement;
      fireEvent.pointerEnter(toast);
      vi.advanceTimersByTime(60_000);
      expect(toasts.value).toHaveLength(1);
      // The time starts again when the pointer leaves.
      fireEvent.pointerLeave(toast);
      vi.advanceTimersByTime(19_000);
      expect(toasts.value).toHaveLength(1);
      const undoButton = screen.getByRole('button', { name: 'Undo' });
      fireEvent.focusIn(undoButton);
      vi.advanceTimersByTime(60_000);
      expect(toasts.value).toHaveLength(1);
      fireEvent.focusOut(undoButton, { relatedTarget: document.body });
      vi.advanceTimersByTime(20_000);
      expect(toasts.value).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps one observer of the footline while toasts come and go', () => {
    const bar = document.createElement('div');
    bar.id = 'footline';
    document.body.append(bar);
    let made = 0;
    class CountingObserver {
      constructor() {
        made++;
      }
      observe(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', CountingObserver);
    render(<Toasts />);
    act(() => showUndo('One', async () => {}));
    act(() => showError('Two'));
    expect(made).toBe(1);
    vi.unstubAllGlobals();
    bar.remove();
  });

  it('lifts the stack by the height of the footline', () => {
    const bar = document.createElement('div');
    bar.id = 'footline';
    Object.defineProperty(bar, 'offsetHeight', { value: 96 });
    document.body.append(bar);
    class FakeObserver {
      constructor(public callback: () => void) {}
      observe(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', FakeObserver);
    showUndo('Done', async () => {});
    render(<Toasts />);
    expect((document.querySelector('.toast-area') as HTMLElement).style.getPropertyValue('--bar-height')).toBe('96px');
    vi.unstubAllGlobals();
    bar.remove();
  });
});
