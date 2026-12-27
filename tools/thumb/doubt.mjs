/**
 * How far a comparison can be trusted when many of the numbers behind it are assumed.
 *
 * Every number is moved between its low and its high value, the fitted ones are fitted again each time, and the designs
 * are compared once more.
 */
import { fitWhenOff } from './fit.mjs';
import { NUMBERS } from './numbers.mjs';
import { simulate } from './simulate.mjs';

/** Random numbers between 0 and 1 that are the same on every run (mulberry32). */
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const notFitted = Object.entries(NUMBERS).filter(([, n]) => n.kind !== 'fitted');

/** Strain of each design against the first one, which is 1. */
function comparedToFirst(designs, reader, changed) {
  const strain = designs.map((d) => simulate(d, reader, { changed }).builtUp);
  return strain.map((s) => s / strain[0]);
}

/**
 * All numbers moved at once, `tries` times. Gives, for every design, in how many tries it was easier than the first one,
 * and the span its result lay in nine times out of ten.
 */
export function manyTries(designs, reader, tries = 100) {
  const random = randomFrom(1);
  const runs = Array.from({ length: tries }, () => {
    const moved = Object.fromEntries(notFitted.map(([name, n]) => [name, n.low + random() * (n.high - n.low)]));
    return comparedToFirst(designs, reader, fitWhenOff(() => 2 * random() - 1, moved));
  });
  return designs.map((_, i) => {
    const results = runs.map((r) => r[i]).sort((a, b) => a - b);
    return { easier: results.filter((r) => r < 1).length, tries, from: results[Math.floor(tries * 0.05)], to: results[Math.ceil(tries * 0.95) - 1] };
  });
}

/** One number at a time. Gives the numbers that change the comparison most, with the largest change of any design. */
export function whatMattersMost(designs, reader) {
  const usual = comparedToFirst(designs, reader, {});
  return notFitted
    .map(([name, n]) => {
      const changes = [n.low, n.high].flatMap((value) => comparedToFirst(designs, reader, fitWhenOff(() => 0, { [name]: value })).map((r, i) => Math.abs(r - usual[i])));
      return { name, kind: n.kind, change: Math.max(...changes) };
    })
    .sort((a, b) => b.change - a.change);
}
