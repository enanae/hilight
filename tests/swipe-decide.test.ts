import { describe, expect, it } from 'vitest';
import { decideSwipe } from '../src/app/components/sort/use-swipe';
import { keepSwipeFromScrolling, sidewaysOrScroll } from '../src/app/sideways-swipe';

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

describe('sidewaysOrScroll (every sideways swipe: cards, messages, Settings pages)', () => {
  it('waits until the finger has moved a few pixels', () => {
    expect(sidewaysOrScroll(5, 3)).toBe('undecided');
    expect(sidewaysOrScroll(-7, -7)).toBe('undecided');
  });

  it('takes a move at most 45° from level as a swipe, and the rest as the page’s scroll', () => {
    expect(sidewaysOrScroll(10, 9)).toBe('sideways');
    expect(sidewaysOrScroll(-10, 4)).toBe('sideways');
    expect(sidewaysOrScroll(6, 12)).toBe('scroll');
  });

  it('lets a card’s swipe drift more, and a page turn less', () => {
    expect(sidewaysOrScroll(8, 11, 1.5)).toBe('sideways');
    expect(sidewaysOrScroll(10, 9, 1 / 2)).toBe('scroll');
    expect(sidewaysOrScroll(12, 5, 1 / 2)).toBe('sideways');
  });
});

describe('keepSwipeFromScrolling', () => {
  it('cancels the touch’s moves only while a swipe is under way', () => {
    const el = document.createElement('div');
    let swiping = false;
    const stop = keepSwipeFromScrolling(el, () => swiping);
    const move = () => {
      const event = new Event('touchmove', { cancelable: true });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(move()).toBe(false);
    swiping = true;
    expect(move()).toBe(true);
    stop();
    expect(move()).toBe(false);
  });
});
