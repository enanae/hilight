import { describe, expect, it } from 'vitest';
import { shareGone, shareGoneAtRest } from '../src/reader/pale-lines';

const LINE = { top: 100, bottom: 120 };

describe('the line about to go under the top bar', () => {
  it('is dark until the bar is 7 px from it', () => {
    expect(shareGone(LINE, 93)).toBe(0);
  });

  it('gets paler as it comes closer, and is gone before its letters are cut', () => {
    expect(shareGone(LINE, 98)).toBeCloseTo(0.5);
    expect(shareGone(LINE, 103)).toBe(1);
  });

  it('is never left half pale once the page stands still: dark if none of it is cut, else gone', () => {
    expect(shareGoneAtRest(LINE, 99)).toBe(0);
    expect(shareGoneAtRest(LINE, 100)).toBe(0);
    expect(shareGoneAtRest(LINE, 101)).toBe(0);
    expect(shareGoneAtRest(LINE, 102)).toBe(1);
    expect(shareGoneAtRest(LINE, 110)).toBe(1);
  });
});
