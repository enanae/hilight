/** @vitest-environment jsdom */
// After a phone's keyboard has gone, the page goes back to its top (iOS left it scrolled by 51 px, 4 Dec).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startPageScrollReset } from '../src/app/page-scroll';

const view = () => Object.assign(new EventTarget(), { height: window.innerHeight }) as unknown as VisualViewport & { height: number };

afterEach(() => vi.restoreAllMocks());

describe('the page after the keyboard', () => {
  it('goes back to its top when the visible area is the whole window again', () => {
    const v = view();
    const stop = startPageScrollReset(v);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 51 });
    v.dispatchEvent(new Event('resize'));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    stop();
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  it('is left alone while the keyboard is up', () => {
    const v = view();
    v.height = window.innerHeight - 300;
    const stop = startPageScrollReset(v);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 315 });
    v.dispatchEvent(new Event('resize'));
    expect(scrollTo).not.toHaveBeenCalled();
    stop();
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });
});
