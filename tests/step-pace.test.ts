import { describe, expect, it } from 'vitest';
import { createStepPace, FEWEST_AHEAD, MOST_AHEAD } from '../src/app/step-pace';

describe('the pace of stepping', () => {
  it('looks two words ahead at reading pace, and is not quick', () => {
    const pace = createStepPace();
    [0, 1500, 3000, 4500].forEach((t) => pace.moved(t));
    expect(pace.wordsAhead(4600)).toBe(FEWEST_AHEAD);
    expect(pace.quick(4600)).toBe(false);
  });

  it('looks as far ahead as the reader passes in a lookup, and one more, up to the most', () => {
    const pace = createStepPace();
    [0, 300, 600, 900].forEach((t) => pace.moved(t));
    expect(pace.wordsAhead(950)).toBe(4);
    expect(pace.quick(950)).toBe(true);
    const fast = createStepPace();
    [0, 100, 200, 300, 400].forEach((t) => fast.moved(t));
    expect(fast.wordsAhead(450)).toBe(MOST_AHEAD);
  });

  it('starts again after a pause', () => {
    const pace = createStepPace();
    [0, 100, 200].forEach((t) => pace.moved(t));
    expect(pace.quick(5000)).toBe(false);
    pace.moved(5000);
    expect(pace.wordsAhead(5050)).toBe(FEWEST_AHEAD);
  });
});
