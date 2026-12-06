/**
 * Every percentage on screen (story RK7): whole percent, rounded down, so that 73.6% known reads 73% on the bottom
 * bar, in Vocabulary and at the book's end alike, and nothing says 100% before it is true.
 */

/** A share (0..1) as whole percent, rounded down. */
export function percentOf(share: number): number {
  if (!Number.isFinite(share)) return 0;
  // A share worked out as 0.29 * 100 = 28.999... is 29%: the last digits of a floating point sum are not a percent.
  return Math.floor(Math.min(1, Math.max(0, share)) * 100 + 1e-9);
}

/** "73%". */
export function percentText(share: number): string {
  return `${percentOf(share)}%`;
}
