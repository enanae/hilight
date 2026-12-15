// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { labelBottoms } from '../src/app/components/CoverComparison';

/** The numbers on a compared cover (R21 C): 84 px tall, each number 15 px. */
describe('labelBottoms', () => {
  const overlap = (a: number, b: number) => Math.abs(a - b) < 15;

  it('puts a harder book’s number just inside its fill, under the line’s number above the line', () => {
    // 60% known of the new book, 78% of the one being read (the mix drawing).
    expect(labelBottoms(0.6, 0.78)).toEqual({ mine: 50 - 15 - 1, now: 66 + 2 });
  });

  it('puts an easier book’s number above its fill and the line’s number below the line', () => {
    expect(labelBottoms(0.8, 0.5)).toEqual({ mine: 67 + 2, now: 42 - 15 - 1 });
  });

  it('keeps both numbers on the cover and apart, at the edges and when the two are close', () => {
    for (const [mine, now] of [
      [0, 0],
      [1, 1],
      [0.97, 0.95],
      [0.02, 0.05],
      [0.5, 0.5],
      [0.51, 0.49],
    ] as const) {
      const at = labelBottoms(mine, now);
      for (const bottom of [at.mine, at.now]) {
        expect(bottom).toBeGreaterThanOrEqual(0);
        expect(bottom).toBeLessThanOrEqual(84 - 15);
      }
      // Apart in height, or at the cover's two sides (mine at the spine, the line's number at the far edge).
      if (overlap(at.mine, at.now)) expect([mine, now].some((s) => s > 0.82 || s < 0.18)).toBe(true);
    }
  });
});
