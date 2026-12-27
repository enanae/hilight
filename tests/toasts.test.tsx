import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPill } from '../src/app/components/InkPill';
import { Toasts } from '../src/app/components/Toasts';
import { LIVE_SETTLE_MS } from '../src/app/components/LiveRegion';
import { resetSaid, say } from '../src/app/announce';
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
    const text = document.querySelector('.undo-toast .message-line-text');
    expect(text?.getAttribute('title')).toBe(message);
    const toast = text?.parentElement as HTMLElement;
    // The message line (SP1): × at the far end, the level's mark, the words, the named Undo at the thumb end.
    expect([...toast.children].map((c) => c.className.split(' ')[0])).toEqual(['message-line-close', 'level-mark', 'message-line-text', 'btn']);
    expect(screen.getByRole('button', { name: 'Undo 1,076 words' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
  });

  it('in a dialog, puts the three kinds in one stack', () => {
    showError('Bad');
    showNotice('Fine');
    showUndo('Done', async () => {});
    render(<Toasts place="dialog" />);
    const area = document.querySelector('.toast-area') as HTMLElement;
    expect([...area.children].map((c) => c.className.split(' ').at(-1))).toEqual(['error-toast', 'notice-toast', 'undo-toast']);
  });

  it('in a dialog, dismisses an undo toast from its close button', () => {
    showUndo('Done', async () => {});
    render(<Toasts place="dialog" />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(toasts.value).toEqual([]);
  });
});

describe('a notice while a menu is open', () => {
  afterEach(() => void (openPill.value = null));

  it('waits until the menu closes: it covered the menu’s choices', () => {
    render(<Toasts />);
    act(() => void (openPill.value = 'a menu'));
    act(() => showNotice('You are offline.'));
    expect(screen.queryByText('You are offline.')).toBeNull();
    act(() => void (openPill.value = null));
    expect(screen.getByText('You are offline.')).toBeTruthy();
  });
});

describe('the live region in a dialog', () => {
  afterEach(() => vi.useRealTimers());

  it('says what is said while the dialog is open, which hides the page and its region, but not what was said before', () => {
    vi.useFakeTimers();
    resetSaid();
    say('casa: Learning');
    render(<Toasts place="dialog" />);
    const region = document.querySelector('[aria-live="polite"]') as HTMLElement;
    act(() => void vi.advanceTimersByTime(LIVE_SETTLE_MS));
    expect(region.textContent).toBe('');
    act(() => say('Marked 14 words Known.'));
    act(() => void vi.advanceTimersByTime(LIVE_SETTLE_MS));
    expect(region.textContent).toBe('Marked 14 words Known.');
  });
});

describe('the slip on the page (story Q10)', () => {
  afterEach(() => {
    tipInSlip.value = false;
  });

  it('shows one toast at a time, its action a real button; the next shows once it has gone', () => {
    showNotice('Fine');
    showUndo('Marked 14 words Known.', async () => {});
    render(<Toasts />);
    const area = document.querySelector('.toast-area') as HTMLElement;
    expect([...area.children].map((c) => c.querySelector('.message-line-text')?.textContent)).toEqual(['Marked 14 words Known.']);
    expect(area.querySelector('.undo-button')?.textContent).toBe('Undo 14 words');
    act(() => dismissToast(toasts.value.find((t) => t.kind === 'undo')!));
    expect(area.querySelector('.message-line-text')?.textContent).toBe('Fine');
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
  it('goes on no timer: a press on the toast itself keeps it, a press elsewhere takes it away (MA9)', () => {
    vi.useFakeTimers();
    try {
      showUndo('Done', async () => {});
      render(<Toasts />);
      vi.advanceTimersByTime(10 * 60_000);
      expect(toasts.value).toHaveLength(1);
      fireEvent.click(document.querySelector('.toast-area .message-line-text')!);
      expect(toasts.value).toHaveLength(1);
      fireEvent.click(document.body);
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
