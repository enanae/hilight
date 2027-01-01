import { describe, expect, it } from 'vitest';
import { joinLevels } from '../src/vocab/join-levels';
import { KNOWN, type Level } from '../src/types';

const LEARNING = 1 as Level;
const FAMILIAR = 2 as Level;
/** The reader's order: Learning, Familiar, Known. */
const rank = (level: Level) => [0, LEARNING, FAMILIAR, KNOWN].indexOf(level);

const join = (levels: Record<string, Level>, dates: Record<string, number> = {}) =>
  joinLevels('niño', Object.keys(levels).filter((word) => word !== 'niño'), new Map(Object.entries(levels)), new Map(Object.entries(dates)), rank);

describe('one level for the forms of a word', () => {
  it('says nothing to the reader when every form had the same level', () => {
    expect(join({ niños: LEARNING, niñas: LEARNING })).toEqual({ level: LEARNING, changed: undefined, merge: null });
  });

  it('is the level the reader set last, even when another is further along', () => {
    const joined = join({ niño: KNOWN, niños: LEARNING }, { niño: 100, niños: 200 });
    expect(joined.level).toBe(LEARNING);
    expect(joined.changed).toBe(200);
    expect(joined.merge).toEqual({ word: 'niño', level: LEARNING, before: [{ word: 'niño', level: KNOWN, changed: 100 }, { word: 'niños', level: LEARNING, changed: 200 }], forms: ['niños'], kept: 'set' });
  });

  it('is never a level without a date where another has one', () => {
    expect(join({ niño: KNOWN, niños: LEARNING }, { niños: 200 }).level).toBe(LEARNING);
  });

  it('is the one further along when none has a date, and an undo gives each its own level back', () => {
    const joined = join({ niño: LEARNING, niños: KNOWN, niñas: FAMILIAR });
    expect(joined.level).toBe(KNOWN);
    expect(joined.merge).toEqual({ word: 'niño', level: KNOWN, before: [{ word: 'niño', level: LEARNING }, { word: 'niños', level: KNOWN }, { word: 'niñas', level: FAMILIAR }], forms: ['niños', 'niñas'], kept: 'further' });
  });

  it('keeps a date of the dictionary form that has no level any more', () => {
    expect(join({ niños: LEARNING }, { niño: 300, niños: 200 })).toEqual({ level: LEARNING, changed: 300, merge: null });
  });
});
