import { afterEach, describe, expect, it, vi } from 'vitest';
import { oneTabAtATime } from '../src/other-tabs';

afterEach(() => vi.unstubAllGlobals());

/** The browser's locks: each request waits for the one before it, until its signal gives up. */
function locks() {
  let last: Promise<unknown> = Promise.resolve();
  return {
    request: (_name: string, { signal }: { signal: AbortSignal }, work: () => Promise<void>) => {
      const before = last;
      const gaveUp = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
      const mine = Promise.race([before, gaveUp]).then(work);
      last = mine.catch(() => {});
      return mine;
    },
  };
}

describe('work that one tab does at a time', () => {
  it('waits for the tab that asked first', async () => {
    vi.stubGlobal('navigator', { locks: locks() });
    const done: string[] = [];
    const work = (name: string) => async () => {
      done.push(`${name} begins`);
      await new Promise((go) => setTimeout(go, 5));
      done.push(`${name} ends`);
    };
    await Promise.all([oneTabAtATime('move', work('first')), oneTabAtATime('move', work('second'))]);
    expect(done).toEqual(['first begins', 'first ends', 'second begins', 'second ends']);
  });

  it('goes on without a tab that never finishes', async () => {
    vi.stubGlobal('navigator', { locks: locks() });
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const waiting = new AbortController();
      setTimeout(() => waiting.abort(new DOMException('waited too long', 'TimeoutError')), 5);
      return waiting.signal;
    });
    void oneTabAtATime('move', () => new Promise(() => {}));
    const work = vi.fn(async () => {});
    await oneTabAtATime('move', work);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('does the work once when the work itself fails, and says so', async () => {
    vi.stubGlobal('navigator', { locks: locks() });
    const work = vi.fn(async () => Promise.reject(new Error('no room')));
    await expect(oneTabAtATime('move', work)).rejects.toThrow('no room');
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('does the work at once in a browser without locks', async () => {
    vi.stubGlobal('navigator', {});
    const work = vi.fn(async () => {});
    await oneTabAtATime('move', work);
    expect(work).toHaveBeenCalledTimes(1);
  });
});
