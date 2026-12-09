import { describe, expect, it } from 'vitest';
import { barBox } from '../src/reader/place-mark';

describe('the bar that marks a place the reader comes back to (motion round 3)', () => {
  const line = { left: 30, right: 300, top: 200, bottom: 230 };
  const block = { left: 30, right: 360, top: 100 };

  it('stands in the left margin beside the line, 8 px from the text', () => {
    expect(barBox(line, block, false, false)).toEqual({ left: 19, top: 200, width: 3, height: 30 });
  });

  it('stands in the right margin in right-to-left text', () => {
    expect(barBox(line, block, false, true)).toEqual({ left: 368, top: 200, width: 3, height: 30 });
  });

  it('lies above the column in vertical text', () => {
    expect(barBox({ left: 200, right: 230, top: 100, bottom: 600 }, block, true, false)).toEqual({ left: 200, top: 89, width: 30, height: 3 });
  });
});
