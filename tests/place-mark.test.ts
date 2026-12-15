// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ribbonBox } from '../src/reader/place-mark';

describe('the ribbon that marks a place the reader comes back to (motion round 3 done wide)', () => {
  const line = { left: 30, right: 300, top: 200, bottom: 230 };
  const block = { left: 30, right: 360, top: 100 };

  it('lies under the start of the line, hanging 14 px into the left margin, drawn from the left', () => {
    expect(ribbonBox(line, block, false, false)).toEqual({ left: 16, top: 229, width: 42, height: 6, from: 'left' });
  });

  it('hangs into the right margin in right-to-left text, drawn from the right', () => {
    expect(ribbonBox(line, block, false, true)).toEqual({ left: 332, top: 229, width: 42, height: 6, from: 'right' });
  });

  it('lies along the column, hanging above it, in vertical text, drawn from the top', () => {
    expect(ribbonBox({ left: 200, right: 230, top: 100, bottom: 600 }, block, true, false)).toEqual({ left: 194, top: 86, width: 6, height: 42, from: 'top' });
  });
});
