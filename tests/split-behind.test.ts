/** Paragraphs away from the screen, split again after a correction, come on the page together (src/reader/split-behind.ts). */
import { describe, expect, it, vi } from 'vitest';
import { createSplitBehind } from '../src/reader/split-behind';

/** A page of paragraphs, and a turn that comes only when asked for: `turn()` lets one slice run. */
function setUp(count = 4) {
  const root = document.createElement('div');
  root.innerHTML = Array.from({ length: count }, (_, i) => `<p><span>${i}</span></p>`).join('');
  const blocks = [...root.children];
  const waiting: (() => void)[] = [];
  const turn = async () => {
    waiting.shift()?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const committed: number[] = [];
  const ended = vi.fn(() => void behind.finish());
  const behind = createSplitBehind({ slices: { budgetMs: 0, yieldTo: () => new Promise<void>((resolve) => waiting.push(resolve)) }, ended });
  const start = (which: Element[], texts = ['de']) => behind.start(which, texts, (i) => ({ commit: () => void committed.push(blocks.indexOf(which[i]!)) }));
  return { blocks, behind, committed, ended, start, turn };
}

const word = (block: Element) => block.querySelector('span')!;

describe('paragraphs split again away from the screen', () => {
  it('come on the page together, once all are ready', async () => {
    const { blocks, committed, start, turn, behind } = setUp();
    start(blocks.slice(2));
    await turn();
    expect(committed).toEqual([]);
    await turn();
    expect(committed).toEqual([2, 3]);
    expect(behind.job()).toBeNull();
  });

  it('are put on the page at once when asked for', () => {
    const { blocks, committed, start, behind } = setUp();
    start(blocks.slice(1));
    expect(behind.finish()).toBe(true);
    expect(committed).toEqual([1, 2, 3]);
    expect(behind.finish()).toBe(false);
  });

  it('are dropped, with the texts they were about, for a new start', async () => {
    const { blocks, committed, ended, start, turn, behind } = setUp();
    start(blocks.slice(2), ['de', 'la']);
    expect(behind.drop()).toEqual(['de', 'la']);
    await turn();
    expect(committed).toEqual([]);
    expect(ended).not.toHaveBeenCalled();
  });

  it('are in the way of a step only when it goes to or through one', () => {
    const { blocks, start, behind } = setUp();
    start([blocks[2]!]);
    const at = (i: number) => word(blocks[i]!);
    expect(behind.waitsBetween(at(0), at(1))).toBe(false);
    expect(behind.waitsBetween(at(1), at(2))).toBe(true);
    expect(behind.waitsBetween(at(1), at(3))).toBe(true);
    expect(behind.waitsBetween(at(3), at(1))).toBe(true);
    expect(behind.waitsBetween(at(2), at(2))).toBe(true);
    expect(behind.waitsBetween(at(3), at(3))).toBe(false);
  });
});
