// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { largestPageMb } from '../e2e/lib/page-memory.mjs';

const MB = 1024;
const PRINTED = [
  `  100     1 ${50 * MB} /opt/chrome --headless`,
  `  101   100 ${10 * MB} /opt/chrome --type=zygote`,
  `  102   101 ${200 * MB} /opt/chrome --type=renderer --lang=en`,
  `  103   101 ${120 * MB} /opt/chrome --type=renderer --lang=en`,
  `  104   100 ${400 * MB} /opt/chrome --type=gpu-process`,
  `  200     1 ${50 * MB} /opt/chrome --headless`,
  `  201   200 ${900 * MB} /opt/chrome --type=renderer --lang=en`,
  '',
].join('\n');

describe('largestPageMb', () => {
  it('counts the largest page of the test\'s own Chrome, not one of another run beside it', () => {
    expect(largestPageMb(PRINTED, 100)).toBe(200);
    expect(largestPageMb(PRINTED, 200)).toBe(900);
  });

  it('says nothing when that Chrome has no page', () => {
    expect(largestPageMb(PRINTED, 300)).toBeNull();
  });
});
