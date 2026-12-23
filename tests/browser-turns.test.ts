import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterFrame, whenIdle } from '../src/browser-turns';

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('waiting for the browser', () => {
  it('waits for the browser’s own idle moment where it tells of one', async () => {
    const asked = vi.fn((run: () => void) => run());
    vi.stubGlobal('requestIdleCallback', asked);
    await whenIdle(3000);
    expect(asked).toHaveBeenCalledWith(expect.any(Function), { timeout: 3000 });
  });

  it('waits the time given in Safari, which does not', async () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    const done = vi.fn();
    void whenIdle(2000, 200).then(done);
    await vi.advanceTimersByTimeAsync(199);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledTimes(1);
    await whenIdle(2000, 0);
  });

  it('does not wait for a frame in a page out of sight, which gets none', async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await afterFrame();
  });
});
