import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from '../src/app/components/Toasts';
import { PanelMessage } from '../src/app/components/word-panel/PanelHead';
import { sheetOverSlip, updateOffer } from '../src/app/offers';
import { ask, putAway, waitingRequests, addReadingTime, READING_CAP_MS } from '../src/app/requests';
import { actionToast, showUndo, toasts } from '../src/app/state';

afterEach(() => {
  cleanup();
  actionToast.value = null;
  updateOffer.value = null;
  waitingRequests.value = [];
  toasts.value = [];
  sheetOverSlip.value = false;
});

describe('the offer of a new version (R22 ruth-3)', () => {
  const update = (run = vi.fn()) => ({ message: 'A new version of HiLight is ready.', label: 'Reload to update', run });

  it('waits behind a warning about the words, which is never put aside, and comes once that is answered', () => {
    const warning = { id: 'backup' as const, message: '417 words changed, and you have no backup yet.', label: 'Back up now', run: vi.fn(), atRisk: true };
    ask(warning);
    addReadingTime(READING_CAP_MS);
    render(<Toasts />);
    expect(screen.getByText('417 words changed, and you have no backup yet.')).toBeTruthy();
    act(() => void (updateOffer.value = update()));
    // One message at a time: the warning stays, the update waits.
    expect(screen.getByText('417 words changed, and you have no backup yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reload to update' })).toBeNull();
    act(() => putAway(warning));
    expect(screen.getByRole('button', { name: 'Reload to update' })).toBeTruthy();
  });

  it("waits behind the app's own message with a button and keeps it, then comes after", () => {
    actionToast.value = { message: 'This device is nearly full, so HiLight may soon be unable to save your changes.', label: 'Make room', run: vi.fn() };
    render(<Toasts />);
    act(() => void (updateOffer.value = update()));
    expect(screen.getByRole('button', { name: 'Make room' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reload to update' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    const run = vi.fn();
    act(() => void (updateOffer.value = update(run)));
    fireEvent.click(screen.getByRole('button', { name: 'Reload to update' }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(updateOffer.value).toBeNull();
  });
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
