/**
 * Reads the page once per task, for values asked for many times in one render: Contents and the bottom bar asked for the
 * reader's layout once for each section of the book, at every scrolled frame, and each read of the computed style cost
 * a laptop's scrolling frames (thread "Make browser scrolling always smooth", 14 Dec 2026).
 */

/** `read`, read again only in a later task: within one task (a render, an event) the first value is kept. */
export function oncePerTask<T>(read: () => T): () => T {
  let kept: { value: T } | null = null;
  return () => {
    if (kept) return kept.value;
    kept = { value: read() };
    queueMicrotask(() => (kept = null));
    return kept.value;
  };
}
