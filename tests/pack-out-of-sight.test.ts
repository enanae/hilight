import { afterEach, describe, expect, it, vi } from 'vitest';
import { SleepingWorker } from '../src/text/analysers/prepared';

/**
 * Two tabs, each with a language pack (Ane, 25 Dec 2026): a phone shows one of them, and closes one out of sight that
 * holds much memory.
 */
describe('SleepingWorker with the page out of sight', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
  const LAPTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0';

  function show(visibility: 'visible' | 'hidden'): void {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);
    document.dispatchEvent(new Event('visibilitychange'));
  }
  const on = (userAgent: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);

  /** A pack whose answers are given one at a time by `answer`; what is asked, and how many of its workers run. */
  function pack() {
    const state = { asked: [] as string[][], running: 0, starts: 0, answer: () => {} };
    const worker = new SleepingWorker<string>(async () => {
      state.starts++;
      state.running++;
      return {
        worker: { terminate: () => void state.running-- } as unknown as Worker,
        backend: {
          analyse: (texts) =>
            new Promise((resolve) => {
              state.asked.push(texts);
              state.answer = () => resolve(texts.map((text) => [text]));
            }),
        },
      };
    });
    return { worker, state };
  }

  afterEach(() => {
    show('visible');
    vi.restoreAllMocks();
  });

  it('ends an idle worker at once, on a computer too', async () => {
    on(LAPTOP);
    const { worker, state } = pack();
    await worker.wake();
    expect(state.running).toBe(1);
    show('hidden');
    await vi.waitFor(() => expect(state.running).toBe(0));
    worker.stop();
  });

  it('lets a computer go on splitting', async () => {
    on(LAPTOP);
    const { worker, state } = pack();
    const split = worker.analyse(['a']);
    await vi.waitFor(() => expect(state.asked).toHaveLength(1));
    show('hidden');
    expect(state.running).toBe(1);
    state.answer();
    expect(await split).toEqual([['a']]);
    worker.stop();
  });

  it('ends the worker on a phone in the middle of a split, and goes on with the same texts once the page is seen', async () => {
    on(IPHONE);
    const { worker, state } = pack();
    const split = worker.analyse(['a']);
    await vi.waitFor(() => expect(state.asked).toHaveLength(1));
    show('hidden');
    await vi.waitFor(() => expect(state.running).toBe(0));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(state.starts).toBe(1);

    show('visible');
    await vi.waitFor(() => expect(state.asked).toEqual([['a'], ['a']]));
    state.answer();
    expect(await split).toEqual([['a']]);
    worker.stop();
  });

  it('starts no worker on a phone for a page not seen yet', async () => {
    on(IPHONE);
    show('hidden');
    const { worker, state } = pack();
    const started = worker.wake();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(state.starts).toBe(0);
    show('visible');
    await started;
    expect(state.starts).toBe(1);
    worker.stop();
  });

  it('ends a worker that was still starting on a phone as soon as it has started', async () => {
    on(IPHONE);
    const { worker, state } = pack();
    const split = worker.analyse(['a']);
    show('hidden');
    await vi.waitFor(() => expect(state.starts).toBe(1));
    await vi.waitFor(() => expect(state.running).toBe(0));
    expect(state.asked).toEqual([]);
    show('visible');
    await vi.waitFor(() => expect(state.asked).toEqual([['a']]));
    state.answer();
    expect(await split).toEqual([['a']]);
    worker.stop();
  });
});
