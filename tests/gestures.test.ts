import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForWordGestures } from '../src/reader/gestures';

// jsdom lays nothing out: each node gets the boxes given here.
const boxes = new Map<Node, DOMRect[]>();
const rangeRects = function (this: Range) {
  return boxes.get(this.startContainer) ?? [];
};

let content: HTMLElement;
let stop: () => void;
const onEdgeTap = vi.fn();

beforeEach(() => {
  boxes.clear();
  onEdgeTap.mockReset();
  (Range.prototype as unknown as { getClientRects: unknown }).getClientRects = rangeRects;
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    return (boxes.get(this) ?? []) as unknown as DOMRectList;
  });
  // One line of Arabic running to the right edge, and a short last line ending at x = 60.
  content = document.createElement('div');
  content.innerHTML = '<p><span class="hl-word">يعمل</span> <span class="hl-word">كان</span><br>ولد</p>';
  document.body.replaceChildren(content);
  vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 200));
  const p = content.querySelector('p')!;
  const [first, second] = p.querySelectorAll('span');
  boxes.set(first!, [new DOMRect(60, 0, 39, 20)]);
  boxes.set(p.childNodes[1]!, [new DOMRect(55, 0, 5, 20)]);
  boxes.set(second!, [new DOMRect(0, 0, 55, 20)]);
  boxes.set(p.lastChild!, [new DOMRect(60, 30, 40, 20)]);
  stop = listenForWordGestures(content, { onTap: vi.fn(), onDefine: vi.fn(), onEdgeTap, onLink: vi.fn() });
});

afterEach(() => {
  stop();
  vi.restoreAllMocks();
  delete (Range.prototype as unknown as { getClientRects?: unknown }).getClientRects;
});

function tap(target: Element, clientX: number, clientY: number): void {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY }));
}

describe('edge taps', () => {
  it('do not turn the page when they land in a line of text, between words or just past one', () => {
    const p = content.querySelector('p')!;
    tap(p, 5, 10);
    tap(p, 97, 10);
    tap(p, 95, 40);
    expect(onEdgeTap).not.toHaveBeenCalled();
  });

  it('turn the page in the margin beside a short line, below the text, and outside the blocks', () => {
    const p = content.querySelector('p')!;
    tap(p, 3, 40);
    tap(p, 5, 100);
    tap(content, 95, 150);
    expect(onEdgeTap.mock.calls).toEqual([['left'], ['left'], ['right']]);
  });
});
