// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { scaleWithin } from '../src/reader/chapter-turn';

const SCREEN = { left: 0, right: 375, top: 0, bottom: 800 };
const heading = (left: number, right: number) => ({ left, right, top: 100, bottom: 140 });

describe('how large a chapter heading comes in', () => {
  it('is a fifth larger where there is room', () => {
    expect(scaleWithin(heading(16, 160), SCREEN, 'left')).toBe(1.2);
  });

  it('ends at the edge of the screen when the heading is nearly as wide as it', () => {
    const wide = heading(16, 340);
    const scale = scaleWithin(wide, SCREEN, 'left');
    expect(wide.left + (wide.right - wide.left) * scale).toBeCloseTo(SCREEN.right);
  });

  it('grows to both sides from the middle, and to the left in a book read from the right', () => {
    expect(scaleWithin(heading(20, 355), SCREEN, 'center')).toBeCloseTo(1 + 40 / 335);
    expect(scaleWithin(heading(35, 359), SCREEN, 'right')).toBeCloseTo(359 / 324);
  });

  it('is never drawn smaller than it ends, also when it is wider than the screen', () => {
    expect(scaleWithin(heading(16, 420), SCREEN, 'left')).toBe(1);
  });
});
