// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'hilight-low-panel-height';
const SHAPE = '375px 15px';

/** The module as a new visit starts it, with what was kept before. */
async function visit(kept: string | null = null) {
  vi.resetModules();
  localStorage.clear();
  if (kept !== null) localStorage.setItem(KEY, kept);
  return import('../src/app/foot-margin');
}

describe('the foot margin of a vertical page', () => {
  beforeEach(() => localStorage.clear());

  it('stays as it is from word to word once the tallest usual panel has been drawn', async () => {
    const { lowPanelDrawn, lowPanelHeight } = await visit();
    lowPanelDrawn({ height: 380, growth: 34, shape: SHAPE });
    expect(lowPanelHeight.value).toBe(414);
    for (const height of [340, 372, 414]) {
      lowPanelDrawn({ height, growth: 0, shape: SHAPE });
      expect(lowPanelHeight.value).toBe(414);
    }
  });

  it('is not changed for a panel a few px taller, which still covers no text', async () => {
    const { lowPanelDrawn, lowPanelHeight } = await visit(`380 ${SHAPE}`);
    lowPanelDrawn({ height: 386, growth: 0, shape: SHAPE });
    expect(lowPanelHeight.value).toBe(380);
  });

  it('is taller for a panel with a phrase that does not fit, until the next word, and does not keep that height', async () => {
    const { lowPanelDrawn, lowPanelHeight } = await visit(`382 ${SHAPE}`);
    lowPanelDrawn({ height: 384, growth: null, shape: SHAPE });
    expect(lowPanelHeight.value).toBe(382);
    lowPanelDrawn({ height: 492, growth: null, shape: SHAPE });
    expect(lowPanelHeight.value).toBe(492);
    expect(localStorage.getItem(KEY)).toBe(`382 ${SHAPE}`);
    lowPanelDrawn({ height: 340, growth: 34, shape: SHAPE });
    expect(lowPanelHeight.value).toBe(382);
  });

  it('is measured anew at another text size, also when it is lower', async () => {
    const { lowPanelDrawn, lowPanelHeight } = await visit('460 375px 20px');
    lowPanelDrawn({ height: 380, growth: 0, shape: SHAPE });
    expect(lowPanelHeight.value).toBe(380);
  });

  it('reads the height an earlier version kept alone, and measures it anew at the first word', async () => {
    const { lowPanelDrawn, lowPanelHeight } = await visit('484');
    expect(lowPanelHeight.value).toBe(484);
    lowPanelDrawn({ height: 382, growth: 0, shape: SHAPE });
    expect(lowPanelHeight.value).toBe(382);
  });
});
