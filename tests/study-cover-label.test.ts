/** Settings, Opening a word: the label of "Cover the definition of … words" names the reader's own levels (promise F-033). */
import { describe, expect, it } from 'vitest';
import { coverLabel } from '../src/app/components/settings/OpeningPage';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';

describe('Cover the definition of … words (F-033)', () => {
  it('says Learning with the levels HiLight starts with', () => {
    expect(coverLabel(DEFAULT_LEVELS, new Set())).toBe('Cover the definition of Learning words');
  });

  it('names every level on the path between Unknown and Known, as the reader named them', () => {
    const config = [
      DEFAULT_LEVELS[0]!,
      { id: 1, name: 'New', color: 'amber', style: 'highlight' },
      { id: 3, name: 'Familiar', color: 'blue', style: 'highlight' },
      { id: 4, name: 'Parked', color: 'grey', style: 'highlight' },
      DEFAULT_LEVELS[2]!,
    ] as LevelConfig;
    expect(coverLabel(config, new Set())).toBe('Cover the definition of New, Familiar and Parked words');
    // A level off the path is not covered, so it is not named.
    expect(coverLabel(config, new Set([4]))).toBe('Cover the definition of New and Familiar words');
  });
});
