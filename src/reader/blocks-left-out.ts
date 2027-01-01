/** Which paragraphs of a long chapter are left out of the layout (far-text.ts), from where they lie and where the screen is. */
import type { Measured } from './block-places';
import type { Screen } from './text-ruler';

/** Blocks within this many screens of the screen are always laid out. */
const NEAR_SCREENS = 6;
/** Blocks further than this many screens from the screen are left out; between the two, each stays as it is. */
const FAR_SCREENS = 12;
/**
 * Blocks further than this many screens from the screen are left out just before the text changes size (narrow): a
 * little more than COMING, so that smaller text does not bring them back at once.
 */
const NARROW_SCREENS = 4;

/**
 * Which blocks to leave out: none within NEAR_SCREENS of the screen or of a block in around (indexes). When no jump is
 * coming (around is empty), every block further than FAR_SCREENS, if the text may be left out while it is read
 * (`mayLeaveOut`: vertical text may not). The others stay as they are.
 */
export function outAfterScroll(m: Measured, { from, to, size }: Screen, around: readonly number[] = [], mayLeaveOut = true): boolean[] {
  const near = [[from - NEAR_SCREENS * size, to + NEAR_SCREENS * size]];
  for (const at of around) near.push([m.starts[at]! - NEAR_SCREENS * size, m.starts[at]! + (NEAR_SCREENS + 1) * size]);
  const [farFrom, farTo] = [from - FAR_SCREENS * size, to + FAR_SCREENS * size];
  return m.blocks.map((_, i) => {
    const start = m.starts[i]!;
    const end = m.starts[i + 1]!;
    if (near.some(([a, b]) => end >= a! && start <= b!)) return false;
    if (mayLeaveOut && around.length === 0 && (end < farFrom || start > farTo)) return true;
    return m.out[i]!;
  });
}

/** Every block further than NARROW_SCREENS from the screen, and those left out already. */
export function outForAChangeOfSize(m: Measured, { from, to, size }: Screen): boolean[] {
  return m.blocks.map((_, i) => m.out[i]! || m.starts[i + 1]! < from - NARROW_SCREENS * size || m.starts[i]! > to + NARROW_SCREENS * size);
}

/** Which blocks stay left out once those nearest the screen, about `chars` characters of them, are brought back. */
export function outWithNearestBack(m: Measured, screen: Screen, chars: number): boolean[] {
  const distance = (i: number) => Math.max(m.starts[i]! - screen.to, screen.from - m.starts[i + 1]!);
  const nearestFirst = m.out.flatMap((out, i) => (out ? [i] : [])).sort((a, b) => distance(a) - distance(b));
  const out = [...m.out];
  let given = 0;
  for (const i of nearestFirst) {
    if (given >= chars) break;
    out[i] = false;
    given += m.blocks[i]!.textContent?.length ?? 0;
  }
  return out;
}

/** The runs of blocks left out, each as its first and last block: one empty block stands for each run. */
export function runsOf(out: readonly boolean[]): [number, number][] {
  const runs: [number, number][] = [];
  out.forEach((isOut, i) => {
    if (!isOut) return;
    const last = runs.at(-1);
    if (last?.[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  });
  return runs;
}
