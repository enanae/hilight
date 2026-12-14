import { signal } from '@preact/signals-core';
import { describe, expect, it, vi } from 'vitest';
import { watchScroller } from '../src/reader/scroller-watch';

/** The wheel listeners on the scroller that may cancel a scroll: each makes the browser wait for the page (14 Dec 2026). */
function cancelableWheels(scroller: HTMLElement): { on: () => number } {
  let count = 0;
  const add = scroller.addEventListener.bind(scroller);
  const remove = scroller.removeEventListener.bind(scroller);
  vi.spyOn(scroller, 'addEventListener').mockImplementation((type, fn, options) => {
    if (type === 'wheel' && !(typeof options === 'object' && options.passive)) count++;
    add(type, fn, options);
  });
  vi.spyOn(scroller, 'removeEventListener').mockImplementation((type, fn, options) => {
    if (type === 'wheel') count--;
    remove(type, fn, options);
  });
  return { on: () => count };
}

describe('watchScroller and the wheel', () => {
  it('listens for the wheel only while the text runs top to bottom', () => {
    const scroller = document.createElement('div');
    const wheels = cancelableWheels(scroller);
    const vertical = signal(false);
    const stop = watchScroller(scroller, { vertical: () => vertical.value, firstWord: () => null, onScrolled: () => {} });
    expect(wheels.on()).toBe(0);
    vertical.value = true;
    expect(wheels.on()).toBe(1);
    vertical.value = false;
    expect(wheels.on()).toBe(0);
    vertical.value = true;
    stop();
    expect(wheels.on()).toBe(0);
  });
});
