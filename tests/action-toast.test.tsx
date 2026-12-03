import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from '../src/app/components/Toasts';
import { actionToast, showUndo, toasts } from '../src/app/state';

afterEach(() => {
  cleanup();
  actionToast.value = null;
  toasts.value = [];
});

describe('the message with a button', () => {
  it('waits for the undo toast, then runs its action once, on the click', () => {
    const run = vi.fn();
    showUndo('Done', async () => {});
    actionToast.value = { message: 'A new version of HiLight is ready.', label: 'Reload to update', run };
    render(<Toasts />);
    // One slip at a time (story Q10).
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reload to update' })).toBeNull();
    act(() => void (toasts.value = []));
    fireEvent.click(screen.getByRole('button', { name: 'Reload to update' }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(actionToast.value).toBeNull();
  });

  it('can be dismissed without running', () => {
    const run = vi.fn();
    actionToast.value = { message: 'A new version of HiLight is ready.', label: 'Reload to update', run };
    render(<Toasts />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(run).not.toHaveBeenCalled();
    expect(actionToast.value).toBeNull();
  });
});
