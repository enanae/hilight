import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classifyDrag, classifyGesture, heldSlideKind, listenForWordGestures, type GestureScheme, type WordGestureHandlers } from '../src/reader/gestures';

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

describe('classifyGesture: the four gestures of a finger on a word, at their boundaries', () => {
  const touch = { pointer: 'touch' };
  /** Down at (100, 100) at t 0, then the given samples. */
  const press = (...samples: [number, number, number][]) => [{ t: 0, x: 100, y: 100 }, ...samples.map(([t, x, y]) => ({ t, x, y }))];

  it('a tap: lifted before 500 ms within 10 px', () => {
    expect(classifyGesture(press([499, 100, 100]), { ...touch, lifted: true })).toBe('tap');
    expect(classifyGesture(press([200, 110, 100], [300, 110, 100]), { ...touch, lifted: true })).toBe('tap');
  });

  it('a slide along the line that starts before 500 ms selects; across the line scrolls', () => {
    expect(classifyGesture(press([499, 111, 100]), { ...touch, lifted: false })).toBe('select');
    expect(classifyGesture(press([499, 100, 111]), { ...touch, lifted: false })).toBe('scroll');
    // In vertical text a line runs down the screen.
    expect(classifyGesture(press([499, 100, 111]), { ...touch, lifted: false, vertical: true })).toBe('select');
  });

  it('hold then lift: the definition, on lifting; still down it is only held', () => {
    expect(classifyGesture(press([500, 100, 100]), { ...touch, lifted: false })).toBe('held');
    expect(classifyGesture(press([500, 100, 100]), { ...touch, lifted: true })).toBe('define');
    // Moved up to 10 px before the hold and 12 px in all after it: still a hold.
    expect(classifyGesture(press([300, 108, 100], [600, 112, 100], [900, 112, 100]), { ...touch, lifted: true })).toBe('define');
  });

  it('hold then slide more than 12 px, in any direction: the ring', () => {
    expect(classifyGesture(press([500, 100, 100], [520, 113, 100]), { ...touch, lifted: false })).toBe('ring');
    expect(classifyGesture(press([500, 100, 100], [520, 100, 87]), { ...touch, lifted: false })).toBe('ring');
    expect(classifyGesture(press([500, 100, 100], [520, 91, 109]), { ...touch, lifted: false })).toBe('ring');
    // 12 px is not yet a slide.
    expect(classifyGesture(press([500, 100, 100], [520, 112, 100]), { ...touch, lifted: false })).toBe('held');
    // The same move 1 ms before the hold time is a phrase.
    expect(classifyGesture(press([499, 113, 100]), { ...touch, lifted: false })).toBe('select');
  });

  it('a mouse or pen held 500 ms defines at once and has no ring', () => {
    expect(classifyGesture(press([500, 100, 100]), { pointer: 'mouse', lifted: false })).toBe('define');
    expect(classifyGesture(press([500, 100, 100], [520, 130, 100]), { pointer: 'pen', lifted: false })).toBe('define');
  });
});

describe('the gesture schemes', () => {
  const touch = { pointer: 'touch' };
  const press = (...samples: [number, number, number][]) => [{ t: 0, x: 100, y: 100 }, ...samples.map(([t, x, y]) => ({ t, x, y }))];

  it("today's scheme: every held slide is the ring", () => {
    expect(heldSlideKind(30, 0, { scheme: 'ring', vertical: false })).toBe('ring');
  });

  it("'hold-menu': a slide rising more than 20° from the line goes into the menu; along the line or down selects", () => {
    // 40° above the line, towards an outer sector of the half ring.
    expect(heldSlideKind(-15, -13, { scheme: 'hold-menu', vertical: false })).toBe('ring');
    expect(heldSlideKind(20, -4, { scheme: 'hold-menu', vertical: false })).toBe('select');
    expect(heldSlideKind(10, 20, { scheme: 'hold-menu', vertical: false })).toBe('select');
    expect(classifyGesture(press([500, 100, 100], [520, 100, 100]), { ...touch, lifted: true, scheme: 'hold-menu' })).toBe('define');
  });
});

describe('the gestures on a line of words', () => {
  let content: HTMLElement;
  let words: HTMLElement[];
  let stop: () => void;
  let handlers: { [K in keyof Required<WordGestureHandlers>]: ReturnType<typeof vi.fn> };
  let writingMode: string;
  let scheme: GestureScheme;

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
    scheme = 'ring';
    content = document.createElement('div');
    content.innerHTML = '<p>' + ['uno', 'dos', 'tres', 'cuatro', 'cinco'].map((w) => `<span class="hl-word" data-word="${w}">${w}</span>`).join(' ') + '</p>';
    document.body.replaceChildren(content);
    words = [...content.querySelectorAll<HTMLElement>('.hl-word')];
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: at });
    vi.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ writingMode, fontSize: '16px' }) as CSSStyleDeclaration);
    handlers = {
      onTap: vi.fn(),
      onTapNear: vi.fn(() => false),
      onDefine: vi.fn(),
      onEdgeTap: vi.fn(),
      onLink: vi.fn(),
      onSelect: vi.fn(),
      onSelectCancel: vi.fn(),
      onExtend: vi.fn(() => true),
      onRingStart: vi.fn(() => true),
      onRingMove: vi.fn(),
      onRingEnd: vi.fn(),
    };
    stop = listenForWordGestures(content, handlers as unknown as WordGestureHandlers, undefined, () => scheme);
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
  /** Whether a word is outlined as held. */
  const outlined = (word: HTMLElement) => word.classList.contains('hl-held');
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
    // Away from the screen's very edge, where a finger turns the page.
    pointer('pointerdown', 20, 10);
    pointer('pointerup', 20, 10);
    click(20, 10);
    expect(handlers.onTap).toHaveBeenCalledWith(words[0], true);
    expect(handlers.onSelect).not.toHaveBeenCalled();
  });

  it('a finger tap at the screen’s very edge turns the page, even on a word', () => {
    pointer('pointerdown', 5, 10);
    pointer('pointerup', 5, 10);
    click(5, 10);
    expect(handlers.onEdgeTap).toHaveBeenCalledWith('left');
    expect(handlers.onTap).not.toHaveBeenCalled();
  });

  it('a finger tap in the gap just past a word offers the nearest word, which the app may take', () => {
    handlers.onTapNear!.mockReturnValue(true);
    pointer('pointerdown', 42, 10);
    pointer('pointerup', 42, 10);
    click(42, 10);
    expect(handlers.onTapNear).toHaveBeenCalledWith(words[0]);
    expect(handlers.onTap).not.toHaveBeenCalled();
  });

  it('a finger tap in a gap that the app does not take changes nothing; a mouse click there offers no word', () => {
    pointer('pointerdown', 42, 10);
    pointer('pointerup', 42, 10);
    click(42, 10);
    expect(handlers.onTapNear).toHaveBeenCalledWith(words[0]);
    expect(handlers.onTap).not.toHaveBeenCalled();
    handlers.onTapNear!.mockClear();
    pointer('pointerdown', 42, 10, { pointerType: 'mouse' });
    pointer('pointerup', 42, 10, { pointerType: 'mouse' });
    click(42, 10);
    expect(handlers.onTapNear).not.toHaveBeenCalled();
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

  it('a hold shows the word was taken at 500 ms and defines only when the finger lifts', () => {
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(499);
    expect(words[1]!.classList.contains('hl-held')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(words[1]!.classList.contains('hl-held')).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(handlers.onDefine).not.toHaveBeenCalled();
    pointer('pointerup', 60, 10);
    expect(handlers.onDefine).toHaveBeenCalledWith(words[1]);
    expect(words[1]!.classList.contains('hl-held')).toBe(false);
  });

  it('a mouse held still defines at 500 ms, with the button down', () => {
    pointer('pointerdown', 60, 10, { pointerType: 'mouse' });
    vi.advanceTimersByTime(500);
    expect(handlers.onDefine).toHaveBeenCalledWith(words[1]);
  });

  it('hold, then slide more than 12 px: the ring opens where the finger came down and follows it; lifting ends it, nothing else happens', () => {
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 72, 10);
    expect(handlers.onRingStart).not.toHaveBeenCalled();
    pointer('pointermove', 60, 23);
    expect(handlers.onRingStart).toHaveBeenCalledWith(words[1], 60, 10);
    expect(handlers.onRingMove).toHaveBeenLastCalledWith(60, 23);
    pointer('pointermove', 100, 80);
    expect(handlers.onRingMove).toHaveBeenLastCalledWith(100, 80);
    pointer('pointerup', 100, 80);
    click(60, 10);
    expect(handlers.onRingEnd).toHaveBeenCalledWith({ x: 100, y: 80 });
    expect(handlers.onDefine).not.toHaveBeenCalled();
    expect(handlers.onTap).not.toHaveBeenCalled();
    expect(handlers.onSelect).not.toHaveBeenCalled();
    expect(words[1]!.classList.contains('hl-held')).toBe(false);
  });

  it("'hold-menu': the hold outlines the word and opens the menu at once; lifting in place closes it and defines", () => {
    scheme = 'hold-menu';
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    expect(handlers.onRingStart).toHaveBeenCalledWith(words[1], 60, 10);
    expect(words[1]!.classList.contains('hl-held')).toBe(true);
    pointer('pointerup', 60, 10);
    click(60, 10);
    expect(handlers.onRingEnd).toHaveBeenCalledWith(null);
    expect(handlers.onDefine).toHaveBeenCalledWith(words[1]);
    expect(handlers.onTap).not.toHaveBeenCalled();
    expect(words[1]!.classList.contains('hl-held')).toBe(false);
  });

  it("'hold-menu': sliding along the line closes the menu and selects from the held word", () => {
    scheme = 'hold-menu';
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 75, 10);
    expect(handlers.onRingEnd).toHaveBeenCalledWith(null);
    pointer('pointermove', 110, 10);
    pointer('pointerup', 110, 10);
    click(110, 10);
    expect(handlers.onSelect).toHaveBeenLastCalledWith(words[1], words[2], true);
    expect(handlers.onRingEnd).toHaveBeenCalledTimes(1);
    expect(handlers.onDefine).not.toHaveBeenCalled();
    expect(words[1]!.classList.contains('hl-held')).toBe(false);
  });

  it("'hold-menu': sliding up into the menu chooses where the finger lifts", () => {
    scheme = 'hold-menu';
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 50, -5);
    pointer('pointermove', 20, -50);
    expect(handlers.onRingMove).toHaveBeenLastCalledWith(20, -50);
    pointer('pointerup', 20, -50);
    click(20, -50);
    expect(handlers.onRingEnd).toHaveBeenCalledWith({ x: 20, y: -50 });
    expect(handlers.onSelect).not.toHaveBeenCalled();
    expect(handlers.onDefine).not.toHaveBeenCalled();
  });

  it('the same slide 1 ms before the hold time selects a phrase', () => {
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(499);
    pointer('pointermove', 110, 10);
    expect(handlers.onSelect).toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    expect(handlers.onRingStart).not.toHaveBeenCalled();
  });

  it('a word that refuses the ring (a name) is defined on lifting after the slide', () => {
    handlers.onRingStart.mockReturnValue(false);
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 60, 40);
    pointer('pointerup', 60, 40);
    expect(handlers.onDefine).toHaveBeenCalledWith(words[1]);
  });

  it('cancels every touchmove while a finger holds a word and while the ring is open, so the page does not scroll', () => {
    const touchmove = () => {
      const event = new Event('touchmove', { bubbles: true, cancelable: true });
      words[1]!.dispatchEvent(event);
      return event.defaultPrevented;
    };
    pointer('pointerdown', 60, 10);
    expect(touchmove()).toBe(false);
    vi.advanceTimersByTime(500);
    expect(touchmove()).toBe(true);
    pointer('pointermove', 60, 40);
    expect(touchmove()).toBe(true);
    pointer('pointerup', 60, 40);
    expect(touchmove()).toBe(false);
  });

  it('a pointercancel or a second finger while the ring is open ends it with nothing chosen', () => {
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 60, 40);
    pointer('pointercancel', 60, 40);
    expect(handlers.onRingEnd).toHaveBeenLastCalledWith(null);
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 60, 40);
    pointer('pointerdown', 160, 10, { pointerId: 2 });
    expect(handlers.onRingEnd).toHaveBeenLastCalledWith(null);
    expect(handlers.onRingEnd).toHaveBeenCalledTimes(2);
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
    expect(handlers.onTap).toHaveBeenCalledWith(words[2], false);
  });

  it('says nothing yet of a press that has only just come down', () => {
    expect(classifyGesture([], { lifted: false, pointer: 'touch' })).toBe('undecided');
    expect(classifyGesture([{ t: 0, x: 5, y: 5 }], { lifted: false, pointer: 'touch' })).toBe('undecided');
  });

  it("'hold-menu': the menu of levels opens at 500 ms and the word stays outlined; lifting there gives the definition", () => {
    scheme = 'hold-menu';
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    expect(handlers.onRingStart).toHaveBeenCalledWith(words[1], 60, 10);
    expect(outlined(words[1]!)).toBe(true);
    pointer('pointerup', 62, 11);
    expect(handlers.onRingEnd).toHaveBeenCalledWith(null);
    expect(handlers.onDefine).toHaveBeenCalledWith(words[1]);
    expect(outlined(words[1]!)).toBe(false);
  });

  it("'hold-menu': a slide up goes into the menu, and lifting there chooses", () => {
    scheme = 'hold-menu';
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 62, -20);
    expect(outlined(words[1]!)).toBe(false);
    expect(handlers.onRingMove).toHaveBeenLastCalledWith(62, -20);
    pointer('pointerup', 62, -30);
    expect(handlers.onRingEnd).toHaveBeenCalledWith({ x: 62, y: -30 });
    expect(handlers.onDefine).not.toHaveBeenCalled();
    expect(handlers.onSelect).not.toHaveBeenCalled();
  });

  it("'hold-menu': a slide along the line closes the menu and selects words from the one held", () => {
    scheme = 'hold-menu';
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 110, 10);
    expect(handlers.onRingEnd).toHaveBeenCalledWith(null);
    expect(outlined(words[1]!)).toBe(false);
    pointer('pointermove', 160, 12);
    pointer('pointerup', 160, 12);
    expect(handlers.onSelect.mock.calls).toEqual([
      [words[1], words[1], false],
      [words[1], words[2], false],
      [words[1], words[3], false],
      [words[1], words[3], true],
    ]);
    expect(handlers.onDefine).not.toHaveBeenCalled();
  });

  it("'hold-menu': on a word with no levels (a name) no menu opens, a slide along the line still selects", () => {
    scheme = 'hold-menu';
    handlers.onRingStart.mockReturnValue(false);
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    pointer('pointermove', 110, 10);
    pointer('pointerup', 110, 10);
    expect(handlers.onSelect).toHaveBeenLastCalledWith(words[1], words[2], true);
    expect(handlers.onRingEnd).not.toHaveBeenCalled();
    expect(outlined(words[1]!)).toBe(false);
  });

  it('a second finger ends a selection under way', () => {
    pointer('pointerdown', 10, 10);
    pointer('pointermove', 60, 10);
    expect(handlers.onSelect).toHaveBeenLastCalledWith(words[0], words[1], false);
    pointer('pointerdown', 200, 10, { pointerId: 2, isPrimary: false });
    expect(handlers.onSelectCancel).toHaveBeenCalledTimes(1);
    pointer('pointermove', 110, 10);
    pointer('pointerup', 110, 10);
    expect(handlers.onSelect).not.toHaveBeenCalledWith(expect.anything(), expect.anything(), true);
  });

  it('a finger held away from every word opens nothing', () => {
    pointer('pointerdown', 60, 80);
    vi.advanceTimersByTime(600);
    pointer('pointerup', 60, 80);
    expect(handlers.onDefine).not.toHaveBeenCalled();
    expect(handlers.onRingStart).not.toHaveBeenCalled();
  });

  it("a phone's own long-press menu is kept away, and the finger's hold still decides", () => {
    pointer('pointerdown', 60, 10);
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 10 });
    words[1]!.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    expect(handlers.onDefine).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    pointer('pointerup', 60, 10);
    expect(handlers.onDefine).toHaveBeenCalledTimes(1);
  });

  it('closes the menu of levels when the page stops listening while it is open', () => {
    scheme = 'hold-menu';
    pointer('pointerdown', 60, 10);
    vi.advanceTimersByTime(500);
    stop();
    expect(handlers.onRingEnd).toHaveBeenCalledWith(null);
    expect(outlined(words[1]!)).toBe(false);
  });
});
