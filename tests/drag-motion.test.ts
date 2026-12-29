// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { FingerSpeed, springFrames } from '../src/app/drag-motion';
import { springShare } from '../src/motion';

describe('the spring after a release', () => {
  it('starts where the finger left it and ends where it goes', () => {
    expect(springShare(0, 0, 24)).toBe(0);
    expect(springShare(1, 0, 24)).toBeCloseTo(1, 6);
  });

  it('goes faster at first after a flick than from rest', () => {
    expect(springShare(0.05, 20, 24)).toBeGreaterThan(springShare(0.05, 0, 24));
  });

  it('never overshoots, however hard the flick', () => {
    for (let t = 0; t < 1; t += 0.01) expect(springShare(t, 200, 24)).toBeLessThanOrEqual(1);
  });

  it('makes frames that only move towards the end, and end there', () => {
    const { frames, duration } = springFrames(400, 700, -1.5, (h) => ({ height: `${h}px` }));
    const heights = frames.map((f) => parseFloat(String(f.height)));
    for (let i = 1; i < heights.length; i++) expect(heights[i]!).toBeGreaterThanOrEqual(heights[i - 1]! - 1e-9);
    expect(heights.at(-1)).toBe(700);
    expect(frames.at(-1)!.offset).toBe(1);
    expect(duration).toBeGreaterThan(0);
    expect(duration).toBeLessThanOrEqual(600);
  });

  it('settles a fast release sooner than a slow one', () => {
    const slow = springFrames(0, 300, 0, (x) => ({ transform: `translateY(${x}px)` }), 0.97);
    const fast = springFrames(0, 300, 3, (x) => ({ transform: `translateY(${x}px)` }), 0.97);
    expect(fast.duration).toBeLessThan(slow.duration);
  });

  it('does not move what is already there', () => {
    expect(springFrames(10, 10.2, 0, (x) => ({ height: `${x}px` })).duration).toBe(0);
  });
});

describe("a finger's speed", () => {
  it('is measured over its last tenth of a second', () => {
    const speed = new FingerSpeed();
    speed.add(0, 0);
    speed.add(100, 200);
    speed.add(110, 250);
    speed.add(130, 300);
    expect(speed.at(150, 320)).toBeCloseTo((150 - 100) / (320 - 200), 6);
  });

  it('is nothing for a finger that has not moved in time', () => {
    const speed = new FingerSpeed();
    speed.add(50, 10);
    expect(speed.at(50, 10)).toBe(0);
  });
});
