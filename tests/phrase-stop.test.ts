// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { stopSide } from '../src/app/phrase-selection';

describe('the firm line where a dragged phrase stopped (motion round 4)', () => {
  it('stands after the last word, on the right in left-to-right text and on the left in right-to-left text', () => {
    expect(stopSide('end', false, false)).toBe('right');
    expect(stopSide('end', false, true)).toBe('left');
  });

  it('stands before the first word when the drag went backwards', () => {
    expect(stopSide('start', false, false)).toBe('left');
    expect(stopSide('start', false, true)).toBe('right');
  });

  it('stands below or above in vertical text, where the line runs down', () => {
    expect(stopSide('end', true, false)).toBe('bottom');
    expect(stopSide('start', true, false)).toBe('top');
  });
});
