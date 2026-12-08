import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForSwipeDown, SWIPE_PX, swipeCloses } from '../src/app/swipe-close';

function touch(target: Element, type: string, x: number, y: number): void {
  const event = new Event(type, { bubbles: true });
  const touches = type === 'touchend' ? [] : [{ clientX: x, clientY: y }];
  Object.defineProperty(event, 'touches', { value: touches });
  target.dispatchEvent(event);
}

function swipe(target: Element, from: { x: number; y: number }, to: { x: number; y: number }): void {
  touch(target, 'touchstart', from.x, from.y);
  touch(target, 'touchmove', (from.x + to.x) / 2, (from.y + to.y) / 2);
  touch(target, 'touchmove', to.x, to.y);
  touch(target, 'touchend', to.x, to.y);
}

describe('swipe down to close', () => {
  let root: HTMLElement;
  let list: HTMLElement;
  let close: ReturnType<typeof vi.fn<() => void>>;
  let stop: () => void;

  beforeEach(() => {
    root = document.createElement('div');
    list = document.createElement('div');
    // A panel shows its handle where it can be swiped down (a sheet on a phone).
    const handle = document.createElement('div');
    handle.className = 'frame-handle';
    root.append(handle, list);
    document.body.append(root);
    close = vi.fn();
    stop = listenForSwipeDown(root, close);
  });
  afterEach(() => {
    stop();
    root.remove();
  });

  it('leaves a panel with no handle shown (a column beside the book) to its scroll', () => {
    root.querySelector('.frame-handle')!.remove();
    swipe(list, { x: 100, y: 100 }, { x: 110, y: 100 + SWIPE_PX + 10 });
    expect(close).not.toHaveBeenCalled();
    expect(root.style.translate).toBe('');
  });

  it('closes on a straight swipe down from the top', () => {
    swipe(list, { x: 100, y: 100 }, { x: 110, y: 100 + SWIPE_PX + 10 });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('leaves a short move, a sideways move and a list scrolled down alone', () => {
    swipe(list, { x: 100, y: 100 }, { x: 100, y: 100 + SWIPE_PX / 2 });
    swipe(list, { x: 100, y: 100 }, { x: 300, y: 100 + SWIPE_PX + 10 });
    Object.defineProperty(list, 'scrollTop', { value: 40 });
    swipe(list, { x: 100, y: 100 }, { x: 100, y: 100 + SWIPE_PX * 2 });
    expect(close).not.toHaveBeenCalled();
  });

  it('leaves a finger on a slider alone', () => {
    const slider = document.createElement('input');
    slider.type = 'range';
    list.append(slider);
    swipe(slider, { x: 100, y: 100 }, { x: 100, y: 100 + SWIPE_PX * 2 });
    expect(close).not.toHaveBeenCalled();
  });

  it('takes the panel down with the finger, and puts it back when the finger stops short', () => {
    touch(list, 'touchstart', 100, 100);
    touch(list, 'touchmove', 100, 140);
    expect(root.style.translate).toBe('0px 40px');
    touch(list, 'touchend', 100, 140);
    expect(root.style.translate).toBe('');
    expect(close).not.toHaveBeenCalled();
  });

  it('does not follow a finger that went up first', () => {
    touch(list, 'touchstart', 100, 100);
    touch(list, 'touchmove', 100, 80);
    touch(list, 'touchmove', 100, 200);
    expect(root.style.translate).toBe('');
    touch(list, 'touchend', 100, 200);
    expect(close).not.toHaveBeenCalled();
  });
});

describe('when a release closes', () => {
  it('closes far enough down, or on a flick that has moved a little', () => {
    expect(swipeCloses(SWIPE_PX, 0)).toBe(true);
    expect(swipeCloses(40, 1)).toBe(true);
  });

  it('springs back from a short slow move, or from a jolt', () => {
    expect(swipeCloses(60, 0.2)).toBe(false);
    expect(swipeCloses(10, 2)).toBe(false);
  });
});
