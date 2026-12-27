import { describe, expect, it } from 'vitest';
import { givesLevel } from '../src/app/popup-keys';
// @ts-expect-error: a plain JavaScript tool, without types
import { compare, forEachReader, pressesByLayout } from '../tools/keyboard/compare.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { Hand } from '../tools/keyboard/hands.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { KEYBOARDS } from '../tools/keyboard/keyboards.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { NUMBERS, SOURCES, valuesOf } from '../tools/keyboard/numbers.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { HANDS, USUAL_READER, WAYS } from '../tools/keyboard/readers.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { reportPage } from '../tools/keyboard/report.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { faultsInDesign, outOfReach, simulate } from '../tools/keyboard/simulate.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { LAYOUTS, strokesFor } from '../tools/keyboard/strokes.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { DESIGNS as TODAY } from '../tools/keyboard/word-panel.mjs';

type Press = { move?: string; keys: string[]; shift?: boolean };
type Reader = Record<string, string>;

/** Enough to see that the comparison works. The tool itself makes a hundred. */
const FEW_TRIES = 5;

/** A design with one press for every word. */
const onePress = (press: Press, times = 1) => ({ id: 'one', name: 'One press', presses: [{ move: 'press', ...press }], steps: { markAndGoOn: Array(times).fill('press') } });
const strain = (press: Press, reader: Reader = {}, times = 1) => simulate(onePress(press, times), reader).builtUp as number;
const strokes = (key: string, layout: string, keyboard = 'laptop', claimed: string[] = []) => strokesFor({ keys: [key] }, { keyboard: KEYBOARDS[keyboard], layout, claimed });
const pressed = (key: string, layout: string) => strokes(key, layout).strokes.map((s: { pressed: string }) => s.pressed);

describe('where a key is in a layout', () => {
  it.each([
    ['Z', 'us', ['KeyZ']],
    ['Z', 'de', ['KeyY']],
    ['W', 'fr', ['KeyZ']],
    ['M', 'fr', ['Semicolon']],
    ['N', 'dvorak', ['KeyL']],
    ['N', 'ru', ['KeyN']],
    ['N', 'th', ['KeyN']],
    ['W', 'il', ['KeyW']],
    ['T', 'in', ['KeyT']],
  ])('%s on the %s layout', (key, layout, places) => {
    expect(pressed(key, layout)).toEqual(places);
  });

  it('+ is one key in Norway, and needs Shift in the US', () => {
    expect(strokes('+', 'no').strokes).toEqual([{ pressed: 'Minus' }]);
    expect(strokes('+', 'us').strokes).toEqual([{ held: 'ShiftLeft', pressed: 'Equal' }, { held: 'ShiftRight', pressed: 'Equal' }]);
  });

  it('a sign on a key that is used for something else is not a way to press it', () => {
    expect(strokes('+', 'ch', 'laptop', ['Shift+Digit1'])).toEqual({ strokes: [], taken: ['Digit1'] });
  });

  it('a digit is the same place in France, where it needs Shift to be typed', () => {
    expect(strokes('Digit2', 'fr').strokes).toEqual([{ pressed: 'Digit2' }]);
  });

  it('keyboards without a key press two others for it', () => {
    expect(strokes('Escape', 'us', 'tablet').strokes).toEqual([{ held: 'MetaLeft', pressed: 'Period' }, { held: 'MetaRight', pressed: 'Period' }]);
    expect(strokes('ArrowRight', 'us', 'small').strokes).toEqual([{ held: 'Fn', pressed: 'KeyL' }]);
  });
});

describe('the word panel as it is written down for the tool', () => {
  it('claims the presses that HiLight takes as levels, whatever sign they type', () => {
    const taken = Object.keys(LAYOUTS.us.keys).flatMap((code) =>
      [false, true].filter((shiftKey) => givesLevel({ code, key: '+', shiftKey } as KeyboardEvent)).map((shiftKey) => (shiftKey ? `Shift+${code}` : code)),
    );
    expect([...TODAY[0].claimed].sort()).toEqual(taken.sort());
  });

  it('has no faults', () => {
    for (const design of TODAY) expect(faultsInDesign(design)).toEqual([]);
  });

  it('works fully on every keyboard with a US layout', () => {
    for (const keyboard of Object.keys(KEYBOARDS)) for (const design of TODAY) expect(outOfReach(design, { keyboard })).toEqual([]);
  });
});

describe('the strain, for plain cases with a known answer', () => {
  it('two presses strain more than one', () => {
    expect(strain({ keys: ['KeyF'] }, {}, 2)).toBeGreaterThan(strain({ keys: ['KeyF'] }));
  });

  it('a key held with another strains more than the key alone', () => {
    expect(strain({ keys: ['Digit2'], shift: true })).toBeGreaterThan(strain({ keys: ['Digit2'] }));
  });

  it('one hand that goes to and fro between two keys strains more than two hands that each stay at one', () => {
    const design = { ...onePress({ keys: ['Digit2'] }), presses: [{ move: 'level', keys: ['Digit2'] }, { move: 'next', keys: ['ArrowRight'] }], steps: { markAndGoOn: ['level', 'next'] } };
    for (const way of ['rightOnMouse', 'leftOnMouse', 'leftOnly', 'rightOnly']) expect(simulate(design, { way }).builtUp).toBeGreaterThan(simulate(design).builtUp);
  });

  it('two hands strain no more than one of them', () => {
    for (const design of TODAY) for (const way of ['leftOnly', 'rightOnly']) expect(simulate(design).effortPerWord).toBeLessThanOrEqual(simulate(design, { way }).effortPerWord);
  });

  it('keys 17 and 19 mm apart come out nearly alike, as typists found them (Pereira et al. 2013)', () => {
    const narrow = strain({ keys: ['KeyR'] }, { keyboard: 'tablet' });
    expect(narrow / strain({ keys: ['KeyR'] })).toBeGreaterThan(0.9);
    expect(narrow / strain({ keys: ['KeyR'] })).toBeLessThan(1.1);
  });

  it('one hand cannot hold a key and press another further away than it can span', () => {
    const hand = new Hand('left', 'keys', { keyboard: KEYBOARDS.laptop, handMm: HANDS.usual, fingers: WAYS.leftOnly.fingers, numbers: valuesOf() });
    expect(hand.waysToDoBoth('ShiftLeft', 'ArrowRight')).toEqual([]);
    expect(hand.waysToDoBoth('ShiftLeft', 'Digit2').length).toBeGreaterThan(0);
  });

  it('leaves out the jobs that a reader has no key for, and names them', () => {
    const design = onePress({ keys: ['+'] });
    const withClose = { ...design, presses: [...design.presses, { move: 'close', keys: ['Escape'] }], steps: { ...design.steps, close: ['close'] } };
    expect(outOfReach(withClose, { layout: 'kana' })).toEqual(['press']);
    expect(simulate(withClose, { layout: 'kana' }).cannotDo).toEqual(['markAndGoOn', 'markKnownAndGoOn']);
  });

  it('gives an answer for every reader, and the same one every time', () => {
    for (const way of Object.keys(WAYS)) for (const hand of Object.keys(HANDS)) {
      const { builtUp } = simulate(TODAY[0], { way, hand });
      expect(builtUp).toBeGreaterThan(0);
      expect(simulate(TODAY[0], { way, hand }).builtUp).toBe(builtUp);
    }
  });
});

describe('the numbers', () => {
  it('each lies within its range, and a measured one names its study', () => {
    for (const [name, n] of Object.entries(NUMBERS) as [string, { value: number; low: number; high: number; kind: string; source?: string[] }][]) {
      expect(n.value >= n.low && n.value <= n.high, name).toBe(true);
      if (n.kind === 'measured') for (const source of n.source ?? ['none']) expect(SOURCES, name).toHaveProperty(source);
    }
  });

  it('refuses a number it does not know', () => {
    expect(() => valuesOf({ pressLode: 1 })).toThrow('pressLode');
  });
});

describe('comparing', () => {
  it('the first design is 100, and a design is neither easier nor harder than itself', () => {
    const twin = { ...TODAY[0], id: 'twin' };
    expect(compare([TODAY[0], twin]).map((r: { strain: number }) => r.strain)).toEqual([100, 100]);
    const { ways } = forEachReader([TODAY[0], twin], USUAL_READER, FEW_TRIES);
    for (const { cells } of ways) expect(cells[1]).toMatchObject({ strain: 100, sure: null });
  });

  it('finds that no key adds to lists on a Hindi keyboard, and that every other key works there and on a Thai one', () => {
    const missing = (id: string) => pressesByLayout(TODAY[0]).find((l: { layout: string }) => l.layout === id).presses.filter((p: { keys: number }) => p.keys === 0).map((p: { move: string }) => p.move);
    expect(missing('no')).toEqual([]);
    expect(missing('th')).toEqual([]);
    expect(missing('in')).toEqual(['add to lists']);
  });

  it('names what is wrong with a design', () => {
    expect(faultsInDesign({ presses: [{ move: 'a', keys: [] }], steps: { markAndGoOn: ['b'], fly: ['a'] } })).toEqual(['press "a" needs keys', '"markAndGoOn" uses "b", which is not among the presses', 'unknown job "fly"']);
  });

  it('writes a page with every design, and with names made safe', () => {
    const designs = [TODAY[0], { ...TODAY[1], name: '<b>N</b>' }];
    const page = reportPage({ designs, results: compare(designs), readers: forEachReader(designs, USUAL_READER, FEW_TRIES), reader: USUAL_READER });
    expect(page).toContain('&#60;b&#62;N');
    expect(page).not.toContain('<b>N');
    expect(page.match(/<svg/g)).toHaveLength(2);
  });
});
