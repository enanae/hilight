import type { Limit } from '../limiter';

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
