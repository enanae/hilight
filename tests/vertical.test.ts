import { signal, type Signal } from '@preact/signals-core';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { forwardEdge, linePosition, scrollAxis } from '../src/reader/axis';
import { highlightWords, wordSpans } from '../src/reader/highlighter';
import { createReader, type Reader } from '../src/reader/reader';
import { wordOnAdjacentLine } from '../src/reader/word-stops';
import type { Book, Section } from '../src/types';
import type { Vocabulary } from '../src/vocab/vocabulary';

beforeAll(() => {
  // jsdom has no CSS.escape.
  globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS;
});

/** A stand-in scroller: jsdom does no layout, so the sizes are given and scrollLeft may go negative. */
function fakeScroller(sizes: { scrollWidth?: number; clientWidth?: number; scrollHeight?: number; clientHeight?: number }) {
  const el = document.createElement('div');
  let left = 0;
  let top = 0;
  Object.defineProperties(el, {
    scrollWidth: { configurable: true, value: sizes.scrollWidth ?? 0 },
    clientWidth: { configurable: true, value: sizes.clientWidth ?? 0 },
    scrollHeight: { configurable: true, value: sizes.scrollHeight ?? 0 },
    clientHeight: { configurable: true, value: sizes.clientHeight ?? 0 },
    scrollLeft: { configurable: true, get: () => left, set: (v: number) => (left = v) },
    scrollTop: { configurable: true, get: () => top, set: (v: number) => (top = v) },
  });
  el.scrollBy = vi.fn((options?: ScrollToOptions | number) => {
    if (typeof options !== 'object') return;
    left += options.left ?? 0;
    top += options.top ?? 0;
  }) as unknown as typeof el.scrollBy;
  return el;
}

describe('the scroll axis', () => {
  it('scrolls horizontal text downwards', () => {
    const el = fakeScroller({ scrollHeight: 1100, clientHeight: 100 });
    const axis = scrollAxis(false);
    expect(axis.range(el)).toBe(1000);
    expect(axis.screen(el)).toBe(100);
    axis.setOffset(el, 300);
    expect(el.scrollTop).toBe(300);
    expect(axis.offset(el)).toBe(300);
    axis.scrollBy(el, 60, 'smooth');
    expect(el.scrollBy).toHaveBeenCalledWith({ top: 60, behavior: 'smooth' });
  });

  it('scrolls vertical text to the left, scrollLeft running from 0 at the right edge to negative values', () => {
    const el = fakeScroller({ scrollWidth: 2100, clientWidth: 100 });
    const axis = scrollAxis(true);
    expect(axis.range(el)).toBe(2000);
    expect(axis.screen(el)).toBe(100);
    axis.setOffset(el, 500);
    expect(el.scrollLeft).toBe(-500);
    expect(axis.offset(el)).toBe(500);
    axis.scrollBy(el, 60);
    expect(el.scrollLeft).toBe(-560);
    axis.scrollBy(el, -100);
    expect(axis.offset(el)).toBe(460);
  });

  it('has no negative range or offset', () => {
    const el = fakeScroller({ scrollWidth: 50, clientWidth: 100 });
    el.scrollLeft = 3;
    expect(scrollAxis(true).range(el)).toBe(0);
    expect(scrollAxis(true).offset(el)).toBe(0);
  });

  it('orders boxes across lines: downwards, or leftwards from column to column', () => {
    const rect = new DOMRect(100, 20, 10, 40);
    expect(linePosition(rect, false)).toEqual({ line: 40, along: 105 });
    expect(linePosition(rect, true)).toEqual({ line: -105, along: 40 });
  });

  it('pages forward from the left edge in right-to-left and vertical text', () => {
    expect(forwardEdge(false, false)).toBe('right');
    expect(forwardEdge(true, false)).toBe('left');
    expect(forwardEdge(false, true)).toBe('left');
  });
});

describe('the word on the next line in vertical text', () => {
  // Two columns of two words: "a b" on the right, "c d" on the left.
  const BOXES: Record<string, DOMRect> = {
    a: new DOMRect(200, 0, 20, 20),
    b: new DOMRect(200, 30, 20, 20),
    c: new DOMRect(150, 0, 20, 20),
    d: new DOMRect(150, 30, 20, 20),
  };

  it('goes to the column on the left for the next line, keeping the place along the column', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>a b c d</p>';
    highlightWords(root, 'en', () => 0);
    const spans = wordSpans(root);
    for (const span of spans) vi.spyOn(span, 'getBoundingClientRect').mockReturnValue(BOXES[span.textContent ?? '']!);
    const word = (text: string) => spans.find((s) => s.textContent === text)!;
    const beside = (text: string, dir: 1 | -1, column = text) =>
      wordOnAdjacentLine(spans, { at: spans.indexOf(word(text)), from: 0, to: spans.length }, dir, true, 'not-known', word(column))?.textContent ?? null;
    expect(beside('b', 1)).toBe('d');
    expect(beside('d', 1)).toBeNull();
    expect(beside('d', -1)).toBe('b');
    // The place aimed at is the word the steps began at, when that is another.
    expect(beside('d', -1, 'a')).toBe('a');
    word('c').dataset.level = '2';
    expect(beside('a', 1)).toBe('d');
  });
});

describe('the reader with vertical text', () => {
  const SECTIONS = ['<p id="one">Hello world</p>', '<p>Next part</p>'];
  const book = (vertical: boolean) =>
    ({
      title: 'T',
      author: 'A',
      language: 'ja',
      vertical,
      toc: [],
      sectionCount: SECTIONS.length,
      section: async (index: number): Promise<Section> => ({ index, html: SECTIONS[index]!, css: '' }),
      textBlocks: async (index: number) => [SECTIONS[index]!.replace(/<[^>]+>/g, '')],
      resolve: () => null,
      close: () => {},
    }) satisfies Book;
  const vocabulary = {
    load: async () => {},
    level: () => 0 as const,
    levelWord: (_language: string, word: string) => word,
    saved: () => [],
    eachSaved: () => [],
    changedAt: () => undefined,
    set: async () => [],
    importRows: async () => 0,
    exportRows: () => [],
    couldNotRead: () => false,
    inMemory: () => false,
    apart: () => [],
    matchForms: async () => {},
    subscribe: () => () => {},
  } satisfies Vocabulary;

  let setting: Signal<boolean>;
  let reader: Reader;
  let scroller: HTMLElement;
  let host: HTMLElement;
  let detach: () => void;

  beforeEach(() => {
    setting = signal<boolean>(true);
    reader = createReader({ vocabulary, onDefine: () => {}, verticalFor: () => setting.value });
    scroller = fakeScroller({ scrollWidth: 1100, clientWidth: 100, scrollHeight: 2100, clientHeight: 100 });
    host = document.createElement('div');
    scroller.append(host);
    document.body.append(scroller);
    detach = reader.mount({ scroller, host });
  });
  afterEach(() => {
    detach();
    scroller.remove();
  });

  const banners = () => [...host.shadowRoot!.querySelectorAll('button')].map((b) => [b.textContent, b.dataset.arrow]);

  it('lays a vertical book out top to bottom when the setting is on', async () => {
    await reader.open(book(true), 'en');
    expect(reader.vertical.value).toBe(true);
    expect(scroller.style.writingMode).toBe('vertical-rl');
    expect(scroller.dataset.writing).toBe('vertical-rl');
    expect(host.dataset.writing).toBe('vertical-rl');
    // A book without contents has sections, not chapters.
    expect(banners()).toEqual([['Previous section', 'right'], ['Next section', 'left'], ['Go on to the next section', 'left']]);
  });

  it('leaves a horizontal book, and any book with the setting off, as it is', async () => {
    await reader.open(book(false), 'en');
    expect(reader.vertical.value).toBe(false);
    expect(scroller.style.writingMode).toBe('');
    expect(scroller.dataset.writing).toBeUndefined();
    expect(host.dataset.writing).toBeUndefined();

    setting.value = false;
    await reader.open(book(true), 'en');
    expect(reader.vertical.value).toBe(false);
    expect(scroller.style.writingMode).toBe('');
  });

  it('restores a saved position along the horizontal axis', async () => {
    await reader.open(book(true), 'en', { sectionIndex: 0, scrollFraction: 0.5 });
    expect(scroller.scrollLeft).toBe(-500);
    expect(reader.position()).toMatchObject({ sectionIndex: 0, scrollFraction: 0.5 });
  });

  it('pages forward to the left, and moves on to the next section at the left end', async () => {
    await reader.open(book(true), 'en');
    await reader.pageForward();
    expect(scroller.scrollBy).toHaveBeenCalledWith({ left: -60, behavior: 'smooth' });
    scroller.scrollLeft = -1000;
    await reader.pageForward();
    expect(reader.sectionIndex.value).toBe(1);
    expect(scroller.scrollLeft).toBe(-0);
    await reader.pageBack();
    expect(reader.sectionIndex.value).toBe(0);
    expect(scroller.scrollLeft).toBe(-1000);
  });

  it('switching the setting while reading lays the section out again at the same fraction', async () => {
    setting.value = false;
    await reader.open(book(true), 'en');
    scroller.scrollTop = 500;
    setting.value = true;
    expect(scroller.style.writingMode).toBe('vertical-rl');
    expect(scroller.scrollLeft).toBe(-250);
    setting.value = false;
    expect(scroller.style.writingMode).toBe('');
    expect(scroller.scrollTop).toBe(500);
  });

  it('switching the setting leaves a horizontal book where it is', async () => {
    setting.value = false;
    await reader.open(book(false), 'en');
    scroller.scrollTop = 700;
    // Laid out, with the first word on screen, so there is a word the switch could scroll to.
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    for (const s of wordSpans(host.shadowRoot!)) vi.spyOn(s, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 20, 30, 10));
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      setting.value = true;
      setting.value = false;
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(scroller.scrollTop).toBe(700);
    expect(scroller.style.writingMode).toBe('');
  });

  it('turns the mouse wheel into sideways scrolling', async () => {
    await reader.open(book(true), 'en');
    const wheel = new WheelEvent('wheel', { deltaY: 30, cancelable: true });
    scroller.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
    expect(scroller.scrollLeft).toBe(-30);
  });
});

describe('the way each vertical book is read (story V4)', () => {
  afterEach(() => localStorage.clear());
  const made = { title: '駅の地図', author: '山田花子', vertical: true };

  it('follows how the book was made until the reader chooses, and keeps the choice for that book', async () => {
    vi.resetModules();
    const directions = await import('../src/app/book-direction');
    expect(directions.directionOf(made)).toBe('down');
    expect(directions.directionOf({ ...made, vertical: false })).toBe('across');
    directions.chooseDirection(made, 'across');
    expect(directions.directionOf(made)).toBe('across');
    expect(directions.directionOf({ title: 'Another', author: '', vertical: true })).toBe('down');

    vi.resetModules();
    expect((await import('../src/app/book-direction')).directionOf(made)).toBe('across');
  });

  it('keeps the choices of the books chosen for last', async () => {
    vi.resetModules();
    const directions = await import('../src/app/book-direction');
    for (let i = 0; i <= directions.BOOK_DIRECTIONS_MAX; i++) directions.chooseDirection({ title: `Book ${i}`, author: '' }, 'across');
    expect(Object.keys(directions.bookDirections.value)).toHaveLength(directions.BOOK_DIRECTIONS_MAX);
    expect(directions.directionOf({ title: 'Book 0', author: '', vertical: true })).toBe('down');
  });
});
