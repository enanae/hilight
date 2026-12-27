/** What one move of the eyes costs, in milliseconds. */
import { likeness } from './likeness.mjs';

/** An iPhone 15: 460 points to the inch, three to a CSS px. */
const MM_PER_PX = 25.4 / (460 / 3);
export const mmOf = (px) => px * MM_PER_PX;

export function degreesOf(px, v) {
  return (Math.atan(mmOf(px) / v.distanceMm) * 180) / Math.PI;
}

/** How likely the eyes land further from the target than `radius`, when they are off by a share of the distance. */
export function chanceOfMissing(degrees, radius, v) {
  return 1 - Math.exp(-(((v.landingError * degrees) / radius) ** 2));
}

/** The move itself, what a long one costs on top, and a second move when the first one lands too far off. */
export function travelMs(px, v) {
  const degrees = degreesOf(px, v);
  if (!degrees) return 0;
  const secondMove = v.shortStopMs + v.moveMs + v.moveMsPerDegree * v.landingError * degrees;
  return v.moveMs + (v.moveMsPerDegree + v.longMoveMsPerDegree) * degrees + chanceOfMissing(degrees, v.clearRadius, v) * secondMove;
}

function distanceToPath(point, from, to) {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const along = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(point.x - from.x - along * dx, point.y - from.y - along * dy);
}

/**
 * What the things on the way and around the target cost. The more they look like the target, the more they cost.
 * `target.look` is a word with the target's look, or nothing when there are no words on it. `everywhere` is for a reader
 * who does not know where the target is and has to look through the whole screen.
 */
export function clutterMs(from, target, words, v, everywhere = false) {
  const pxPerDegree = 1 / degreesOf(1, v);
  const beside = Math.max(v.clearRadius * pxPerDegree, v.confusionReach * Math.hypot(target.x - from.x, target.y - from.y));
  let sum = 0;
  for (const word of words) {
    const near = everywhere || Math.hypot(word.x - target.x, word.y - target.y) < beside;
    const crossed = !near && distanceToPath(word, from, target) < v.clearRadius * pxPerDegree;
    if (!near && !crossed) continue;
    const alike = target.look ? likeness(target.look, word, v) : v.unknownLikeness;
    sum += (near ? 1 : v.crossedShare) * alike ** v.likenessPower;
  }
  return sum * v.msPerLookalike;
}
