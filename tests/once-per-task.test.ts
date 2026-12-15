// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { oncePerTask } from '../src/reader/once-per-task';

describe('oncePerTask', () => {
  it('reads once within a task and again in the next', async () => {
    let reads = 0;
    const layout = oncePerTask(() => ++reads);
    expect([layout(), layout(), layout()]).toEqual([1, 1, 1]);
    await Promise.resolve();
    expect(layout()).toBe(2);
  });
});
