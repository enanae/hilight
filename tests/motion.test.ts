import { afterEach, describe, expect, it, vi } from 'vitest';
import { leaveAfterRemoval, leavingFrames, stopLeaving } from '../src/leaving';
import { easingCurve, motionMs, scrollBySmoothly } from '../src/motion';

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
    leaveAfterRemoval(box, 'down', 'Help');
    expect(document.querySelectorAll('.leaving')).toHaveLength(0);
    box.remove();
  });

  describe('a place leaving as a copy', () => {
    /** A shown place whose element can be animated; `arriving`: the stylesheet's coming in still runs on it. */
    function place(arriving: { translate: string } | null = null): { box: HTMLElement; animate: ReturnType<typeof vi.fn> } {
      const box = document.createElement('div');
      document.body.append(box);
      box.getBoundingClientRect = () => new DOMRect(0, 100, 375, 600);
      const animate = vi.fn(() => ({ onfinish: null, oncancel: null }) as unknown as Animation);
      Object.assign(box, { animate, getAnimations: () => (arriving ? [{ playState: 'running', animationName: 'hl-arrive-up' }] : []) });
      if (arriving) box.style.translate = arriving.translate;
      HTMLElement.prototype.animate = animate as unknown as HTMLElement['animate'];
      return { box, animate };
    }
    afterEach(() => {
      document.body.replaceChildren();
      delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
    });

    it('leaves from where it has got to when closed while still coming in', () => {
      // The leave starts two frames on (after the page without the place is drawn): run frames at once here.
      vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => (run(0), 0));
      const { box, animate } = place({ translate: '0px 300px' });
      leaveAfterRemoval(box, 'down', 'Help');
      box.remove();
      expect(document.querySelectorAll('.leaving')).toHaveLength(1);
      expect(animate.mock.calls[0]![0]).toEqual(leavingFrames('down', '0px 300px'));
      vi.unstubAllGlobals();
    });

    it('is not copied back into place while a finger sends it off', () => {
      const { box } = place();
      Object.assign(box, { getAnimations: () => [{ playState: 'running' }] });
      leaveAfterRemoval(box, 'down', 'Help');
      expect(document.querySelectorAll('.leaving')).toHaveLength(0);
    });

    it('takes its copy away when the same place opens again, and only that one', () => {
      leaveAfterRemoval(place().box, 'right', 'Help');
      leaveAfterRemoval(place().box, 'right', 'Settings');
      expect(document.querySelectorAll('.leaving')).toHaveLength(2);
      stopLeaving('Help');
      expect(document.querySelectorAll('.leaving')).toHaveLength(1);
    });
  });
});

describe('the book scrolling by itself (Ane, 10 Dec)', () => {
  it('follows a CSS curve from 0 to 1, most of the way early on --ease-arrive', () => {
    const arrive = easingCurve('cubic-bezier(0.2, 0, 0, 1)');
    expect(arrive(0)).toBe(0);
    expect(arrive(1)).toBe(1);
    expect(arrive(0.3)).toBeGreaterThan(0.6);
    for (let t = 0.1; t < 1; t += 0.1) expect(arrive(t)).toBeGreaterThanOrEqual(arrive(t - 0.1));
    expect(easingCurve('ease')(0.4)).toBeCloseTo(0.4, 6);
  });

  it('scrolls at once with reduced motion, and says it is done after the next frame', async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query })) as typeof window.matchMedia;
    try {
      const by: number[] = [];
      const scroller = { scrollTop: 0, scrollBy: ({ top }: { top: number }) => by.push(top) } as unknown as Element;
      let done = 0;
      scrollBySmoothly(scroller, 120, () => done++);
      expect(by).toEqual([120]);
      expect(done).toBe(0);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      expect(done).toBe(1);
    } finally {
      window.matchMedia = matchMedia;
    }
  });
});
