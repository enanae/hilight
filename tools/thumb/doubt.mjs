/**
 * How far a comparison can be trusted when many of the numbers behind it are assumed.
 *
 * Every number is moved between its low and its high value, the fitted ones are fitted again each time, and the designs
 * are compared once more.
 */
import { againstTheFirst, movedNumbers } from '../strain/doubt.mjs';
import { fitWhenOff } from './fit.mjs';
import { NUMBERS } from './numbers.mjs';
import { simulate } from './simulate.mjs';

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
  const sets = movedNumbers(NUMBERS, tries, (moved, random) => fitWhenOff(() => 2 * random() - 1, moved));
  return againstTheFirst(sets.map((changed) => comparedToFirst(designs, reader, changed)));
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
