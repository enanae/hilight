/**
 * Turns touches into work for the muscles: a list of stretches of time, each with the load on every group of muscles.
 *
 * Two groups work in the thumb, because the studies saw different muscles tire with different movements (Xiong & Muraki
 * 2014, 2016): `swinging` moves the thumb from side to side, `bending` bends and stretches it and steadies it on a
 * small target. A third, `holding`, moves the phone in the hand when something is out of reach.
 */
import { partsOfMove, postureAt, restingPlace } from './posture.mjs';

export const MUSCLES = ['swinging', 'bending', 'holding'];

const BIG_ENOUGH_MM = 9;
const SMALL_MM = 3;
const SMALLEST_MOVE_SECONDS = 0.1;

const work = (seconds, swinging = 0, bending = 0, holding = 0) => ({ seconds, swinging, bending, holding });

/** A press on something smaller than 9 mm is harder, in a straight line down to 3 mm, the two sizes that were measured. */
export function aimFactor(size, numbers) {
  const narrow = Math.min(size.w, size.h);
  const share = Math.min(1, Math.max(0, (BIG_ENOUGH_MM - narrow) / (BIG_ENOUGH_MM - SMALL_MM)));
  return 1 + (numbers.smallTargetFactor - 1) * share;
}

/** One thumb of one reader, with the place it is at now. */
export class Thumb {
  constructor(base, thumbMm, numbers) {
    Object.assign(this, { base, thumbMm, numbers });
    this.at = restingPlace(base, thumbMm, numbers);
    this.raised = false;
  }

  posture(point) {
    return postureAt(point, this.base, this.thumbMm, this.numbers);
  }

  /** Moving in a straight line, in the air or along the glass. */
  move(from, to, targetMm, onGlass) {
    const { numbers } = this;
    const length = Math.hypot(to.x - from.x, to.up - from.up);
    if (length < 0.5) return [];
    const mm = partsOfMove(from, to, this.base.side, numbers);
    const [start, end] = [this.posture(from), this.posture(to)];
    const seconds = Math.max(SMALLEST_MOVE_SECONDS, Math.log2(length / targetMm + 1) / numbers.bitsPerSecond);
    const drag = onGlass ? numbers.slideFactor : 1;
    const swinging = (drag * numbers.swingPerMm * mm.swinging * (start.swinging + end.swinging)) / 2;
    const bending = (drag * numbers.bendPerMm * mm.bending * (start.bending + end.bending)) / 2;
    return [work(seconds, swinging / seconds, bending / seconds)];
  }

  /** Everything one touch asks of the thumb, from where it is now. Does not move it: see `touch`. */
  workOf(touch) {
    const { numbers } = this;
    const target = Math.min(touch.size.w, touch.size.h);
    const posture = this.posture(touch.at);
    const out = this.move(this.at, touch.at, target, false);
    const regrip = [touch.at, ...touch.path].some((p) => this.posture(p).regrip);
    if (regrip) out.unshift(work(numbers.regripSeconds, 0, 0, numbers.regripLoad));
    const aim = aimFactor(touch.size, numbers);
    out.push(work(numbers.pressSeconds, numbers.pressLoad * posture.swinging, numbers.pressLoad * posture.bending * aim));
    if (touch.holdSeconds) out.push(work(touch.holdSeconds, numbers.holdLoad * posture.swinging, numbers.holdLoad * posture.bending));
    let from = touch.at;
    for (const next of touch.path) {
      out.push(...this.move(from, next, target, true));
      from = next;
    }
    if (regrip) out.push(work(numbers.regripSeconds, 0, 0, numbers.regripLoad));
    return { work: out, posture, regrip };
  }

  touch(touch) {
    const done = this.workOf(touch);
    this.at = touch.path.at(-1) ?? touch.at;
    this.raised = true;
    return done;
  }

  /** Waiting for the next touch: first in the air, then at rest. A thumb left in an awkward place goes back to its own. */
  wait(seconds) {
    const { numbers } = this;
    if (!this.raised) return [work(seconds)];
    const posture = this.posture(this.at);
    const inTheAir = Math.min(seconds, numbers.settleSeconds);
    const out = [work(inTheAir, numbers.hoverLoad * posture.swinging, numbers.hoverLoad * posture.bending)];
    if (seconds <= numbers.settleSeconds) return out;
    this.raised = false;
    if (!posture.easy) {
      const home = restingPlace(this.base, this.thumbMm, numbers);
      out.push(...this.move(this.at, home, BIG_ENOUGH_MM, false));
      this.at = home;
    }
    out.push(work(seconds - inTheAir));
    return out;
  }
}

/** Load × time, added up over the muscles. */
export const effortOf = (stretches) => stretches.reduce((sum, w) => sum + w.seconds * MUSCLES.reduce((all, m) => all + w[m], 0), 0);

/** The effort of one press on a large button in an easy place, with the thumb already there: the unit of the reports. */
export const easyPress = (numbers) => 2 * numbers.pressLoad * numbers.pressSeconds;
