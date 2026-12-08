import { afterEach, describe, expect, it } from 'vitest';
import { leaveAfterRemoval, leavingFrames, motionMs } from '../src/motion';

describe('the one motion rule (motion.ts)', () => {
  afterEach(() => document.documentElement.style.removeProperty('--dur-leave'));

  it('reads a duration token in seconds or ms, with a fallback', () => {
    document.documentElement.style.setProperty('--dur-leave', '0.3s');
    expect(motionMs('--dur-leave')).toBe(300);
    document.documentElement.style.setProperty('--dur-leave', '120ms');
    expect(motionMs('--dur-leave')).toBe(120);
    document.documentElement.style.removeProperty('--dur-leave');
    expect(motionMs('--dur-turn')).toBe(200);
  });

  it('leaves back down on a phone and out to the right on a laptop', () => {
    expect(leavingFrames('down').at(-1)).toEqual({ translate: '0 100%' });
    expect(leavingFrames('right').at(-1)).toEqual({ translate: 'calc(100% + 24px) 0' });
  });

  it('leaves no copy behind where nothing can be animated', () => {
    const box = document.createElement('div');
    document.body.append(box);
    leaveAfterRemoval(box, 'down');
    expect(document.querySelectorAll('.leaving')).toHaveLength(0);
    box.remove();
  });
});
