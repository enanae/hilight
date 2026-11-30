import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from '../src/app/components/Toasts';
import { actionToast, showUndo, toasts } from '../src/app/state';

afterEach(() => {
  cleanup();
  actionToast.value = null;
  toasts.value = [];
});

describe('the message with a button', () => {
  it('stands beside the undo toast and runs its action once, on the click', () => {
    const run = vi.fn();
    showUndo('Done', async () => {});
    actionToast.value = { message: 'A new version of HiLight is ready.', label: 'Reload to update', run };
    render(<Toasts />);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reload to update' }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(actionToast.value).toBeNull();
    expect(toasts.value.map((t) => t.kind)).toEqual(['undo']);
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
