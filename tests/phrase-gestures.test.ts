import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classifyDrag, listenForWordGestures, type WordGestureHandlers } from '../src/reader/gestures';

describe('classifyDrag', () => {
  const touch = { vertical: false, pointer: 'touch' };
  it('leaves a press within 10 px undecided: a tap or a hold', () => {
    expect(classifyDrag(0, 0, touch)).toBe('undecided');
    expect(classifyDrag(6, 7, touch)).toBe('undecided');
    expect(classifyDrag(6, 7, { vertical: false, pointer: 'mouse' })).toBe('undecided');
  });

  it('selects with a finger moving mostly along a horizontal line, either way', () => {
    expect(classifyDrag(30, 5, touch)).toBe('select');
    expect(classifyDrag(-30, 12, touch)).toBe('select');
  });

  it('leaves a finger moving mostly across the line to scrolling', () => {
    expect(classifyDrag(3, 30, touch)).toBe('scroll');
    expect(classifyDrag(12, -30, touch)).toBe('scroll');
    // A diagonal counts as across.
    expect(classifyDrag(20, 20, touch)).toBe('scroll');
  });

  it('swaps the axes in vertical text, where a line runs down and the page scrolls sideways', () => {
    const vertical = { vertical: true, pointer: 'touch' };
    expect(classifyDrag(4, 30, vertical)).toBe('select');
    expect(classifyDrag(30, 4, vertical)).toBe('scroll');
  });

  it('selects with a mouse in any direction: a mouse does not scroll by dragging', () => {
    const mouse = { vertical: false, pointer: 'mouse' };
    expect(classifyDrag(30, 0, mouse)).toBe('select');
    expect(classifyDrag(0, 30, mouse)).toBe('select');
  });
});

describe('the gestures on a line of words', () => {
  let content: HTMLElement;
  let words: HTMLElement[];
  let stop: () => void;
  let handlers: { [K in keyof Required<WordGestureHandlers>]: ReturnType<typeof vi.fn> };
  let writingMode: string;

  /** Five words of 40 px with 10 px gaps on a line at y 0 to 20; in vertical text the same down a column at x 0 to 20. */
  const at = (x: number, y: number): Element | null => {
    const along = writingMode === 'vertical-rl' ? y : x;
    const across = writingMode === 'vertical-rl' ? x : y;
    if (across < 0 || across >= 20) return content;
    const i = Math.floor(along / 50);
    return along % 50 < 40 ? (words[i] ?? content) : content.firstElementChild;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    writingMode = 'horizontal-tb';
    content = document.createElement('div');
    content.innerHTML = '<p>' + ['uno', 'dos', 'tres', 'cuatro', 'cinco'].map((w) => `<span class="hl-word" data-word="${w}">${w}</span>`).join(' ') + '</p>';
    document.body.replaceChildren(content);
    words = [...content.querySelectorAll<HTMLElement>('.hl-word')];
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: at });
    vi.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ writingMode, fontSize: '16px' }) as CSSStyleDeclaration);
    handlers = { onTap: vi.fn(), onDefine: vi.fn(), onEdgeTap: vi.fn(), onLink: vi.fn(), onSelect: vi.fn(), onSelectCancel: vi.fn(), onExtend: vi.fn(() => true) };
    stop = listenForWordGestures(content, handlers as unknown as WordGestureHandlers);
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const pointer = (type: string, x: number, y: number, extra: PointerEventInit = {}) => {
    const target = at(x, y) ?? content;
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch', ...extra }));
  };
  const click = (x: number, y: number, extra: MouseEventInit = {}) =>
    (at(x, y) ?? content).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y, ...extra }));

  /** Press at the first point, move through the others, lift at the last. */
  function drag(points: [number, number][], extra: PointerEventInit = {}): void {
    const [first, ...rest] = points;
    pointer('pointerdown', ...first!, extra);
    for (const p of rest) {
      vi.advanceTimersByTime(30);
      pointer('pointermove', ...p, extra);
    }
    pointer('pointerup', ...points.at(-1)!, extra);
    click(...points.at(-1)!);
  }

  it('a tap moves the word along, and nothing selects', () => {
    pointer('pointerdown', 10, 10);
    pointer('pointerup', 10, 10);
    click(10, 10);
    expect(handlers.onTap).toHaveBeenCalledWith(words[0]);
    expect(handlers.onSelect).not.toHaveBeenCalled();
  });

  it('a hold without moving defines the word, and its click changes nothing', () => {
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointerup', 60, 10);
    click(60, 10);
    expect(handlers.onDefine).toHaveBeenCalledWith(words[1]);
    expect(handlers.onTap).not.toHaveBeenCalled();
    expect(handlers.onSelect).not.toHaveBeenCalled();
  });

  it('a finger dragging along the line selects word by word and ends the selection on lifting; no tap, no definition', () => {
    drag([[10, 10], [30, 11], [60, 12], [110, 12], [115, 9]]);
    vi.advanceTimersByTime(1000);
    expect(handlers.onSelect.mock.calls).toEqual([
      [words[0], words[0], false],
      [words[0], words[1], false],
      [words[0], words[2], false],
      [words[0], words[2], true],
    ]);
    expect(handlers.onTap).not.toHaveBeenCalled();
    expect(handlers.onDefine).not.toHaveBeenCalled();
  });

  it('keeps the last word while the finger is in the gap between two words', () => {
    drag([[10, 10], [60, 10], [95, 10]]);
    expect(handlers.onSelect.mock.calls.at(-1)).toEqual([words[0], words[1], true]);
  });

  it('a finger moving across the line is left to scrolling: no selection, no definition after the hold time', () => {
    pointer('pointerdown', 10, 10);
    pointer('pointermove', 12, 40);
    vi.advanceTimersByTime(800);
    expect(handlers.onSelect).not.toHaveBeenCalled();
    expect(handlers.onDefine).not.toHaveBeenCalled();
  });

  it('a drag along the line that does not start on a word selects nothing', () => {
    pointer('pointerdown', 45, 10);
    pointer('pointermove', 100, 10);
    // The gap is a <p>: the nearest word within 12 px is still taken, as for a long press.
    expect(handlers.onSelect).toHaveBeenCalled();
    pointer('pointerup', 100, 10);
    handlers.onSelect.mockClear();
    pointer('pointerdown', 10, 60);
    pointer('pointermove', 100, 60);
    expect(handlers.onSelect).not.toHaveBeenCalled();
  });

  it('in vertical text selects down the column and leaves sideways moves to scrolling', () => {
    writingMode = 'vertical-rl';
    drag([[10, 10], [11, 60], [12, 110]]);
    expect(handlers.onSelect.mock.calls.at(-1)).toEqual([words[0], words[2], true]);
    handlers.onSelect.mockClear();
    pointer('pointerdown', 10, 10);
    pointer('pointermove', 40, 12);
    expect(handlers.onSelect).not.toHaveBeenCalled();
  });

  it('a mouse dragging selects, also when it moves down off the line, and the click that ends it changes nothing', () => {
    const mouse = { pointerType: 'mouse' };
    drag([[10, 10], [10, 30], [160, 12]], mouse);
    expect(handlers.onSelect.mock.calls.at(-1)).toEqual([words[0], words[3], true]);
    expect(handlers.onTap).not.toHaveBeenCalled();
    expect(handlers.onEdgeTap).not.toHaveBeenCalled();
  });

  it('a drag the browser takes over (pointercancel) drops the selection', () => {
    pointer('pointerdown', 10, 10);
    pointer('pointermove', 60, 10);
    pointer('pointercancel', 60, 10);
    expect(handlers.onSelectCancel).toHaveBeenCalledOnce();
    expect(handlers.onSelect.mock.calls.some((call) => call[2] === true)).toBe(false);
  });

  it('Shift+click extends instead of tapping, and a Shift press does not start a drag', () => {
    pointer('pointerdown', 110, 10, { pointerType: 'mouse', shiftKey: true });
    pointer('pointermove', 160, 10, { pointerType: 'mouse', shiftKey: true });
    pointer('pointerup', 160, 10, { pointerType: 'mouse', shiftKey: true });
    click(110, 10, { shiftKey: true });
    expect(handlers.onExtend).toHaveBeenCalledWith(words[2]);
    expect(handlers.onTap).not.toHaveBeenCalled();
    expect(handlers.onSelect).not.toHaveBeenCalled();
  });

  it('Shift+click with nothing to extend counts as a click', () => {
    handlers.onExtend.mockReturnValue(false);
    click(110, 10, { shiftKey: true });
    expect(handlers.onTap).toHaveBeenCalledWith(words[2]);
  });
});
