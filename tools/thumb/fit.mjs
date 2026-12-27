#!/usr/bin/env node
/**
 * Works out the three fitted numbers of tools/thumb/numbers.mjs from the experiments they are fitted to.
 *
 *   node tools/thumb/fit.mjs
 *
 * Run it again after changing any other number, and write the answers into numbers.mjs.
 */
import { EXPERIMENTS, secondsUntilTired } from './laboratory.mjs';

/** The value between low and high for which the experiment takes `wanted` seconds. More always tires sooner. */
function solve(name, experiment, wanted, low, high, others) {
  for (let i = 0; i < 25; i++) {
    const middle = (low + high) / 2;
    if (secondsUntilTired(experiment, { ...others, [name]: middle }) > wanted) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** All three together: one number changes a little when the others do, so it goes round until they stand still. */
export function fit(wanted = (name) => EXPERIMENTS[name].stoppedAfter, changed = {}) {
  let found = { ...changed, smallTargetFactor: 1, swingPerMm: 0, bendPerMm: 0 };
  for (let round = 0; round < 4; round++) {
    found = { ...found, smallTargetFactor: solve('smallTargetFactor', 'pressingSmall', wanted('pressingSmall'), 1, 6, found) };
    found = { ...found, swingPerMm: solve('swingPerMm', 'swinging', wanted('swinging'), 0, 0.02, found) };
    found = { ...found, bendPerMm: solve('bendPerMm', 'bending', wanted('bending'), 0, 0.02, found) };
  }
  return found;
}

/** Twenty people took part, so the average could be off by about two standard errors: the range of each fitted number. */
const STANDARD_ERRORS = 2 / Math.sqrt(20);

/** The fitted numbers if the study's averages were off by `share` (-1 to 1) of that, each by its own share. */
export const fitWhenOff = (shareOf, changed = {}) =>
  fit((name) => EXPERIMENTS[name].stoppedAfter + shareOf(name) * STANDARD_ERRORS * EXPERIMENTS[name].spread, changed);

if (process.argv[1]?.endsWith('fit.mjs')) {
  console.log(JSON.stringify({ value: fit(), low: fitWhenOff(() => 1), high: fitWhenOff(() => -1) }, null, 1));
}
