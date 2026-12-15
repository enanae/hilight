// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { compactOpacity } from '../src/app/components/vocab/use-fold';

describe('the compact bar fades in as the top scrolls away (VT17)', () => {
  // A top 200 px tall under a compact bar 60 px tall: the bar fades in over the last 24 px before the top is under it.
  it('is hidden while the top still shows below it', () => {
    expect(compactOpacity(0, 200, 60)).toBe(0);
    expect(compactOpacity(116, 200, 60)).toBe(0);
  });

  it('follows the scroll position, never jumping', () => {
    expect(compactOpacity(128, 200, 60)).toBeCloseTo(0.5);
    expect(compactOpacity(140, 200, 60)).toBe(1);
    expect(compactOpacity(900, 200, 60)).toBe(1);
  });
});
