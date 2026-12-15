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
