/** How long work goes on at a time in the background before the page gets a turn. */
const SLICE_MS = 8;

/** A pause for work done a little at a time: gives the page a turn once SLICE_MS have gone by since the last. */
export function everySlice(): () => Promise<void> | undefined {
  let started = performance.now();
  return () => {
    if (performance.now() - started < SLICE_MS) return undefined;
    return new Promise((resolve) =>
      setTimeout(() => {
        started = performance.now();
        resolve();
      }, 0),
    );
  };
}
