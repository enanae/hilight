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

describe('a long press or right-click between words', () => {
  let onDefine: ReturnType<typeof vi.fn<(span: HTMLElement) => void>>;
  let onTap: ReturnType<typeof vi.fn<(span: HTMLElement, finger: boolean) => void>>;
  let p: HTMLElement;
  let first: HTMLElement;
  let second: HTMLElement;

  beforeEach(() => {
    stop();
    onDefine = vi.fn();
    onTap = vi.fn();
    stop = listenForWordGestures(content, { onTap, onDefine, onEdgeTap, onLink: vi.fn() });
    p = content.querySelector('p')!;
    [first, second] = [...p.querySelectorAll<HTMLElement>('span')] as [HTMLElement, HTMLElement];
    // The second word covers x 0 to 55, the gap 55 to 60, the first word 60 to 99, all at y 0 to 20.
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: (x: number, y: number) => (y < 0 || y >= 20 ? content : x < 55 ? second : x < 60 ? p : x < 99 ? first : p),
    });
  });

  afterEach(() => {
    delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
  });

  function rightClick(target: Element, clientX: number, clientY: number): void {
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2, clientX, clientY }));
    target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY }));
  }

  it('defines the nearest word on that line, saying it was a right-click', () => {
    rightClick(p, 58, 10);
    expect(onDefine).toHaveBeenCalledWith(first, true);
    rightClick(p, 56, 10);
    expect(onDefine).toHaveBeenLastCalledWith(second, true);
  });

  it('defines the nearest word after a long press in the gap, and swallows the click that ends it', () => {
    vi.useFakeTimers();
    p.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 57, clientY: 10 }));
    vi.advanceTimersByTime(600);
    vi.useRealTimers();
    expect(onDefine).toHaveBeenCalledWith(second);
    tap(p, 57, 10);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('defines the word now at the place a finger held, when the words were split anew before it lifted', () => {
    vi.useFakeTimers();
    first.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'touch', pointerId: 7, clientX: 70, clientY: 10 }));
    vi.advanceTimersByTime(600);
    vi.useRealTimers();
    expect(onDefine).not.toHaveBeenCalled();
    // A language pack finishes splitting the book: the word spans are replaced while the finger is still down.
    const again = document.createElement('span');
    again.className = 'hl-word';
    again.textContent = first.textContent;
    first.replaceWith(again);
    const point = (document as unknown as { elementFromPoint: (x: number, y: number) => Element }).elementFromPoint;
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: (x: number, y: number) => (point(x, y) === first ? again : point(x, y)) });
    content.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerType: 'touch', pointerId: 7, clientX: 70, clientY: 10 }));
    expect(onDefine).toHaveBeenCalledTimes(1);
    expect(onDefine.mock.calls[0]![0]).toBe(again);
  });

  it('does nothing farther than 12 px from any word, and a tap in the gap changes no word', () => {
    rightClick(content, 50, 40);
    expect(onDefine).not.toHaveBeenCalled();
    tap(p, 57, 10);
    expect(onTap).not.toHaveBeenCalled();
  });

  // The browser moves a finger tap's click onto a word near the finger; the pointerdown stays where the finger was.
  function fingerTap(clickTarget: Element, x: number, y: number): void {
    p.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'touch', clientX: x, clientY: y }));
    tap(clickTarget, x, y);
  }

  it('counts a finger tap for a word only when the finger came down on it or within 3 px of it alone', () => {
    // In the middle of the 5 px gap, within 3 px of both words: neither changes.
    fingerTap(second, 57, 10);
    expect(onTap).not.toHaveBeenCalled();
    // Below the line, 6 px from the word.
    fingerTap(second, 30, 26);
    expect(onTap).not.toHaveBeenCalled();
    // On the word, and 1.5 px past its end with the other word 3.5 px away.
    fingerTap(second, 30, 10);
    fingerTap(second, 56.5, 10);
    expect(onTap.mock.calls).toEqual([[second, true], [second, true]]);
  });

  it('lets a finger that comes down while the page still glides after a flick stop it, without changing the word', () => {
    // A scroll the app makes is not a glide.
    document.body.dispatchEvent(new Event('scroll'));
    fingerTap(second, 30, 10);
    expect(onTap).toHaveBeenCalledTimes(1);
    onTap.mockClear();
    // A finger's pan, taken by the browser, and the page moving on after it.
    p.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerType: 'touch' }));
    document.body.dispatchEvent(new Event('scroll'));
    fingerTap(second, 30, 10);
    expect(onTap).not.toHaveBeenCalled();
    // The next tap, once the glide has stopped, counts.
    fingerTap(second, 30, 10);
    expect(onTap).toHaveBeenCalledWith(second, true);
  });

  it('leaves mouse clicks as they are', () => {
    p.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse', clientX: 57, clientY: 10 }));
    tap(second, 57, 10);
    expect(onTap).toHaveBeenCalledWith(second, false);
  });
});

describe('edge taps in vertical text', () => {
  beforeEach(() => {
    stop();
    // The text runs several screens wide; the scroller shows x 0 to 100 of it.
    content.style.writingMode = 'vertical-rl';
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(-300, 0, 400, 200));
    stop = listenForWordGestures(content, { onTap: vi.fn(), onDefine: vi.fn(), onEdgeTap, onLink: vi.fn() }, () => new DOMRect(0, 0, 100, 200));
  });

  it('are measured on the visible part, and in the outer 8 % page beside text too', () => {
    const p = content.querySelector('p')!;
    // Away from text, 5 % from the left of the screen (76 % of the text's width).
    tap(p, 5, 100);
    // Beside the word at x 0 to 55, 3 % from the left; and the same beside the last line on the right.
    tap(p, 3, 25);
    tap(p, 98, 55);
    expect(onEdgeTap.mock.calls).toEqual([['left'], ['left'], ['right']]);
  });

  it('do not page beside text farther in than 8 %', () => {
    tap(content.querySelector('p')!, 12, 25);
    expect(onEdgeTap).not.toHaveBeenCalled();
  });
});

describe('a click on a word inside a link', () => {
  it('opens the word in a heading that links back to the contents, and follows a link elsewhere (first-page check, 14 Dec)', () => {
    stop();
    const onTap = vi.fn();
    const onLink = vi.fn();
    content.innerHTML =
      '<h2><a href="book.xhtml#table"><span class="hl-word">TROIS</span> <span class="hl-word">OURS</span></a></h2><p><a href="#note1"><span class="hl-word">voir</span></a> <a href="#note2">[1]</a></p>';
    stop = listenForWordGestures(content, { onTap, onDefine: vi.fn(), onEdgeTap, onLink });
    const heading = content.querySelector('h2 .hl-word')!;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
    heading.dispatchEvent(click);
    expect(onTap).toHaveBeenCalledWith(heading, false);
    expect(onLink).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(true);
    content.querySelector('p .hl-word')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(onLink).toHaveBeenCalledWith('#note1');
    content.querySelector('a[href="#note2"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(onLink).toHaveBeenLastCalledWith('#note2');
  });
});

describe('a hold on a page too busy to count it in time', () => {
  const onDefine = vi.fn();
  const onTap = vi.fn();
  let word: HTMLElement;

  beforeEach(() => {
    stop();
    onDefine.mockReset();
    onTap.mockReset();
    stop = listenForWordGestures(content, { onTap, onDefine, onEdgeTap, onLink: vi.fn() });
    word = content.querySelector<HTMLElement>('span')!;
  });

  /** Both events reach the page at once, each with the time it really happened. */
  function pressFor(ms: number, pointerType: string): void {
    for (const [type, at] of [['pointerdown', 1000], ['pointerup', 1000 + ms]] as const) {
      const event = new PointerEvent(type, { bubbles: true, button: 0, pointerType, pointerId: 3, clientX: 70, clientY: 10 });
      Object.defineProperty(event, 'timeStamp', { value: at });
      word.dispatchEvent(event);
    }
    tap(word, 70, 10);
  }

  it.each(['mouse', 'touch'])('shows the definition after 550 ms and leaves the level as it was (%s)', (pointer) => {
    pressFor(550, pointer);
    expect(onDefine).toHaveBeenCalledExactlyOnceWith(word);
    expect(onTap).not.toHaveBeenCalled();
  });

  it.each(['mouse', 'touch'])('is still a tap after 450 ms (%s)', (pointer) => {
    pressFor(450, pointer);
    expect(onDefine).not.toHaveBeenCalled();
    expect(onTap).toHaveBeenCalledOnce();
  });
});
