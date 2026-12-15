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

/**
 * A share (0..1) as a percentage for drawing a bar or a fill, not rounded: a drawing may keep the fraction of the very
 * share whose number percentOf says, so that 0.4% known is a sliver, not nothing.
 */
export function percentDrawn(share: number): number {
  return Number.isFinite(share) ? Math.min(1, Math.max(0, share)) * 100 : 0;
}
