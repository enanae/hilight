/**
 * One lookup of a word at a time, shared by everyone who asks for it while it runs. A word asked for ahead of need
 * (fetch-ahead, the next word after the one in the panel) used to be cancelled the moment the reader tapped a word,
 * and when the reader tapped that same word, its lookup started again from nothing: the requests already on their way
 * were thrown away and the reader waited the whole time again (thread "Make books load faster", 12 Dec 2026). Now
 * the tap joins the lookup on its way.
 *
 * Each caller has its own signal. A caller whose signal aborts gets `cancelled` at once and stops counting; the
 * lookup itself is cancelled only when nobody is waiting for it any more, and only after `graceMs`, so that a caller
 * that is about to ask (the tap that cancelled the fetch-ahead, still reading the device's cache) can still join it.
 */
export type Share<T> = (key: string, signal: AbortSignal | undefined, run: (signal: AbortSignal) => Promise<T>) => Promise<T>;

interface Running<T> {
  result: Promise<T>;
  controller: AbortController;
  waiting: number;
  timer: ReturnType<typeof setTimeout> | null;
}

export function createSharing<T>(cancelled: T, graceMs: number): { share: Share<T>; running: () => number } {
  const running = new Map<string, Running<T>>();

  function start(key: string, run: (signal: AbortSignal) => Promise<T>): Running<T> {
    const controller = new AbortController();
    const lookup: Running<T> = { result: run(controller.signal), controller, waiting: 0, timer: null };
    running.set(key, lookup);
    const done = () => {
      if (lookup.timer !== null) clearTimeout(lookup.timer);
      if (running.get(key) === lookup) running.delete(key);
    };
    lookup.result.then(done, done);
    return lookup;
  }

  function leave(key: string, lookup: Running<T>): void {
    lookup.waiting--;
    if (lookup.waiting > 0) return;
    lookup.timer = setTimeout(() => {
      lookup.timer = null;
      if (lookup.waiting > 0) return;
      if (running.get(key) === lookup) running.delete(key);
      lookup.controller.abort();
    }, graceMs);
  }

  const share: Share<T> = (key, signal, run) => {
    if (signal?.aborted) return Promise.resolve(cancelled);
    const lookup = running.get(key) ?? start(key, run);
    lookup.waiting++;
    if (lookup.timer !== null) {
      clearTimeout(lookup.timer);
      lookup.timer = null;
    }
    return new Promise<T>((resolve, reject) => {
      let left = false;
      const onAbort = () => {
        if (left) return;
        left = true;
        leave(key, lookup);
        resolve(cancelled);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      lookup.result.then(
        (value) => {
          signal?.removeEventListener('abort', onAbort);
          if (left) return;
          left = true;
          lookup.waiting--;
          resolve(value);
        },
        (error: unknown) => {
          signal?.removeEventListener('abort', onAbort);
          if (left) return;
          left = true;
          lookup.waiting--;
          reject(error);
        },
      );
    });
  };

  return { share, running: () => running.size };
}
