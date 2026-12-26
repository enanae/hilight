/** Presses of Back up now while a backup is being made, or just after it, get that backup, not one more (src/app/make-backup.ts). */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

const device = vi.hoisted(() => ({ sends: false }));
vi.mock('../src/device-kind', async (original) => ({ ...(await original<typeof import('../src/device-kind')>()), sendsCopies: () => device.sends }));

import { SECOND_PRESS_MS, downloadBackup, saveCopy } from '../src/app/backup';

let download: MockInstance;

/** The phone's share sheet: it stays open until the reader closes it, and a second one is refused meanwhile. */
function shareSheet() {
  let close: (() => void) | undefined;
  const share = vi.fn(() => {
    if (close) return Promise.reject(new DOMException('A share is already open.', 'InvalidStateError'));
    return new Promise<void>((resolve) => (close = () => ((close = undefined), resolve())));
  });
  Object.assign(navigator, { share, canShare: () => true });
  return { share, close: () => close?.() };
}

const aMomentLater = () => new Promise((resolve) => setTimeout(resolve, SECOND_PRESS_MS + 50));

describe('Back up now pressed again', () => {
  beforeEach(() => {
    device.sends = false;
    download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    URL.createObjectURL = vi.fn(() => 'blob:backup');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(async () => {
    await aMomentLater();
    vi.restoreAllMocks();
  });

  it('makes one file on a computer', async () => {
    await Promise.all([saveCopy(), saveCopy()]);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('opens one share sheet on a phone and downloads nothing beside it', async () => {
    device.sends = true;
    const sheet = shareSheet();
    const first = saveCopy();
    const whileMaking = saveCopy();
    await vi.waitFor(() => expect(sheet.share).toHaveBeenCalled());
    const whileOpen = saveCopy();
    sheet.close();
    await Promise.all([first, whileMaking, whileOpen]);
    expect(sheet.share).toHaveBeenCalledTimes(1);
    expect(download).not.toHaveBeenCalled();
  });

  it('makes a new backup a moment later when the share sheet never reports back', async () => {
    device.sends = true;
    const sheet = shareSheet();
    void saveCopy();
    await vi.waitFor(() => expect(sheet.share).toHaveBeenCalled());
    await aMomentLater();
    await saveCopy();
    // The browser still counts the first sheet as open and refuses another, so the file is downloaded.
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('makes one file when the second press is on the button in a message', async () => {
    await Promise.all([saveCopy(), downloadBackup()]);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('makes one file when the first is over before the second press of a double click', async () => {
    await saveCopy();
    await saveCopy();
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('makes a new backup a moment after the first is over', async () => {
    await saveCopy();
    await aMomentLater();
    await saveCopy();
    expect(download).toHaveBeenCalledTimes(2);
  });

  it('makes a new backup after one that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    download.mockImplementationOnce(() => {
      throw new Error('no download');
    });
    await saveCopy().catch(() => {});
    await aMomentLater();
    await saveCopy();
    expect(download).toHaveBeenCalledTimes(2);
  });
});
