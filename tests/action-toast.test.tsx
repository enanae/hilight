import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from '../src/app/components/Toasts';
import { PanelMessage } from '../src/app/components/word-panel/PanelHead';
import { sheetOverSlip } from '../src/app/offers';
import { actionToast, showUndo, toasts } from '../src/app/state';

afterEach(() => {
  cleanup();
  actionToast.value = null;
  toasts.value = [];
  sheetOverSlip.value = false;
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

  it('shows above a word sheet that lies over the slip (a phone), not under it, and goes back to the slip after', () => {
    const run = vi.fn();
    actionToast.value = { message: 'A new version of HiLight is ready.', label: 'Reload to update', run };
    sheetOverSlip.value = true;
    render(
      <>
        <Toasts />
        <div class="hl-popup">
          <PanelMessage />
        </div>
      </>,
    );
    const shown = screen.getAllByRole('button', { name: 'Reload to update' });
    expect(shown).toHaveLength(1);
    expect(shown[0]!.closest('.hl-popup')).not.toBeNull();
    act(() => void (sheetOverSlip.value = false));
    const back = screen.getAllByRole('button', { name: 'Reload to update' });
    expect(back).toHaveLength(1);
    expect(back[0]!.closest('.hl-popup')).toBeNull();
    fireEvent.click(back[0]!);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
