// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInkReader } from '../src/reader/column-ink';

/** A phone's page 300 px wide at the start of vertical text, whose paragraphs are each one column 20 px wide in 40 px. */
const SCREEN = 300;
const PARAGRAPH = 40;

const rect = (right: number, width: number) => new DOMRect(right - width, 0, width, 400);

describe('the ink of vertical text (column-ink.ts)', () => {
  let widths: number[];
  let read: string[];
  let scroller: HTMLElement;
  let text: HTMLElement;

  const rightOf = (i: number) => SCREEN - widths.slice(0, i).reduce((sum, width) => sum + width, 0);

  beforeEach(() => {
    vi.stubGlobal('DOMRect', class { constructor(public x: number, public y: number, public width: number, public height: number) {} get left() { return this.x; } get right() { return this.x + this.width; } });
    widths = Array.from({ length: 50 }, () => PARAGRAPH);
    read = [];
    scroller = document.createElement('div');
    text = document.createElement('div');
    text.innerHTML = widths.map((_, i) => `<p id="${i}">段${i}</p>`).join('');
    scroller.append(text);
    document.body.append(scroller);
    scroller.getBoundingClientRect = () => rect(SCREEN, SCREEN) as DOMRect;
    text.querySelectorAll('p').forEach((p, i) => (p.getBoundingClientRect = () => rect(rightOf(i), widths[i]!) as DOMRect));
    Range.prototype.getClientRects = function (this: Range) {
      const p = (this.startContainer.parentElement ?? this.startContainer) as HTMLElement;
      read.push(p.id);
      return [rect(rightOf(Number(p.id)) - 10, 20)] as unknown as DOMRectList;
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
    Reflect.deleteProperty(Range.prototype, 'getClientRects');
  });

  it('is read from every paragraph once, and then only from those near the screen', () => {
    const reader = createInkReader(scroller);
    const first = reader.inkOf(scroller);
    expect(first).toHaveLength(50);
    expect(first[2]).toEqual({ from: 90, to: 110 });
    expect(read).toHaveLength(50);
    read = [];
    expect(reader.inkOf(scroller)).toEqual(first);
    expect(read).toContain('0');
    expect(read).not.toContain('20');
  });

  it('is read again from a far paragraph that has changed size, and moves with the paragraphs before it', () => {
    const reader = createInkReader(scroller);
    reader.inkOf(scroller);
    read = [];
    widths[20] = 80;
    const ink = reader.inkOf(scroller);
    expect(read).toContain('20');
    expect(read).not.toContain('21');
    expect(ink[21]).toEqual({ from: 21 * PARAGRAPH + 40 + 10, to: 21 * PARAGRAPH + 40 + 30 });
  });

  it('is read from every paragraph again at another text size', () => {
    const reader = createInkReader(scroller);
    reader.inkOf(scroller);
    read = [];
    text.style.fontSize = '30px';
    reader.inkOf(scroller);
    expect(read).toHaveLength(50);
  });

  it('counts the text a wrapper of paragraphs has of its own', () => {
    text.prepend('序');
    text.getBoundingClientRect = () => rect(SCREEN, 2000) as DOMRect;
    createInkReader(scroller).inkOf(scroller);
    expect(read).toHaveLength(51);
  });
});
