/**
 * What the thumb has to do to be at one place on the phone: how far it stretches or bends, how far it swings to the
 * side, and whether the hand must move on the phone to get there.
 *
 * The thumb is treated as one arm that turns about a point beside the phone. That is simpler than a real thumb, which
 * has three joints, but every study we use describes places by distance and direction, so nothing finer can be checked.
 */

const DEGREES = 180 / Math.PI;

/** The point the thumb turns about, in mm from the left and the bottom of the phone. */
export function thumbBase({ side, gripMm, phoneWidthMm, sideRimMm }, numbers) {
  const outside = numbers.baseOutsideMm - sideRimMm;
  return { side, x: side === 'right' ? phoneWidthMm + outside : -outside, up: gripMm };
}

export const thumbLength = (handMm, numbers) => handMm * numbers.thumbPerHand;

/** Distance from the base in mm, and direction in degrees: 0 is straight across the phone, 90 straight up. */
export function directionTo(point, base) {
  const across = base.side === 'right' ? base.x - point.x : point.x - base.x;
  const up = point.up - base.up;
  return { distance: Math.hypot(across, up), angle: Math.atan2(up, across) * DEGREES };
}

/** 0 up to `easy`, 1 at `full`, and in between it grows slowly at first. Beyond `full` it stays 1. */
function strainBetween(easy, full, value) {
  const share = Math.min(1, Math.max(0, (value - easy) / (full - easy)));
  return share * share;
}

/**
 * What it takes to be at `point`. `bending` and `swinging` are how many times an easy place's effort it costs. Down
 * towards the wrist the thumb gets by bending, not by swinging (Xiong & Muraki 2016, the lower corner on its own side).
 */
export function postureAt(point, base, thumbMm, numbers) {
  const { distance, angle } = directionTo(point, base);
  const reach = distance / thumbMm;
  // Between -180 and 180: above 0 the thumb swings up along the phone, below 0 down towards the wrist.
  const turned = ((angle - numbers.restAngle + 540) % 360) - 180;
  const swing = Math.abs(turned);
  const stretched = strainBetween(numbers.easyFar, numbers.fullReach, reach);
  const bent = strainBetween(-numbers.easyNear, 0, -reach);
  const sideways = strainBetween(numbers.easySwing, numbers.fullSwing, swing);
  const extra = numbers.awkwardFactor - 1;
  return {
    distance,
    angle,
    stretched,
    bent,
    sideways,
    bending: 1 + extra * Math.max(stretched, bent, turned < 0 ? sideways : 0),
    swinging: 1 + extra * (turned > 0 ? sideways : 0),
    regrip: reach > numbers.fullReach || swing > numbers.fullSwing,
    easy: stretched === 0 && bent === 0 && sideways === 0,
  };
}

/**
 * How much of a straight movement is bending and stretching, and how much is swinging, in mm. Along the way the thumb
 * points by itself it bends and stretches, and across that it swings: the two directions the studies compare.
 */
export function partsOfMove(from, to, side, numbers) {
  const across = side === 'right' ? from.x - to.x : to.x - from.x;
  const up = to.up - from.up;
  const [along, over] = [Math.cos(numbers.restAngle / DEGREES), Math.sin(numbers.restAngle / DEGREES)];
  return { bending: Math.abs(across * along + up * over), swinging: Math.abs(up * along - across * over) };
}

/** Where the thumb rests: the way it points by itself, in the middle of the easy distance. */
export function restingPlace(base, thumbMm, numbers) {
  const distance = (thumbMm * (numbers.easyNear + numbers.easyFar)) / 2;
  const across = distance * Math.cos(numbers.restAngle / DEGREES);
  return { x: base.side === 'right' ? base.x - across : base.x + across, up: base.up + distance * Math.sin(numbers.restAngle / DEGREES) };
}
