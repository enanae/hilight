import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdWhileSettling } from '../src/reader/place-hold';

/** A scroller whose offset and length the test sets, and the hold on it. */
function held() {
  const scroller = document.createElement('div');
  document.body.append(scroller);
  const page = { offset: 1145, length: 2000 };
  const keep = vi.fn();
  const onReleased = vi.fn();
  const release = holdWhileSettling(scroller, [], keep, {
    offset: () => page.offset,
    halfScreen: () => 200,
    length: () => page.length,
    ms: 3000,
    onReleased,
  });
  const scrollTo = (offset: number) => {
    page.offset = offset;
    scroller.dispatchEvent(new Event('scroll'));
  };
  return { page, keep, onReleased, release, scrollTo };
}

describe('holding the place while the page settles', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('lets go when something else scrolls the page far away', () => {
    const hold = held();
    hold.scrollTo(1800);
    expect(hold.onReleased).toHaveBeenCalledOnce();
    expect(hold.keep).not.toHaveBeenCalled();
  });

  it('keeps holding through a short scroll', () => {
    const hold = held();
    hold.scrollTo(1300);
    expect(hold.onReleased).not.toHaveBeenCalled();
  });

  it('puts the place back when the scroll is the browser keeping something in view as the text grew', () => {
    // The text grew by 450 px and the browser's scroll anchoring moved the page 398 px with it, before the
    // ResizeObserver was told: the place at the end of the chapter was let go (23 Dec 2026).
    const hold = held();
    hold.page.length = 2450;
    hold.scrollTo(1543);
    expect(hold.onReleased).not.toHaveBeenCalled();
    expect(hold.keep).toHaveBeenCalledOnce();
    // Still held: a far jump after it lets go.
    hold.scrollTo(400);
    expect(hold.onReleased).toHaveBeenCalledOnce();
  });

  it('lets go of a jump farther than the text changed size', () => {
    const hold = held();
    hold.page.length = 2100;
    hold.scrollTo(1800);
    expect(hold.onReleased).toHaveBeenCalledOnce();
  });
});
