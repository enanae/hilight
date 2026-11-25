import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from '../src/app/components/Toasts';
import { showError, showNotice, showUndo, toasts } from '../src/app/state';

beforeEach(() => {
  toasts.value = [];
});
afterEach(cleanup);

describe('the toast stack', () => {
  it('keeps the whole message in the title and the buttons beside it', () => {
    const message = 'Marked 1,076 words in 第二章 消えたガラス as known, 1 learning word kept';
    showUndo(message, async () => {});
    render(<Toasts />);
    const text = document.querySelector('.undo-toast .toast-message');
    expect(text?.getAttribute('title')).toBe(message);
    const toast = text?.parentElement as HTMLElement;
    expect([...toast.children].map((c) => c.tagName)).toEqual(['SPAN', 'BUTTON', 'BUTTON']);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
  });

  it('puts the three kinds in one stack', () => {
    showError('Bad');
    showNotice('Fine');
    showUndo('Done', async () => {});
    render(<Toasts />);
    const area = document.querySelector('.toast-area') as HTMLElement;
    expect([...area.children].map((c) => c.className)).toEqual(['error-toast', 'notice-toast', 'undo-toast']);
  });

  it('dismisses an undo toast from its close button', () => {
    showUndo('Done', async () => {});
    render(<Toasts />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(toasts.value).toEqual([]);
  });

  it('lifts the stack by the height of the bottom bar', () => {
    const bar = document.createElement('div');
    bar.id = 'bottom-bar';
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
