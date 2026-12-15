// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { inkOnly, isLineArt } from '../src/reader/section-view';

/** RGBA pixels: `paper` near-white ones, then `ink` of the given colour. */
function pixels(paper: number, ink: number, colour: [number, number, number] = [20, 20, 20], alpha = 255): Uint8ClampedArray {
  const out: number[] = [];
  for (let i = 0; i < paper; i++) out.push(250, 248, 245, alpha);
  for (let i = 0; i < ink; i++) out.push(...colour, 255);
  return new Uint8ClampedArray(out);
}

describe('telling a drawing in black on white from other pictures', () => {
  it('takes a mostly white picture in greys for a drawing', () => {
    expect(isLineArt(pixels(70, 30))).toBe(true);
  });

  it('takes dark lines on a transparent background for a drawing', () => {
    expect(isLineArt(pixels(70, 30, [20, 20, 20], 0))).toBe(true);
  });

  it('leaves a coloured picture alone', () => {
    expect(isLineArt(pixels(70, 30, [200, 40, 40]))).toBe(false);
  });

  it('leaves a dark grey picture, a photograph in black and white, alone', () => {
    expect(isLineArt(pixels(20, 80, [90, 90, 90]))).toBe(false);
  });
});

describe('a drawing shown as its ink alone', () => {
  it('makes paper transparent and keeps ink black, as opaque as it was dark', () => {
    const pixels = new Uint8ClampedArray([250, 250, 250, 255, 0, 0, 0, 255, 115, 115, 115, 255]);
    inkOnly(pixels);
    expect([...pixels.slice(0, 4)]).toEqual([0, 0, 0, 0]);
    expect([...pixels.slice(4, 8)]).toEqual([0, 0, 0, 255]);
    expect(pixels[11]).toBeGreaterThan(100);
    expect(pixels[11]).toBeLessThan(255);
  });
});
