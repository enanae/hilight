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

/** "73%", for something under way: a download, a search through the book. */
export function percentText(share: number): string {
  return `${percentOf(share)}%`;
}

/**
 * A share of a book as every place says it: "15%", or "Under 1%" for one that is something but not yet 1%, never "0%"
 * (R21 B, kasia-6: "0% read" after a whole first chapter of 29 read as nothing done; 28 Dec 2026: "0% Known" just
 * after a word was marked Known was called untrue by all nine simulated readers who met it).
 */
export function shareText(share: number): string {
  return share > 0 && percentOf(share) === 0 ? 'Under 1%' : percentText(share);
}

/** A share as shareText says it, inside a sentence: "You know under 1% of the text in it". */
export const shareInSentence = (share: number): string => shareText(share).toLowerCase();

/**
 * A share (0..1) as a percentage for drawing a bar or a fill, not rounded: a drawing may keep the fraction of the very
 * share whose number percentOf says, so that 0.4% known is a sliver, not nothing.
 */
export function percentDrawn(share: number): number {
  return Number.isFinite(share) ? Math.min(1, Math.max(0, share)) * 100 : 0;
}
