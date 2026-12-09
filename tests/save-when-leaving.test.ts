import { afterEach, describe, expect, it, vi } from 'vitest';
import { delayedSave } from '../src/app/save-when-leaving';

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
}

afterEach(() => {
  vi.useRealTimers();
  setHidden(false);
});

describe('a save that waits for the changes to stop', () => {
  it('saves once, after the last change', () => {
    vi.useFakeTimers();
    const save = vi.fn();
    const later = delayedSave(save, 400);
    later.soon();
    vi.advanceTimersByTime(300);
    later.soon();
    vi.advanceTimersByTime(300);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves at once when the page is left or hidden before the wait is over, and only once', () => {
    vi.useFakeTimers();
    const save = vi.fn();
    const later = delayedSave(save, 400);
    later.soon();
    window.dispatchEvent(new Event('pagehide'));
    expect(save).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(save).toHaveBeenCalledTimes(1);

    later.soon();
    window.dispatchEvent(new Event('beforeunload'));
    expect(save).toHaveBeenCalledTimes(2);

    later.soon();
    setHidden(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(save).toHaveBeenCalledTimes(3);
  });

  it('does nothing when the page goes away with nothing waiting, or after a cancel', () => {
    const save = vi.fn();
    const later = delayedSave(save, 400);
    window.dispatchEvent(new Event('pagehide'));
    later.soon();
    later.cancel();
    window.dispatchEvent(new Event('pagehide'));
    later.now();
    expect(save).not.toHaveBeenCalled();
  });
});
