import { describe, expect, it } from 'vitest';
import { fittedPicture, LARGEST_SIDE_PX, shrunkSize } from '../src/epub/pictures';

describe('shrunkSize', () => {
  it('keeps a picture that fits', () => {
    expect(shrunkSize(LARGEST_SIDE_PX, 800)).toBeNull();
  });

  it('shrinks the longest side to fit, keeping the shape', () => {
    expect(shrunkSize(3000, 2000)).toEqual({ width: LARGEST_SIDE_PX, height: 800 });
    expect(shrunkSize(1000, 6000)).toEqual({ width: 200, height: LARGEST_SIDE_PX });
  });
});

describe('fittedPicture', () => {
  it('keeps a small file, a drawing and a moving picture as they are', async () => {
    const small = new Blob([new Uint8Array(1000)], { type: 'image/png' });
    expect(await fittedPicture(small)).toBe(small);
    const svg = new Blob([new Uint8Array(300_000)], { type: 'image/svg+xml' });
    expect(await fittedPicture(svg)).toBe(svg);
    const gif = new Blob([new Uint8Array(300_000)], { type: 'image/gif' });
    expect(await fittedPicture(gif)).toBe(gif);
  });

  it('keeps a picture it cannot read as it is', async () => {
    const broken = new Blob([new Uint8Array(300_000)], { type: 'image/jpeg' });
    expect(await fittedPicture(broken)).toBe(broken);
  });
});
