/**
 * How a dragged sheet or panel moves once the finger lets go (option B of the native-feel proposal, 4 Dec 2026):
 * it carries on at the finger's speed and comes to rest without overshooting or wobbling (springFrames). It has no
 * give past its highest stop (motion round 2, 3B). The frames are handed to the
 * browser's own animation engine (Element.animate), so the motion does not wait on the app's script.
 */

import { springShare } from './motion';

/** How quickly the spring settles, in 1/s: about 95 % of the way in 0.2 s from rest, as the sheet did before. */
const OMEGA = 24;
/** The time between two of its frames, in s. */
const STEP = 1 / 60;
/** The spring ends when it is this close to where it goes, in px. */
const REST_PX = 0.5;
/** The longest a settle may take, whatever the distance. */
const LONGEST_MS = 600;

/** A finger's speed at its release, in px per ms (positive downwards), from its last tenth of a second. */
export class FingerSpeed {
  private samples: { y: number; t: number }[] = [];

  add(y: number, t: number): void {
    this.samples.push({ y, t });
    while (this.samples.length > 2 && t - this.samples[0]!.t > 100) this.samples.shift();
  }

  at(y: number, t: number): number {
    const first = this.samples[0];
    if (!first || t <= first.t) return 0;
    return (y - first.y) / (t - first.t);
  }
}

/** A move from `from` to `to`, in px, that starts at `speed` px per ms in the direction of increasing value and does not overshoot. */
export class Spring {
  /** In ms. */
  readonly duration: number;
  private readonly began = performance.now();

  /** With `until`, it ends at that share of the way (a box leaving the screen need not be followed to its last pixel). */
  constructor(
    private readonly from: number,
    private readonly to: number,
    private readonly speed = 0,
    private readonly omega = OMEGA,
    until = 1,
  ) {
    const distance = Math.abs(to - from);
    let seconds = 0;
    if (distance >= REST_PX) {
      for (seconds = STEP; seconds * 1000 < LONGEST_MS; seconds += STEP) {
        const share = this.share(seconds);
        if (share >= until || distance * (1 - share) < REST_PX) break;
      }
    }
    this.duration = seconds * 1000;
  }

  private share(seconds: number): number {
    // The speed in shares of the way per second, positive towards `to`.
    return springShare(seconds, (this.speed * 1000) / (this.to - this.from), this.omega);
  }

  private at(ms: number): number {
    return ms >= this.duration ? this.to : this.from + (this.to - this.from) * this.share(ms / 1000);
  }

  /** Where it has got to, and how fast it goes. */
  now(): { value: number; speed: number } {
    const ms = performance.now() - this.began;
    return { value: this.at(ms), speed: this.at(ms + 1) - this.at(ms) };
  }

  /** Each of its values turned into a keyframe by `frame`. */
  frames(frame: (value: number) => Keyframe): Keyframe[] {
    const count = Math.max(1, Math.round(this.duration / 1000 / STEP));
    return Array.from({ length: count + 1 }, (_, i) => ({ ...frame(i === count ? this.to : this.at((i * this.duration) / count)), offset: i / count }));
  }
}

/** The frames of a Spring at a sheet's pace, and how long it takes. */
export function springFrames(from: number, to: number, speed: number, frame: (value: number) => Keyframe, until = 1): { frames: Keyframe[]; duration: number } {
  const spring = new Spring(from, to, speed, OMEGA, until);
  return { frames: spring.frames(frame), duration: spring.duration };
}
