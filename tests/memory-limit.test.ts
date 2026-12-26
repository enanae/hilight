// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { memoryLimit, OverMemoryLimit } from '../tools/memory-limit.mjs';

const readingOn = (allowed: number | null) => memoryLimit({ from: 1000, allowed, above: 'the most held while the book was opened', setting: '--budget' });

describe('memoryLimit', () => {
  it('lets a measurement at the limit or below it pass', () => {
    const check = readingOn(300);
    expect(() => check(1300, 'Next word 1')).not.toThrow();
    expect(() => check(700, 'Next word 2')).not.toThrow();
  });

  it('stops at the first measurement over the limit, and says at which step, how much and which limit', () => {
    const check = readingOn(300);
    expect(() => check(1301, 'Next word 14')).toThrow(OverMemoryLimit);
    expect(() => check(1301, 'Next word 14')).toThrow(
      'Stopped at "Next word 14": WebKit held 1301 MB, 301 MB above the most held while the book was opened (1000 MB). The limit is 300 MB (--budget).',
    );
  });

  it('never stops a check that has no limit', () => {
    expect(() => readingOn(null)(9000, 'Next word 1')).not.toThrow();
  });
});
