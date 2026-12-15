// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { hasDefaultLevels } from '../src/app/level-purpose';

describe("the app's own levels", () => {
  it('are recognised by their ids and names', () => {
    expect(hasDefaultLevels(DEFAULT_LEVELS)).toBe(true);
  });

  it('are not the reader’s own names', () => {
    const own = DEFAULT_LEVELS.map((level) => (level.id === 1 ? { ...level, name: 'Practising' } : level));
    expect(hasDefaultLevels(own)).toBe(false);
  });
});
