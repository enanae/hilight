// A card kept in place is as tall as what it holds (Ane, 17 Dec: closing Add to your lists left the laptop card at the
// lists' height, with an empty band between the buttons and the levels). Its bottom, with the levels and ‹ Close ›,
// stays put; a step that closes gives its room back from the top.
import { describe, expect, it } from 'vitest';
import { keptCardFit } from '../src/app/components/popup-place';

const box = (top: number, bottom: number, left = 300, right = 700) => ({ top, bottom, left, right });
const area = box(0, 800, 0, 1280);
const room = box(60, 760, 0, 1280);

describe('a kept card', () => {
  // A card above its word, which sits at 600-620.
  const word = box(600, 620, 320, 380);
  const card = box(350, 580);

  it('grows upwards for a step that opens, its bottom staying put', () => {
    expect(keptCardFit(card, 290, word, room, area, true)).toEqual({ top: 290, maxHeight: 290, minHeight: 290 });
  });

  it('gives the room back when the step closes, from the top', () => {
    expect(keptCardFit(card, 230, word, room, area, true)).toEqual({ top: 350, maxHeight: 230, minHeight: 230 });
    expect(keptCardFit(card, 200, word, room, area, true)).toEqual({ top: 380, maxHeight: 200, minHeight: 200 });
  });

  it('opened near the top of the page, grows down by what did not fit above, when that keeps it clear of the word', () => {
    const under = box(100, 120, 320, 380);
    const high = box(140, 370);
    // Under its word, it may grow up only to just under the word: the rest of the 130 px more go below.
    const placed = keptCardFit(high, 360, under, room, area, true);
    expect(placed.maxHeight).toBe(360);
    expect(placed.top).toBeGreaterThan(under.bottom);
    expect(placed.top).toBeLessThan(high.top);
    expect(placed.top + placed.maxHeight).toBeGreaterThan(370);
  });

  it('kept after Next, never moves its bottom', () => {
    const under = box(100, 120, 320, 380);
    const high = box(140, 370);
    const placed = keptCardFit(high, 360, under, room, area, false);
    expect(placed.top + placed.maxHeight).toBe(370);
  });
});
