import { describe, expect, it } from 'vitest';
import { nearest, stackRows } from '../src/app/components/vocab/BookTrack';

describe('the track of dots', () => {
  it('stacks dots close together, three high, and leaves out the rest of a crowded stack', () => {
    expect(stackRows([0.1, 0.101, 0.102, 0.103, 0.9])).toEqual([0, 1, 2, null, 0]);
  });

  it('finds the dot nearest a tap', () => {
    expect(nearest([0.1, 0.5, 0.9], 0.62)).toBe(1);
    expect(nearest([0.1, 0.5, 0.9], 0.99)).toBe(2);
  });
});
