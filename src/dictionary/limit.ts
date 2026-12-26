/** Runs a task when one of a limited number of slots is free. */
export type Limit = <T>(task: () => Promise<T>) => Promise<T>;

/** A limit of `max` tasks running at once; the others wait in the order they came. */
export function limiter(max: number): Limit {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async (task) => {
    if (running >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    else running++;
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

/** The most requests one lookup, or one fetchLemmas call, has open at once. */
export const MAX_CONCURRENT = 5;

/** A limit that also counts each request it lets through. */
export function counted(limit: Limit, onRequest: (() => void) | undefined): Limit {
  if (!onRequest) return limit;
  return (task) =>
    limit(() => {
      onRequest();
      return task();
    });
}
