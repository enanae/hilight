// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { compactOpacity } from '../src/app/components/vocab/use-fold';

describe('the compact bar fades in as the top scrolls away (VT17)', () => {
  // A search field that ends 140 px down the list: the bar fades in over the last 24 px before it has gone.
  it('is hidden while the top still shows below it', () => {
    expect(compactOpacity(0, 140)).toBe(0);
    expect(compactOpacity(116, 140)).toBe(0);
  });

  it('follows the scroll position, never jumping', () => {
    expect(compactOpacity(128, 140)).toBeCloseTo(0.5);
    expect(compactOpacity(140, 140)).toBe(1);
    expect(compactOpacity(900, 140)).toBe(1);
  });
});
