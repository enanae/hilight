import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { glitchesIn } from '../e2e/lib/every-picture.mjs';

/** Pictures 16 ms apart of one thing at these heights; null when it is not there. */
const pictures = (...heights: (number | null)[]) => heights.map((top, i) => [i * 16, top === null ? {} : { word: [0, top] }] as const);

describe('glitchesIn', () => {
  it('finds nothing in what stands still or glides one way', () => {
    expect(glitchesIn(pictures(300, 300, 300, 280, 240, 215, 205, 201, 200, 200))).toEqual([]);
  });
  it('finds what jumps from where it stood still', () => {
    expect(glitchesIn(pictures(300, 300, 300, 300, 210, 210, 210))).toEqual(['word jumped by -90 px at 64 ms']);
  });
  it('finds what goes one way and then back', () => {
    expect(glitchesIn(pictures(172, 190, 232, 210, 194))).toEqual(['word turned back after 48 ms']);
  });
  it('finds what is there, or gone, for a moment', () => {
    expect(glitchesIn(pictures(null, null, 50, 50, null))).toEqual(['word flashed: there for 32 ms after 32 ms']);
    expect(glitchesIn(pictures(50, 50, null, 50))).toEqual(['word flashed: gone for 16 ms after 32 ms']);
  });
  it('does not take what a sheet slides over for a flash', () => {
    const covered = [16 * 4, { word: 'covered' }] as const;
    expect(glitchesIn([...pictures(null, null, 50, 50), covered])).toEqual([]);
  });
  it('finds no jump where pictures were left out: it may have glided', () => {
    const later = (ms: number) => [48 + ms, { word: [0, 280] }] as const;
    expect(glitchesIn([...pictures(300, 300, 300, 300), later(100), later(116), later(132)])).toEqual([]);
  });
  it('takes one picture looked at twice for one', () => {
    const twice = [48, { word: [0, 260] }] as const;
    expect(glitchesIn([...pictures(300, 300, 300, 260), twice, [64, { word: [0, 230] }], [80, { word: [0, 210] }]])).toEqual([]);
  });
});
