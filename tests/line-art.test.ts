import { describe, expect, it } from 'vitest';
import { isLineArt } from '../src/reader/section-view';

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
