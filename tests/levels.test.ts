// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  addLevel,
  isGivenName,
  DEFAULT_LEVELS,
  displayLevel,
  isDefaultLevels,
  migrateUnderlineSwitch,
  unknownIsMarked,
  withUnknownMark,
  levelRank,
  moveLevel,
  nextLevel,
  parseLevels,
  removeLevel,
  updateLevel,
  type LevelConfig,
} from '../src/levels/config';
import { contrastRatio, levelsCss } from '../src/levels/marks';
import { conversionEntries } from '../src/vocab/convert';
import type { Level } from '../src/types';

const L = (id: Level, name: string, color: string, style: string) => ({ id, name, color, style });
const unknown = L(0, 'Unknown', 'violet', 'underline');
const known = L(2, 'Known', 'green', 'none');
const FOUR: LevelConfig = parseLevels([unknown, L(1, 'Learning', 'amber', 'highlight'), L(3, 'Useful nouns', '#c2185b', 'text'), known]);
const SIX: LevelConfig = parseLevels([
  unknown,
  L(1, 'Learning', 'amber', 'highlight'),
  L(3, 'Useful nouns', '#c2185b', 'text'),
  L(4, 'Almost', 'blue', 'highlight'),
  L(5, 'Tricky', 'red', 'underline'),
  known,
]);

describe('parsing a stored configuration', () => {
  it('gives the default for garbage', () => {
    for (const value of [null, undefined, 'x', 3, {}, [], [unknown], [known, unknown], [unknown, unknown, known]]) {
      expect(parseLevels(value), JSON.stringify(value)).toBe(DEFAULT_LEVELS);
    }
  });

  it('accepts unknown and known alone, and up to four levels between', () => {
    expect(parseLevels([unknown, known])).toHaveLength(2);
    expect(SIX).toHaveLength(6);
    expect(parseLevels([...SIX.slice(0, -1), L(1, 'x', 'teal', 'text'), known])).toBe(DEFAULT_LEVELS);
  });

  it('refuses too many levels, duplicate ids, missing unknown or known and ids out of range', () => {
    const middle = [1, 3, 4, 5].map((id) => L(id as Level, `L${id}`, 'blue', 'text'));
    expect(parseLevels([unknown, ...middle, L(1, 'again', 'blue', 'text'), known])).toBe(DEFAULT_LEVELS);
    expect(parseLevels([unknown, L(3, 'a', 'blue', 'text'), L(3, 'b', 'teal', 'text'), known])).toBe(DEFAULT_LEVELS);
    expect(parseLevels([L(1, 'a', 'blue', 'text'), known])).toBe(DEFAULT_LEVELS);
    expect(parseLevels([unknown, L(1, 'a', 'blue', 'text')])).toBe(DEFAULT_LEVELS);
    expect(parseLevels([unknown, L(6 as Level, 'a', 'blue', 'text'), known])).toBe(DEFAULT_LEVELS);
    expect(parseLevels([unknown, L(2, 'a', 'blue', 'text'), known])).toBe(DEFAULT_LEVELS);
  });

  it('refuses bad colours and styles, and accepts "no mark" on any level', () => {
    for (const color of ['purple', '#fff', '#12345g', 'rgb(1,2,3)', 7]) {
      expect(parseLevels([unknown, L(1, 'a', color as string, 'text'), known]), String(color)).toBe(DEFAULT_LEVELS);
    }
    expect(parseLevels([unknown, L(1, 'a', 'blue', 'bold'), known])).toBe(DEFAULT_LEVELS);
    expect(parseLevels([unknown, L(1, 'a', 'blue', 'none'), known])[1]!.style).toBe('none');
    expect(parseLevels([L(0, 'a', 'blue', 'none'), known])[0]!.style).toBe('none');
    expect(parseLevels([unknown, L(2, 'Known', 'blue', 'underline')])[1]!.style).toBe('underline');
  });

  it('trims names, cuts them at 24 characters, gives an empty one its default, and lower-cases a hex colour', () => {
    const parsed = parseLevels([L(0, '   ', 'violet', 'underline'), L(1, '  Useful nouns for the kitchen and garden ', '#ABCDEF', 'text'), known]);
    expect(parsed[0]!.name).toBe('Unknown');
    expect(parsed[1]!.name).toBe('Useful nouns for the kit');
    expect(parsed[1]!.color).toBe('#abcdef');
  });

  it('the default is unknown underlined in violet, Learning tinted amber, known plain', () => {
    expect(DEFAULT_LEVELS).toEqual([unknown, L(1, 'Learning', 'amber', 'highlight'), known]);
    expect(isDefaultLevels(parseLevels(JSON.parse(JSON.stringify(DEFAULT_LEVELS))))).toBe(true);
  });
});

describe('the order', () => {
  it('a tap cycles through the configured order and back to unknown', () => {
    const cycle = (config: LevelConfig) => {
      const seen: Level[] = [0];
      for (let i = 0; i < config.length; i++) seen.push(nextLevel(config, seen.at(-1)!));
      return seen;
    };
    expect(cycle(DEFAULT_LEVELS)).toEqual([0, 1, 2, 0]);
    expect(cycle(parseLevels([unknown, known]))).toEqual([0, 2, 0]);
    expect(cycle(FOUR)).toEqual([0, 1, 3, 2, 0]);
    expect(cycle(SIX)).toEqual([0, 1, 3, 4, 5, 2, 0]);
    expect(cycle(moveLevel(SIX, 5, -1))).toEqual([0, 1, 3, 5, 4, 2, 0]);
  });

  it('shows an id the configuration lacks as the nearest lower level, never known', () => {
    expect(displayLevel(DEFAULT_LEVELS, 4)).toBe(1);
    expect(displayLevel(DEFAULT_LEVELS, 3)).toBe(1);
    expect(displayLevel(parseLevels([unknown, known]), 1)).toBe(0);
    expect(displayLevel(parseLevels([unknown, known]), 5)).toBe(0);
    expect(displayLevel(FOUR, 5)).toBe(3);
    expect(displayLevel(FOUR, 4)).toBe(3);
    // Cycled from where it is shown.
    expect(nextLevel(DEFAULT_LEVELS, 4)).toBe(2);
    expect(levelRank(FOUR, 5)).toBe(2);
  });

  it('moves a level only among the reader-defined ones, keeping ids', () => {
    expect(moveLevel(FOUR, 1, -1)).toBe(FOUR);
    expect(moveLevel(FOUR, 3, 1)).toBe(FOUR);
    expect(moveLevel(FOUR, 0, 1)).toBe(FOUR);
    expect(moveLevel(FOUR, 3, -1).map((l) => l.id)).toEqual([0, 3, 1, 2]);
  });

  it('adds before known with a free id (one no word has where possible), a free colour and a new name; at most four', () => {
    const added = addLevel(FOUR);
    expect(added.map((l) => l.id)).toEqual([0, 1, 3, 4, 2]);
    expect(added[3]).toEqual({ id: 4, name: 'New level', color: 'blue', style: 'highlight' });
    expect(addLevel(FOUR, new Set<Level>([4])).map((l) => l.id)).toEqual([0, 1, 3, 5, 2]);
    expect(addLevel(SIX)).toBe(SIX);
    expect(removeLevel(FOUR, 0)).toBe(FOUR);
    expect(removeLevel(FOUR, 2)).toBe(FOUR);
    expect(removeLevel(FOUR, 3).map((l) => l.id)).toEqual([0, 1, 2]);
  });

  it('renames and restyles, refusing a change that is not allowed', () => {
    expect(updateLevel(FOUR, 3, { name: '  Kitchen ' })[2]!.name).toBe('Kitchen');
    expect(updateLevel(FOUR, 3, { style: 'none' })[2]!.style).toBe('none');
    expect(updateLevel(FOUR, 2, { style: 'text', color: '#123456' })[3]).toEqual({ id: 2, name: 'Known', color: '#123456', style: 'text' });
  });

  it('a conversion keeps the level further along the order', () => {
    const plan = [{ from: { word: 'a', level: 3 as Level }, to: 'b' }];
    // Under FOUR, 3 comes after 1: it wins over b's 1. Under the numbers alone it would too, but known (2) must win over 3.
    expect(conversionEntries(plan, [{ word: 'a', level: 3 }, { word: 'b', level: 1 }], (l) => levelRank(FOUR, l))).toContainEqual({ word: 'b', level: 3 });
    expect(conversionEntries(plan, [{ word: 'a', level: 3 }, { word: 'b', level: 2 }], (l) => levelRank(FOUR, l))).toEqual([{ word: 'a', level: 0 }]);
  });
});

describe('the generated stylesheet', () => {
  const rule = (css: string, id: number) => new RegExp(`\\[data-level='${id}'\\] \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  const prop = (block: string, name: string) => new RegExp(`${name}: ([^;]+);`).exec(block)?.[1];

  it('has a rule for every id that can be stored', () => {
    const css = levelsCss(DEFAULT_LEVELS);
    for (const id of [0, 1, 2, 3, 4, 5]) expect(rule(css, id), String(id)).not.toBe('');
  });

  it('draws each style with its own properties, and nothing for "no mark"', () => {
    const css = levelsCss(FOUR);
    const line = rule(css, 0);
    expect(prop(line, '--mark-decoration')).toBe('underline');
    expect(prop(line, '--mark-line')).toBe('var(--mark-violet-line)');
    expect(prop(line, '--mark-tint-image')).toBe('none');
    expect(prop(line, '--mark-text')).toBe('initial');
    const tint = rule(css, 1);
    expect(prop(tint, '--mark-decoration')).toBe('none');
    expect(prop(tint, '--mark-tint-image')).toBe('linear-gradient(var(--mark-amber-tint), var(--mark-amber-tint))');
    expect(prop(tint, '--mark-edge-image')).toBe('linear-gradient(var(--mark-amber-text), var(--mark-amber-text))');
    expect(prop(tint, '--mark-cap-left-image')).toBe('radial-gradient(farthest-side at 100% 50%, var(--mark-amber-tint) calc(100% - 0.6px), transparent)');
    expect(prop(tint, '--mark-cap-bottom-image')).toBe('radial-gradient(farthest-side at 50% 0, var(--mark-amber-tint) calc(100% - 0.6px), transparent)');
    expect(prop(line, '--mark-cap-right-image')).toBe('none');
    const text = rule(css, 3);
    expect(prop(text, '--mark-text')).toBe('#c2185b');
    expect(prop(text, '--mark-line-image')).toBe('none');
    expect(prop(text, '--level-text')).toBe('#c2185b');
    const none = rule(css, 2);
    expect(prop(none, '--mark-decoration')).toBe('none');
    expect(prop(none, '--mark-tint-image')).toBe('none');
    expect(prop(none, '--mark-forced-line')).toBe('none');
  });

  it('mixes a custom colour\'s tint with the page colour', () => {
    const css = levelsCss(parseLevels([unknown, L(1, 'a', '#336699', 'highlight'), known]));
    expect(prop(rule(css, 1), '--mark-tint-image')).toBe('linear-gradient(color-mix(in srgb, #336699 30%, var(--bg)), color-mix(in srgb, #336699 30%, var(--bg)))');
  });

  it('gives an id the configuration lacks the rule of the level it is shown as', () => {
    const css = levelsCss(FOUR);
    expect(rule(css, 5)).toBe(rule(css, 3));
    expect(rule(css, 4)).toBe(rule(css, 3));
  });

  it('tells levels apart in forced colours by their place: solid, double, dashed, wavy, dotted', () => {
    const css = levelsCss(SIX);
    const styles = SIX.slice(0, -1).map((l) => prop(rule(css, l.id), '--mark-forced-style'));
    expect(styles).toEqual(['solid', 'double', 'dashed', 'wavy', 'dotted']);
    expect(prop(rule(css, 0), '--mark-forced-colour')).toBe('CanvasText');
    expect(prop(rule(css, 1), '--mark-forced-colour')).toBe('Highlight');
    expect(prop(rule(css, 1), '--mark-forced-width')).toBe('2px');
  });
});

describe('the contrast of a custom colour used as text', () => {
  it('is measured against the page', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#c2185b', '#fbfaf7')!).toBeGreaterThan(4.5);
    expect(contrastRatio('#c2185b', '#141416')!).toBeLessThan(4.5);
    expect(contrastRatio('rgb(20, 20, 22)', '#ffff00')!).toBeGreaterThan(4.5);
    expect(contrastRatio('nonsense', '#ffffff')).toBeNull();
  });
});

describe('the old switch "Underline unknown words"', () => {
  it('turned off gives Unknown "No mark" and changes nothing else', () => {
    const custom: LevelConfig = [
      { id: 0, name: 'New', color: 'blue', style: 'highlight' },
      { id: 1, name: 'Nouns', color: '#c2185b', style: 'text' },
      { id: 2, name: 'Known', color: 'green', style: 'none' },
    ];
    const migrated = migrateUnderlineSwitch(custom, 'off');
    expect(migrated[0]).toEqual({ id: 0, name: 'New', color: 'blue', style: 'none' });
    expect(migrated.slice(1)).toEqual(custom.slice(1));
    expect(unknownIsMarked(migrated)).toBe(false);
    expect(migrateUnderlineSwitch(DEFAULT_LEVELS, 'off')[0]!.style).toBe('none');
  });

  it('is a no-op the second time, and when the switch was on, absent or not understood', () => {
    const once = migrateUnderlineSwitch(DEFAULT_LEVELS, 'off');
    expect(migrateUnderlineSwitch(once, 'off')).toBe(once);
    for (const stored of ['on', null, undefined, 'sideways']) expect(migrateUnderlineSwitch(DEFAULT_LEVELS, stored)).toBe(DEFAULT_LEVELS);
  });

  it('turned back on gives Unknown its default style', () => {
    const off = withUnknownMark(DEFAULT_LEVELS, false);
    expect(unknownIsMarked(off)).toBe(false);
    expect(withUnknownMark(off, true)).toEqual(DEFAULT_LEVELS);
    expect(withUnknownMark(DEFAULT_LEVELS, true)).toBe(DEFAULT_LEVELS);
  });
});

it('tells the name HiLight gives a new level from the reader\'s own', () => {
  const twoAdded = addLevel(addLevel(DEFAULT_LEVELS));
  expect(twoAdded.map((level) => isGivenName(level.name))).toEqual([false, false, true, true, false]);
  expect(isGivenName('New level words')).toBe(false);
});
