/**
 * A limit on the most memory a check may see (tools/webkit-memory.mjs). The most only ever rises, so once one
 * measurement is over the limit the check has failed, whatever follows: it is stopped there, and says at which step
 * (Ane, 25 Dec 2026). A check of what is left at the end, or of a middle value, must not use this: there a short rise
 * is no failure.
 */
export class OverMemoryLimit extends Error {}

/**
 * Returns what stops the check once a measurement is more than `allowed` MB above `from`; with no limit (`allowed`
 * null), nothing does.
 */
export function memoryLimit({ from, allowed, above, setting }) {
  return (mb, step) => {
    const more = mb - from;
    if (allowed === null || more <= allowed) return;
    throw new OverMemoryLimit(`Stopped at "${step}": WebKit held ${mb} MB, ${more} MB above ${above} (${from} MB). The limit is ${allowed} MB (${setting}).`);
  };
}
