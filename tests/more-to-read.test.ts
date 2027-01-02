import { describe, expect, it } from 'vitest';
import { markMoreToRead } from '../src/app/more-to-read';

/** A part 100 px high with 300 px of text, scrolled to `scrollTop`. */
function scrolledTo(scrollTop: number): HTMLElement {
  return Object.defineProperties(document.createElement('div'), {
    clientHeight: { value: 100 },
    scrollHeight: { value: 300 },
    scrollTop: { value: scrollTop },
  }) as HTMLElement;
}

const marks = (element: HTMLElement) => ({ above: element.hasAttribute('data-more-above'), below: element.hasAttribute('data-more-below') });

describe('markMoreToRead', () => {
  it.each([
    ['at the start', 0, { above: false, below: true }],
    ['in the middle', 80, { above: true, below: true }],
    ['at the end', 200, { above: true, below: false }],
    ['at the end, by a rounded size', 198.6, { above: true, below: false }],
  ])('marks where there is more %s', (_, scrollTop, expected) => {
    const part = scrolledTo(scrollTop);
    markMoreToRead(part);
    expect(marks(part)).toEqual(expected);
  });

  it('marks the frame, and believes what is said to be below', () => {
    const [part, frame] = [scrolledTo(0), document.createElement('div')];
    markMoreToRead(part, frame, 0);
    expect(marks(frame)).toEqual({ above: false, below: false });
    expect(marks(part)).toEqual({ above: false, below: false });
  });
});
