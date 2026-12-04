/**
 * How a dragged sheet or panel moves, as an iPhone's do (option B of the native-feel proposal, 4 Dec 2026):
 * past an edge it cannot pass it gives less and less (rubberBand), and once the finger lets go it carries on at the
 * finger's speed and comes to rest without overshooting or wobbling (springTo). The frames are handed to the
 * browser's own animation engine (Element.animate), so the motion does not wait on the app's script.
 */

/** How stiff the give past an edge is: iOS's own constant. */
const RUBBER = 0.55;
/** How quickly the spring settles, in 1/s: about 95 % of the way in 0.2 s from rest, as the sheet did before. */
const OMEGA = 24;
/** The frames sampled per second of motion. */
const FRAMES_PER_SECOND = 60;
/** The spring ends when it is this close to where it goes, in px. */
const REST_PX = 0.5;
/** The longest a settle may take, whatever the distance. */
const LONGEST_MS = 600;

/** How far past an edge the box goes for a finger `beyond` px past it: less and less, and never as far as `limit`. */
export function rubberBand(beyond: number, limit: number): number {
  if (beyond <= 0 || limit <= 0) return 0;
  return (1 - 1 / ((beyond * RUBBER) / limit + 1)) * limit;
}

/**
 * The share of the way covered at `seconds`, for a critically damped spring that starts at `speed` (shares of the
 * way per second). A spring that would carry past the end stops there instead: the box never overshoots.
 */
export function springShare(seconds: number, speed: number): number {
  const share = 1 - (1 + (OMEGA - speed) * seconds) * Math.exp(-OMEGA * seconds);
  return Math.min(1, share);
}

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

/**
 * The frames of a spring from `from` to `to` (one number, such as a height or an offset in px), starting at `speed`
 * px per ms in the direction of increasing value. `frame` turns each value into a keyframe. With `until`, the
 * motion stops at that share of the way (a box leaving the screen need not be followed to its last pixel).
 */
export function springFrames(from: number, to: number, speed: number, frame: (value: number) => Keyframe, until = 1): { frames: Keyframe[]; duration: number } {
  const distance = to - from;
  if (Math.abs(distance) < REST_PX) return { frames: [frame(from), frame(to)], duration: 0 };
  // The finger's speed in shares of the way per second, positive towards `to`.
  const shareSpeed = (speed * 1000) / distance;
  const values: number[] = [];
  const step = 1 / FRAMES_PER_SECOND;
  let seconds = 0;
  for (; seconds * 1000 < LONGEST_MS; seconds += step) {
    const share = springShare(seconds, shareSpeed);
    values.push(from + distance * share);
    if (share >= until || Math.abs(distance) * (1 - share) < REST_PX) break;
  }
  values.push(to);
  const duration = Math.max(seconds, step) * 1000;
  return { frames: values.map((value, i) => ({ ...frame(value), offset: Math.min(1, (i * step * 1000) / duration) })), duration };
}
