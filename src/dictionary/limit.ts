import type { Limit } from '../limiter';

/** The most requests one lookup, or one fetchLemmas call, has open at once. */
export const MAX_CONCURRENT = 5;

/** The limits of look-ups that only Wiktionary may answer. */
const onlyWiktionary = new WeakSet<Limit>();

/**
 * A limit for a look-up that renews what is kept: every page it asks for comes from Wiktionary, and the downloaded
 * dictionary is passed over. The limit carries this because it reaches every request of a look-up already.
 */
export function fromWiktionaryOnly(limit: Limit): Limit {
  const marked: Limit = (task) => limit(task);
  onlyWiktionary.add(marked);
  return marked;
}

export const isFromWiktionaryOnly = (limit: Limit | undefined): boolean => limit !== undefined && onlyWiktionary.has(limit);

/** A limit that also counts each request it lets through. */
export function counted(limit: Limit, onRequest: (() => void) | undefined): Limit {
  if (!onRequest) return limit;
  return (task) =>
    limit(() => {
      onRequest();
      return task();
    });
}
