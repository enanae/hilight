// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { compare } from '../tools/thumb/compare.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { manyTries } from '../tools/thumb/doubt.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { fit } from '../tools/thumb/fit.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { EXPERIMENTS, FITTED_TO, secondsUntilTired } from '../tools/thumb/laboratory.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { secondsHeld, tiredAfter } from '../tools/thumb/muscles.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { NUMBERS, SOURCES, valuesOf } from '../tools/thumb/numbers.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { postureAt, thumbBase, thumbLength } from '../tools/thumb/posture.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { reportPage } from '../tools/thumb/report.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { FIFTY_WORDS, faultsInDesign, jobsInOrder, jobsNotDrawn } from '../tools/thumb/session.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { simulate } from '../tools/thumb/simulate.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { DESIGNS as TODAY } from '../tools/thumb/word-panel.mjs';

type Place = { x: number; y: number; w?: number; h?: number; to?: { x: number; y: number } };

/** A design with one button that is pressed for every word. */
const oneButton = (place: Place, mirror = false) => ({ id: 'one', name: 'One button', mirror, page: { width: 393, height: 852 }, touches: [{ move: 'press', w: 60, h: 60, ...place }], steps: { markAndGoOn: ['press'] } });
const strain = (place: Place, reader = {}) => simulate(oneButton(place), reader).builtUp as number;

const MIDDLE = { x: 196, y: 560 };
const HELD_CORNER = { x: 363, y: 822 };
const FAR_TOP_CORNER = { x: 40, y: 60 };

describe('the tiring of muscles, against published results', () => {
  // Frey Law & Avin 2010: seconds a grip can be held = 33.55 × load^-1.61. Above 60% the model is known to give in too early.
  it.each([0.2, 0.3, 0.4, 0.5])('a grip of %f of full strength is held for as long as people hold it', (load) => {
    const published = 33.55 * load ** -1.61;
    expect(Math.abs(secondsHeld(load, valuesOf()) / published - 1)).toBeLessThan(0.15);
  });

  it('a very light load is held without end', () => {
    expect(secondsHeld(0.02, valuesOf())).toBe(Infinity);
  });

  it('a tired muscle recovers at rest, and faster than while it works lightly', () => {
    const rested = tiredAfter(0.5, 0, 60, valuesOf());
    expect(rested).toBeLessThan(0.5);
    expect(rested).toBeLessThan(tiredAfter(0.5, 0.01, 60, valuesOf()));
  });
});

describe('the experiments of Xiong & Muraki 2016', () => {
  it.each(FITTED_TO as string[])('gives back the experiment it is fitted to: %s', (name) => {
    expect(Math.abs(secondsUntilTired(name) - EXPERIMENTS[name].stoppedAfter)).toBeLessThan(1.5);
  });

  it('the numbers written down are what the fit gives', () => {
    for (const [name, value] of Object.entries(fit() as Record<string, number>)) expect(Math.abs(NUMBERS[name].value / value - 1)).toBeLessThan(0.01);
  });

  it('foretells circling, which it was not fitted to, within the spread of the people', () => {
    const { stoppedAfter, spread } = EXPERIMENTS.circling;
    expect(Math.abs(secondsUntilTired('circling') - stoppedAfter)).toBeLessThan(spread / 2);
  });

  it('finds every movement more tiring at full speed, as people did', () => {
    for (const name of ['pressing', 'pressingSmall', 'swinging', 'bending', 'circling']) expect(secondsUntilTired(`${name}Fast`)).toBeLessThan(secondsUntilTired(name));
  });
});

describe('places on the phone', () => {
  it('the middle is easier than the corner by the holding hand and the far top corner', () => {
    expect(strain(MIDDLE)).toBeLessThan(strain(HELD_CORNER));
    expect(strain(MIDDLE)).toBeLessThan(strain(FAR_TOP_CORNER));
  });

  it('the far top corner takes moving the phone in the hand, and the middle does not', () => {
    expect(simulate(oneButton(FAR_TOP_CORNER)).regrips).toBeGreaterThan(0);
    expect(simulate(oneButton(MIDDLE)).regrips).toBe(0);
  });

  // Mayer et al. 2019: presses spread over 24 ± 6 cm² of the screen. Le et al. 2018: 34 to 42 cm² can be reached in comfort.
  it('the easy area is as large as the one people use', () => {
    const [width, height, numbers] = [70, 137, valuesOf()];
    const base = thumbBase({ side: 'right', gripMm: 50, phoneWidthMm: width, sideRimMm: 4 }, numbers);
    let easy = 0;
    for (let x = 4; x < width - 4; x++) for (let up = 8; up < height - 8; up++) if (postureAt({ x, up }, base, thumbLength(184, numbers), numbers).easy) easy++;
    expect(easy / 100).toBeGreaterThan(17);
    expect(easy / 100).toBeLessThan(42);
  });
});

describe('readers', () => {
  it('a left hand finds the turned round design exactly as hard as a right hand finds the design', () => {
    const left = simulate(oneButton(HELD_CORNER, true), { side: 'left' });
    expect(left.builtUp).toBeCloseTo(strain(HELD_CORNER), 10);
  });

  it('only the moves in the list turn round, when mirror is a list', () => {
    const design = { ...oneButton(HELD_CORNER), mirror: ['something else'] };
    expect(simulate(design, { side: 'left' }).builtUp).toBeCloseTo(strain({ ...HELD_CORNER, x: 393 - HELD_CORNER.x }), 10);
  });

  it('two hands are never worse than one', () => {
    for (const design of TODAY) expect(simulate(design, { grip: 'two' }).builtUp).toBeLessThanOrEqual(simulate(design).builtUp);
  });

  it('a place high on the far side is harder with a small hand and on a large phone', () => {
    const effort = (reader: object) => simulate(oneButton({ x: 90, y: 330 }), reader).effortPerWord;
    expect(effort({ hand: 'small' })).toBeGreaterThan(effort({ hand: 'large' }));
    expect(effort({ phone: 'large' })).toBeGreaterThan(effort({ phone: 'small' }));
  });
});

describe('what a touch costs', () => {
  it('a small button, a slide and a second press each cost more than one press on a large button', () => {
    const press = strain(MIDDLE);
    expect(strain({ ...MIDDLE, w: 20, h: 20 })).toBeGreaterThan(press);
    expect(strain({ ...MIDDLE, to: { x: 196, y: 460 } })).toBeGreaterThan(press);
    const twice = { ...oneButton(MIDDLE), steps: { markAndGoOn: ['press', 'press'] } };
    expect(simulate(twice).builtUp).toBeGreaterThan(press);
  });

  it('strain grows from the first word to the last', () => {
    const { line } = simulate(TODAY[0]);
    expect(line.at(-1).tired).toBeGreaterThan(line[Math.floor(line.length / 2)].tired);
  });
});

describe('writing a design down', () => {
  it("today's panel has no faults and leaves no job out", () => {
    for (const design of TODAY) {
      expect(faultsInDesign(design)).toEqual([]);
      expect(jobsNotDrawn(design)).toEqual([]);
    }
  });

  it('says what is wrong', () => {
    const design = oneButton(MIDDLE);
    expect(faultsInDesign({ ...design, steps: { markAndGoOn: ['pres'] } })).toEqual(['"markAndGoOn" uses "pres", which is not among the touches']);
    expect(faultsInDesign({ ...design, steps: { ...design.steps, jump: ['press'] } })).toEqual(['unknown job "jump"']);
    expect(faultsInDesign({ ...design, touches: [...design.touches, ...design.touches] })).toEqual(['two touches are called "press"']);
  });

  it('the ways of a job are taken in turn', () => {
    const design = { ...oneButton(MIDDLE), steps: { markAndGoOn: [['press'], []] } };
    const session = { words: 4, often: { markAndGoOn: 4 } };
    expect(simulate(design, {}, { session }).touchesPerWord).toBe(0.5);
  });

  it('the session does every job as often as it says', () => {
    const jobs = jobsInOrder();
    for (const [job, times] of Object.entries(FIFTY_WORDS.often)) expect(jobs.filter((j: string) => j === job)).toHaveLength(times as number);
  });
});

describe('comparing', () => {
  it('counts the first design as 100, and the report names every design', () => {
    const results = compare(TODAY);
    expect(results.find((r: { id: string }) => r.id === TODAY[0].id).strain).toBe(100);
    const page = reportPage(TODAY, results);
    for (const design of TODAY) expect(page).toContain(design.name);
  });

  it('a design against itself is never easier, whatever the numbers', () => {
    const [, same] = manyTries([TODAY[0], TODAY[0]], {}, 2);
    expect(same).toMatchObject({ easier: 0, from: 1, to: 1 });
  });
});

describe('the numbers', () => {
  it('lie within their own range, and the measured and fitted ones name a study', () => {
    for (const n of Object.values(NUMBERS) as { value: number; low: number; high: number; kind: string; source?: string[] }[]) {
      expect(n.low).toBeLessThan(n.value);
      expect(n.high).toBeGreaterThan(n.value);
      if (n.kind === 'assumed') continue;
      expect(n.source?.length).toBeGreaterThan(0);
      for (const source of n.source ?? []) expect(SOURCES).toHaveProperty(source);
    }
  });
});
