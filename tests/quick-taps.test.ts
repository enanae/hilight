// 27 Dec 2026: Safari on the iPhone enlarged the page at the second of two quick taps on Next word, and gave the button one press.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { QUICK_MS, takeQuickTaps } from '../src/app/quick-taps';

const PLACE = { x: 100, y: 200 };
let clock = 10_000;

function touch(type: 'touchstart' | 'touchend', target: Element, { x, y } = PLACE, others = 0): Event {
  const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
  const finger = { clientX: x, clientY: y };
  const down = Array.from({ length: others + (type === 'touchstart' ? 1 : 0) }, () => finger);
  Object.defineProperties(event, { touches: { value: down }, changedTouches: { value: [finger] }, timeStamp: { value: clock } });
  target.dispatchEvent(event);
  return event;
}

/** One tap; whether the page kept Safari from making anything more of it. */
function tap(target: Element, place = PLACE, forMs = 40): boolean {
  touch('touchstart', target, place);
  clock += forMs;
  return touch('touchend', target, place).defaultPrevented;
}

function add<K extends keyof HTMLElementTagNameMap>(name: K): { element: HTMLElementTagNameMap[K]; pressed: ReturnType<typeof vi.fn> } {
  const element = document.createElement(name);
  const pressed = vi.fn();
  element.addEventListener('click', pressed);
  document.body.append(element);
  return { element, pressed };
}

describe('two quick taps on an iPhone', () => {
  beforeAll(() => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)');
    takeQuickTaps();
  });
  afterEach(() => {
    document.body.replaceChildren();
    clock += 10_000;
  });

  it('press the button at the second tap too, and Safari gets no double tap', () => {
    const { element, pressed } = add('button');
    expect(tap(element)).toBe(false);
    clock += 100;
    expect(tap(element)).toBe(true);
    expect(pressed).toHaveBeenCalledTimes(1);
    clock += 100;
    expect(tap(element)).toBe(true);
    expect(pressed).toHaveBeenCalledTimes(2);
  });

  it('are left to Safari when they come slowly, or in two places', () => {
    const { element, pressed } = add('button');
    tap(element);
    clock += QUICK_MS;
    expect(tap(element)).toBe(false);
    clock += 100;
    expect(tap(element, { x: 300, y: 200 })).toBe(false);
    expect(pressed).not.toHaveBeenCalled();
  });

  it('still select a word in a text field', () => {
    const { element } = add('input');
    tap(element);
    clock += 100;
    expect(tap(element)).toBe(false);
  });

  it('are not two fingers that enlarge the page', () => {
    const { element } = add('button');
    tap(element);
    clock += 50;
    touch('touchstart', element);
    touch('touchstart', element, { x: 150, y: 250 }, 1);
    clock += 40;
    expect(touch('touchend', element, PLACE, 1).defaultPrevented).toBe(false);
    expect(touch('touchend', element, { x: 150, y: 250 }).defaultPrevented).toBe(false);
  });

  it('press what is inside a shadow root, as the book is', () => {
    const { element: host } = add('div');
    const button = document.createElement('button');
    const pressed = vi.fn();
    button.addEventListener('click', pressed);
    host.attachShadow({ mode: 'open' }).append(button);
    tap(button);
    clock += 100;
    expect(tap(button)).toBe(true);
    expect(pressed).toHaveBeenCalledTimes(1);
  });
});
