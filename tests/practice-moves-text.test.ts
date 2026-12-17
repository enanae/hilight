/** Promise N-practice-01: the end of a Practice session names the level its words moved to, never "a level". */
import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';

const { movesText } = await import('../src/app/components/practice/SessionEnd');

describe('practice end: words moved (N-practice-01)', () => {
  it('names the level when every word went to the same one', () => {
    expect(movesText(['Known'], [])).toBe('1 word moved up to Known.');
    expect(movesText(['Known', 'Known'], [])).toBe('2 words moved up to Known.');
    expect(movesText([], ['Learning'])).toBe('1 word moved down to Learning.');
    expect(movesText(['Known'], ['New', 'New'])).toBe('1 word moved up to Known, 2 moved down to New.');
  });

  it('says only up or down when the words went to different levels', () => {
    expect(movesText(['Known', 'Seen'], [])).toBe('2 words moved up.');
    expect(movesText(['Known', 'Seen'], ['New'])).toBe('2 words moved up, 1 moved down to New.');
    expect(movesText([], [])).toBeNull();
    expect(movesText(['Known', 'Seen'], ['New', 'Seen'])).not.toMatch(/a level/);
  });
});
