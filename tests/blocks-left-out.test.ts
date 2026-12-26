/** Which paragraphs of a long chapter are left out of the layout (src/reader/blocks-left-out.ts). */
import { describe, expect, it } from 'vitest';
import type { Measured } from '../src/reader/block-places';
import type { Screen } from '../src/reader/text-ruler';
import { outAfterScroll, outForAChangeOfSize, outWithNearestBack, runsOf } from '../src/reader/blocks-left-out';

/** Forty paragraphs, each as high as the screen and of ten characters. */
function chapter(out: (i: number) => boolean = () => false): Measured {
  const blocks = Array.from({ length: 40 }, () => Object.assign(document.createElement('p'), { textContent: 'ten chars.' }));
  return { blocks, starts: Array.from({ length: 41 }, (_, i) => i * 100), indexOf: new Map(blocks.map((b, i) => [b, i])), out: blocks.map((_, i) => out(i)), spaces: [], height: 4000, shape: '' };
}
const screenAt = (block: number): Screen => ({ from: block * 100, to: (block + 1) * 100, size: 100 });
const indexes = (out: boolean[]) => out.flatMap((isOut, i) => (isOut ? [i] : []));
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe('the paragraphs left out of the layout', () => {
  it('are those more than twelve screens away, once a scroll has rested', () => {
    expect(indexes(outAfterScroll(chapter(), screenAt(20)))).toEqual([...range(0, 6), ...range(34, 39)]);
  });

  it('come back within six screens, and stay as they are between six and twelve', () => {
    expect(indexes(outAfterScroll(chapter(() => true), screenAt(20)))).toEqual([...range(0, 12), ...range(28, 39)]);
  });

  it('come back around a word that the page is taken to, and no others are left out for it', () => {
    const start = chapter((i) => i >= 13);
    expect(indexes(outAfterScroll(start, screenAt(0), [30]))).toEqual([...range(13, 22), ...range(38, 39)]);
    expect(indexes(outAfterScroll(chapter(), screenAt(0), [30]))).toEqual([]);
  });

  it('are none more in vertical text while it is read', () => {
    expect(indexes(outAfterScroll(chapter(), screenAt(20), [], false))).toEqual([]);
  });

  it('are all but four screens around the screen when the text changes size', () => {
    expect(indexes(outForAChangeOfSize(chapter(), screenAt(20)))).toEqual([...range(0, 14), ...range(26, 39)]);
  });

  it('come back nearest first, a number of characters at a time', () => {
    const start = chapter((i) => i < 10 || i > 25);
    expect(indexes(outWithNearestBack(start, screenAt(20), 25))).toEqual([...range(0, 9), ...range(29, 39)]);
    expect(indexes(outWithNearestBack(start, screenAt(20), 10_000))).toEqual([]);
  });

  it('are counted in runs, each with one empty block in its place', () => {
    expect(runsOf([true, true, false, true, false, false, true])).toEqual([[0, 1], [3, 3], [6, 6]]);
    expect(runsOf([false, false])).toEqual([]);
  });
});
