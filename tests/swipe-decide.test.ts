import { describe, expect, it } from 'vitest';
import { decideSwipe } from '../src/app/components/sort/use-swipe';

describe('decideSwipe (Sort and practice cards)', () => {
  it('answers a swipe past a third of the card', () => {
    expect(decideSwipe(140, 0, 400, 300)).toBe('right');
    expect(decideSwipe(-140, 0, 400, 300)).toBe('left');
  });

  it('still answers a swipe right that drifts up or down (Ane, 8 Dec: it scrolled instead)', () => {
    expect(decideSwipe(150, 120, 400, 300)).toBe('right');
    expect(decideSwipe(150, -150, 400, 300)).toBe('right');
  });

  it('leaves a drag that is clearly up or down', () => {
    expect(decideSwipe(60, 200, 400, 300)).toBeNull();
    expect(decideSwipe(0, 0, 400, 300)).toBeNull();
  });
});
