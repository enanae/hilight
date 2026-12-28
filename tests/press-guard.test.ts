// lay-2 (17 Dec 2026): a control that has just appeared under the reader's last press takes no press for a moment.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { forgetLastPress, guardPressesOnNewControls, justAppearedUnderLastPress, PRESS_GUARD_MS } from '../src/app/press-guard';

function pointer(type: string, target: Element, x: number, y: number, madeAt = performance.now()): Event {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, detail: 1 });
  Object.defineProperty(event, 'isPrimary', { value: true });
  // jsdom counts an event's time from another start than performance.now(); in a browser they are one clock.
  Object.defineProperty(event, 'timeStamp', { value: madeAt });
  target.dispatchEvent(event);
  return event;
}

/** A press as a finger makes it: pointerdown, pointerup, click. Returns whether the click reached the control. */
function press(target: Element, x = 20, y = 20): boolean {
  let reached = false;
  const listen = () => (reached = true);
  target.addEventListener('click', listen);
  pointer('pointerdown', target, x, y);
  pointer('pointerup', target, x, y);
  pointer('click', target, x, y);
  target.removeEventListener('click', listen);
  return reached;
}

function button(text: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = text;
  document.body.append(b);
  return b;
}

describe('a control that has just appeared under the last press', () => {
  beforeAll(() => guardPressesOnNewControls());
  afterEach(() => {
    forgetLastPress();
    document.body.replaceChildren();
  });

  it('does not take the second tap of a double tap (Show your words and what’s next, then Not now)', () => {
    const toggle = button('Show your words and what’s next');
    toggle.addEventListener('click', () => {
      toggle.remove();
      button('Not now');
    });
    expect(press(toggle)).toBe(true);
    const notNow = document.querySelector('button')!;
    expect(notNow.textContent).toBe('Not now');
    expect(press(notNow)).toBe(false);
  });

  it('does not take a second tap made in time that the page comes to late (a slow phone)', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    press(button('Mark them Known'));
    const answer = button('Mark 164 Known');
    now.mockReturnValue(1000 + PRESS_GUARD_MS * 2);
    expect(pointer('pointerdown', answer, 20, 20, 1100).defaultPrevented).toBe(true);
    now.mockRestore();
  });

  it('takes a press once the moment is over', () => {
    const toggle = button('Show your words and what’s next');
    expect(press(toggle)).toBe(true);
    const notNow = button('Not now');
    const later = performance.now() + PRESS_GUARD_MS;
    expect(justAppearedUnderLastPress(20, 20, notNow, later)).toBe(false);
    expect(justAppearedUnderLastPress(20, 20, notNow, later - PRESS_GUARD_MS / 2)).toBe(true);
  });

  it('takes the same control pressed twice, also when it is drawn again', () => {
    const goOn = button('Go on to chapter 2');
    expect(press(goOn)).toBe(true);
    expect(press(goOn)).toBe(true);
    goOn.remove();
    expect(press(button('Go on to chapter 2'))).toBe(true);
  });

  it('takes a press elsewhere on the screen', () => {
    expect(press(button('One'), 20, 20)).toBe(true);
    expect(press(button('Two'), 200, 300)).toBe(true);
  });

  it('leaves a press from a key alone', () => {
    const first = button('First');
    first.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(press(button('Second'))).toBe(true);
  });
});

describe('the book while its card slides', () => {
  beforeAll(() => guardPressesOnNewControls());
  afterEach(() => {
    forgetLastPress();
    document.body.replaceChildren();
  });

  it('takes no press, also when the finger lifts once the card rests, and takes the next one', () => {
    document.body.innerHTML = '<div class="reader-area card-moving"><div class="reader-content-area"><p>vivía</p></div></div>';
    const word = document.querySelector('p')!;
    const pressed = vi.fn();
    word.addEventListener('click', pressed);
    pointer('pointerdown', word, 20, 20);
    document.querySelector('.reader-area')!.classList.remove('card-moving');
    pointer('pointerup', word, 20, 20);
    pointer('click', word, 20, 20);
    expect(pressed).not.toHaveBeenCalled();
    expect(press(word)).toBe(true);
  });
});
