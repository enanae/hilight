// @vitest-environment node
// The practice start button names the number it will give (story M8).
import { describe, expect, it } from 'vitest';
import { startLabel } from '../src/app/format';

describe('the practice start label', () => {
  it('names the number, in the singular for one, and no number when there is nothing', () => {
    expect(startLabel('Start', 4, 'words')).toBe('Start with 4 words');
    expect(startLabel('Start', 1, 'phrases')).toBe('Start with 1 phrase');
    expect(startLabel('Warm up', 1, 'words')).toBe('Warm up with 1 word');
    expect(startLabel('Start', 0, 'phrases')).toBe('Start');
  });
});
