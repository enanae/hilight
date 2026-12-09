import { describe, expect, it } from 'vitest';
import { nearestSample, stretchCounts, tickHeight } from '../src/app/components/sort/SortBar';
import { samplesOf } from '../src/app/sort';
import { BAR_STRETCHES } from '../src/pile/pile';

/** Sort's bar of where a word is met (R21 C): one row of ticks, and a sentence for each stretch to drag to. */
describe('the bar of where a word is met', () => {
  it('counts the places in each stretch, so a word met often is one row of taller ticks, not two rows of dots', () => {
    const counts = stretchCounts([0.1, 0.101, 0.102, 0.103, 0.9, 1]);
    expect(counts).toHaveLength(BAR_STRETCHES);
    expect(counts[4]).toBe(4);
    expect(counts[36]).toBe(1);
    expect(counts[39]).toBe(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(6);
    expect(tickHeight(1)).toBeLessThan(tickHeight(4));
    expect(tickHeight(500)).toBe(14);
  });

  it('keeps one sentence for each stretch, the card’s own in its stretch', () => {
    const own = { at: 0.42, sentence: 'own' };
    const samples = samplesOf(
      [
        { at: 0.1, sentence: 'a' },
        { at: 0.101, sentence: 'b' },
        { at: 0.4, sentence: 'c' },
        own,
        { at: 0.9, sentence: 'd' },
      ],
      own,
    );
    expect(samples.map((s) => s.sentence)).toEqual(['a', 'own', 'd']);
  });

  it('finds the sentence whose tick is nearest the finger', () => {
    const samples = [{ at: 0.1 }, { at: 0.5 }, { at: 0.9 }];
    expect(nearestSample(samples, 0.62)).toBe(1);
    expect(nearestSample(samples, 0.99)).toBe(2);
    expect(nearestSample(samples, 0)).toBe(0);
  });
});
