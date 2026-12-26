// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { memoryLimit, OverMemoryLimit } from '../tools/memory-limit.mjs';

const adding = (allowed: number | null) => memoryLimit({ from: 1000, allowed, above: 'the start page', setting: '--backup-budget' });

describe('memoryLimit', () => {
  it('lets a measurement at the limit or below it pass', () => {
    const check = adding(300);
    expect(() => check(1300, 'second 1')).not.toThrow();
    expect(() => check(700, 'second 2')).not.toThrow();
  });

  it('stops at the first measurement over the limit, and says at which step, how much and which limit', () => {
    const check = adding(300);
    expect(() => check(1301, 'second 14')).toThrow(OverMemoryLimit);
    expect(() => check(1301, 'second 14')).toThrow(
      'Stopped at "second 14": WebKit held 1301 MB, 301 MB above the start page (1000 MB). The limit is 300 MB (--backup-budget).',
    );
  });

  it('is on all that is held where no start is given', () => {
    const check = memoryLimit({ allowed: 2100, setting: '--most' });
    expect(() => check(2100, 'Next word 1')).not.toThrow();
    expect(() => check(2101, 'Next word 2')).toThrow('Stopped at "Next word 2": WebKit held 2101 MB. The limit is 2100 MB (--most).');
  });

  it('never stops a check that has no limit', () => {
    expect(() => adding(null)(9000, 'second 1')).not.toThrow();
  });
});
