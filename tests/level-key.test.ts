import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { forgetLevelKey, KEY_UNTIL, levelKeyShown } from '../src/app/level-key';

describe('the key under the levels (study D3-A)', () => {
  afterEach(forgetLevelKey);

  it('shows for a reader with few words and the app’s own levels', () => {
    expect(levelKeyShown(DEFAULT_LEVELS, 0)).toBe(true);
  });

  it('does not show once the reader has saved enough words', () => {
    expect(levelKeyShown(DEFAULT_LEVELS, KEY_UNTIL)).toBe(false);
  });

  it('does not show with the reader’s own level names', () => {
    const own = DEFAULT_LEVELS.map((level) => (level.id === 1 ? { ...level, name: 'Practising' } : level));
    expect(levelKeyShown(own, 0)).toBe(false);
  });

  it('keeps its first answer for the whole visit, so the band never changes height while marking', () => {
    expect(levelKeyShown(DEFAULT_LEVELS, KEY_UNTIL - 1)).toBe(true);
    expect(levelKeyShown(DEFAULT_LEVELS, KEY_UNTIL + 5)).toBe(true);
  });
});
