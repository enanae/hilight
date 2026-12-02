import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForSwipeDown, SWIPE_PX } from '../src/app/swipe-close';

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
    root.append(list);
    document.body.append(root);
    close = vi.fn();
    stop = listenForSwipeDown(root, close);
  });
  afterEach(() => {
    stop();
    root.remove();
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
});
