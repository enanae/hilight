import { describe, expect, it } from 'vitest';
import { pullBackInside } from '../src/reader/scroll-range';

/** A scroller as Safari on the iPhone leaves it: scrolled past the end of a page that grew shorter. */
function scroller(at: { scrollTop?: number; scrollLeft?: number; scrollHeight?: number; scrollWidth?: number; clientHeight?: number; clientWidth?: number }): HTMLElement {
  return { scrollTop: 0, scrollLeft: 0, scrollHeight: 0, scrollWidth: 0, clientHeight: 0, clientWidth: 0, ...at } as unknown as HTMLElement;
}

describe('pullBackInside', () => {
  it('brings a scroll past the end back to the end (the chapter end hidden on an iPhone)', () => {
    const s = scroller({ scrollTop: 1200, scrollHeight: 951, clientHeight: 630 });
    pullBackInside(s, false);
    expect(s.scrollTop).toBe(321);
  });

  it('leaves a scroll inside the page where it is', () => {
    const s = scroller({ scrollTop: 200, scrollHeight: 951, clientHeight: 630 });
    pullBackInside(s, false);
    expect(s.scrollTop).toBe(200);
  });

  it('goes to the start when the page is shorter than the screen', () => {
    const s = scroller({ scrollTop: 90, scrollHeight: 500, clientHeight: 630 });
    pullBackInside(s, false);
    expect(s.scrollTop).toBe(0);
  });

  it('works leftwards in vertical text, whose scrollLeft runs negative', () => {
    const s = scroller({ scrollLeft: -2000, scrollWidth: 1400, clientWidth: 400 });
    pullBackInside(s, true);
    expect(s.scrollLeft).toBe(-1000);
  });
});
