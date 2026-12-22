import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_WAIT_MS, PAUSE_MS, whenReaderPauses } from '../src/reader-pause';

const press = () => window.dispatchEvent(new Event('pointerdown'));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});
afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe('whenReaderPauses', () => {
  it('runs a task once no press has come for a moment', async () => {
    const task = vi.fn();
    whenReaderPauses(task);
    await vi.advanceTimersByTimeAsync(PAUSE_MS - 1);
    expect(task).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('waits while the reader keeps pressing', async () => {
    const task = vi.fn();
    whenReaderPauses(task);
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(PAUSE_MS / 2);
      press();
    }
    expect(task).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(PAUSE_MS);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('runs at the latest after the longest wait, for a reader who never stops pressing', async () => {
    const task = vi.fn();
    whenReaderPauses(task);
    for (let waited = 0; waited < MAX_WAIT_MS + PAUSE_MS; waited += 100) {
      press();
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(task).toHaveBeenCalledTimes(1);
  });
});
