// Taps at the screen's edge beside HiLight's own boxes in the text (src/reader/gestures.ts, listenForPageGestures): the
// end of a chapter, the line under a heading. They turn the page as a tap beside the text does.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForPageGestures, type WordGestureHandlers } from '../src/reader/gestures';

const WIDTH = 400;

let content: HTMLElement;
let box: ShadowRoot;
let row: HTMLElement;
let handlers: { [K in 'onTap' | 'onDefine' | 'onEdgeTap' | 'onLink']: ReturnType<typeof vi.fn> };
let stop: () => void;

/** The text with one of HiLight's boxes in it, and the row after the text, 400 px wide in a window of 400 px. */
beforeEach(() => {
  document.body.innerHTML = '<div><div class="text"><p>texto</p><div class="hl-app-text"></div></div><div class="row">Next chapter <button>Go on</button></div></div>';
  content = document.querySelector<HTMLElement>('.text')!;
  row = document.querySelector<HTMLElement>('.row')!;
  const host = document.querySelector('.hl-app-text')!;
  // As section-view.ts makes its boxes: their presses are kept from the word gestures.
  host.addEventListener('click', (event) => event.stopPropagation());
  box = host.attachShadow({ mode: 'open' });
  box.innerHTML = '<p>End of the chapter</p><button><span>Contents</span></button>';
  vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, WIDTH, 600));
  vi.stubGlobal('innerWidth', WIDTH);
  handlers = { onTap: vi.fn(), onDefine: vi.fn(), onEdgeTap: vi.fn(), onLink: vi.fn() };
  stop = listenForPageGestures(content, handlers as unknown as WordGestureHandlers);
});

afterEach(() => {
  stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function tap(target: Element, clientX: number): void {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, clientX, clientY: 300 }));
}

describe("a tap beside one of HiLight's own boxes", () => {
  it("turns the page at the screen's edges, in the box and in the rows around the text", () => {
    const line = box.querySelector('p')!;
    tap(line, 20);
    tap(line, WIDTH - 20);
    tap(row, 20);
    expect(handlers.onEdgeTap.mock.calls).toEqual([['left'], ['right'], ['left']]);
  });

  it('does nothing in the middle', () => {
    tap(box.querySelector('p')!, WIDTH / 2);
    tap(row, WIDTH / 2);
    expect(handlers.onEdgeTap).not.toHaveBeenCalled();
  });

  it('leaves the buttons in the box and the rows to do their own work, also at the edge', () => {
    tap(row.querySelector('button')!, 20);
    tap(box.querySelector('button span')!, 20);
    expect(handlers.onEdgeTap).not.toHaveBeenCalled();
  });

  it('does not turn the page in vertical text, whose boxes stand among the columns', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ writingMode: 'vertical-rl', fontSize: '16px' } as CSSStyleDeclaration);
    tap(row, 20);
    expect(handlers.onEdgeTap).not.toHaveBeenCalled();
  });

  it('is no longer heard once the page stops listening', () => {
    stop();
    tap(row, 20);
    expect(handlers.onEdgeTap).not.toHaveBeenCalled();
  });
});
