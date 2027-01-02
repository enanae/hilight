import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endGlide, glideThrough, isGliding, rectAtRest, stopGlide, topAtRest } from '../src/glide';

const SCREEN = 600;
let frames: FrameRequestCallback[] = [];
let now = 0;

/** Draws `count` frames, and says where the page stood in each. */
function draw(page: HTMLElement, count: number): number[] {
  return Array.from({ length: count }, () => {
    now += 1000 / 60;
    frames.splice(0).forEach((frame) => frame(now));
    return page.scrollTop;
  });
}

function page(): HTMLElement {
  const box = document.createElement('div');
  Object.defineProperty(box, 'clientHeight', { value: SCREEN });
  return box;
}

const reduceMotion = (reduced: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduced }));

describe('the book scrolled by the app (glide.ts)', () => {
  beforeEach(() => {
    frames = [];
    now = 0;
    reduceMotion(false);
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
      frames.push(frame);
      return frame;
    });
    vi.stubGlobal('cancelAnimationFrame', (frame: FrameRequestCallback) => (frames = frames.filter((one) => one !== frame)));
  });
  afterEach(() => {
    stopGlide();
    vi.unstubAllGlobals();
  });

  it('speeds up, slows down and ends where the scroll went', () => {
    const box = page();
    const done = vi.fn();
    glideThrough(box, () => (box.scrollTop = 300), done);
    const tops = draw(box, 60);
    const moves = tops.map((top, i) => top - (tops[i - 1] ?? 0));
    const fastest = moves.indexOf(Math.max(...moves));
    expect(fastest).toBeGreaterThan(1);
    expect(moves[fastest + 6]).toBeLessThan(moves[fastest]!);
    expect(Math.max(...moves)).toBeLessThan(40);
    expect(tops.at(-1)).toBe(300);
    expect(done).toHaveBeenCalledTimes(1);
    expect(isGliding(box)).toBe(false);
  });

  it('lets the book and what is read on a word panel go on their way at the same time', () => {
    const [book, panel] = [page(), page()];
    const host = document.createElement('div');
    const word = document.createElement('span');
    word.getBoundingClientRect = () => new DOMRect(10, 500 - book.scrollTop, 40, 20);
    host.attachShadow({ mode: 'open' }).append(word);
    book.append(host);
    glideThrough(book, () => (book.scrollTop = 300));
    draw(book, 3);
    glideThrough(panel, () => (panel.scrollTop = 100));
    draw(panel, 3);
    expect(rectAtRest(word).top).toBeCloseTo(200, 6);
    endGlide(panel);
    expect([panel.scrollTop, isGliding(panel), isGliding(book)]).toEqual([100, false, true]);
    draw(book, 60);
    expect(book.scrollTop).toBe(300);
  });

  it('gives places as they will be once the page rests, from the first moment', () => {
    const box = page();
    const word = document.createElement('span');
    word.getBoundingClientRect = () => new DOMRect(10, 500 - box.scrollTop, 40, 20);
    box.append(word);
    glideThrough(box, () => (box.scrollTop = 300));
    draw(box, 5);
    expect(rectAtRest(word).top).toBeCloseTo(200, 6);
    expect(topAtRest(box)).toBe(300);
  });

  it('keeps its speed when it is sent on, and turns round without a jump', () => {
    const box = page();
    glideThrough(box, () => (box.scrollTop = 300));
    const [before, at] = draw(box, 6).slice(-2) as [number, number];
    glideThrough(box, () => (box.scrollTop += 200));
    const [next] = draw(box, 1) as [number];
    expect(next - at).toBeGreaterThan(0.8 * (at - before));
    glideThrough(box, () => (box.scrollTop = 0));
    const [back] = draw(box, 1) as [number];
    expect(Math.abs(back - next)).toBeLessThan(40);
    draw(box, 90);
    expect(box.scrollTop).toBe(0);
  });

  it('shows only the last of a long way', () => {
    const box = page();
    glideThrough(box, () => (box.scrollTop = 10_000));
    expect(box.scrollTop).toBe(10_000 - 2.5 * SCREEN);
  });

  it('stays where it has got to when the reader takes over', () => {
    const box = page();
    const done = vi.fn();
    glideThrough(box, () => (box.scrollTop = 300), done);
    const top = draw(box, 5).at(-1);
    box.dispatchEvent(new Event('wheel'));
    draw(box, 5);
    expect(box.scrollTop).toBe(top);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('ends at the same words when the text above them changes its height', () => {
    const box = page();
    glideThrough(box, () => (box.scrollTop = 300));
    draw(box, 5);
    box.scrollTop += 50;
    draw(box, 60);
    expect(box.scrollTop).toBe(350);
  });

  it('is there at once with reduced motion', () => {
    reduceMotion(true);
    const box = page();
    const done = vi.fn();
    glideThrough(box, () => (box.scrollTop = 300), done);
    expect(box.scrollTop).toBe(300);
    expect(done).toHaveBeenCalledTimes(1);
    expect(isGliding(box)).toBe(false);
  });
});
