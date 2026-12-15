// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { percentOf, percentText } from '../src/app/percent';

describe('one percentage for every screen (RK7)', () => {
  it('rounds down, so that nothing says 100% before it is true', () => {
    expect(percentText(0.736)).toBe('73%');
    expect(percentOf(0.9999)).toBe(99);
    expect(percentOf(1)).toBe(100);
  });

  it('is not thrown off by the last digits of a sum', () => {
    expect(percentOf(0.29)).toBe(29);
    expect(percentOf(0.57)).toBe(57);
  });

  it('keeps to 0 to 100', () => {
    expect(percentOf(-0.2)).toBe(0);
    expect(percentOf(1.4)).toBe(100);
    expect(percentOf(Number.NaN)).toBe(0);
  });
});
