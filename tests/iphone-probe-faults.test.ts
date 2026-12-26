import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { faultsIn } from '../tools/ios-probe/faults-found.mjs';

const lines = (...reports: unknown[]) => [...reports.map((report) => JSON.stringify(report)), ''];
const DONE = { step: 'done' };

describe('what fails a walk through the app in the iPhone simulator', () => {
  it('is nothing when every step was without a fault and the walk got to its end', () => {
    expect(faultsIn(lines({ step: 'Settings', faults: [] }, DONE))).toEqual([]);
  });

  it('is any fault of any step, named with the step it came after', () => {
    expect(faultsIn(lines({ step: "a level's name: keyboard closed", faults: ['the page is enlarged 1.07 times'] }, DONE))).toEqual([
      "a level's name: keyboard closed: the page is enlarged 1.07 times",
    ]);
  });

  it('is an error of the walk itself', () => {
    expect(faultsIn(lines({ step: 'error', error: 'no book' }, DONE))).toEqual(['error: no book']);
  });

  it('is a walk that stopped on the way, also one that never started', () => {
    expect(faultsIn(lines({ step: 'Settings', faults: [] }))).toEqual(['the probe did not get to its end']);
    expect(faultsIn([])).toEqual(['the probe did not get to its end']);
  });
});
