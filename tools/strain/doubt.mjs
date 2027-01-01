/**
 * How far a comparison of strain can be trusted when many of the numbers behind it are assumed. Shared by the thumb
 * simulation and the keyboard simulation, which each have their own numbers.
 *
 * Every number is moved between its low and its high value at once, many times over, and the designs are compared again.
 */

/** Random numbers between 0 and 1 that are the same on every run (mulberry32). */
export function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * `tries` sets of moved numbers, by name. The fitted ones are not moved but fitted again: `fitAgain` gets the moved
 * numbers and the random source, and gives the whole set back.
 */
export function movedNumbers(numbers, tries = 100, fitAgain = (moved) => moved) {
  const random = randomFrom(1);
  const free = Object.entries(numbers).filter(([, n]) => n.kind !== 'fitted');
  return Array.from({ length: tries }, () => fitAgain(Object.fromEntries(free.map(([name, n]) => [name, n.low + random() * (n.high - n.low)])), random));
}

/**
 * For every design, in how many tries it was easier than the first one, and the span its result lay in nine times out
 * of ten. `strains` holds one list for each try, with the strain of every design in the same order.
 */
export function againstTheFirst(strains) {
  const tries = strains.length;
  return strains[0].map((_, design) => {
    const results = strains.map((strain) => strain[design] / strain[0]).sort((a, b) => a - b);
    return { easier: results.filter((r) => r < 1).length, tries, from: results[Math.floor(tries * 0.05)], to: results[Math.ceil(tries * 0.95) - 1] };
  });
}
