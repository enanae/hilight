/**
 * A change to many spans is painted from the screen on (crash red team, 21 Dec 2026: marking "la", 1,779 times in a
 * long chapter, held a phone at 4x slower for 0.6 s when every span was painted in one go).
 */
import { describe, expect, it } from 'vitest';
import { createLevelPainter, fromScreen } from '../src/reader/level-paint';

function section(count: number): HTMLElement[] {
  const root = document.createElement('div');
  const spans = Array.from({ length: count }, (_, i) => {
    const span = document.createElement('span');
    span.dataset.word = 'la';
    span.dataset.level = '0';
    span.dataset.i = String(i);
    return span;
  });
  root.append(...spans);
  return spans;
}

describe('fromScreen', () => {
  it('puts the spans from the first on screen first, then those above it, nearest first', () => {
    const spans = section(6);
    const shuffled = [spans[4]!, spans[0]!, spans[5]!, spans[2]!, spans[1]!, spans[3]!];
    expect(fromScreen(shuffled, spans[2]!).map((s) => s.dataset.i)).toEqual(['2', '3', '4', '5', '1', '0']);
  });

  it('keeps the order given without a first word on screen', () => {
    const spans = section(3);
    expect(fromScreen(spans, null)).toEqual(spans);
  });
});

describe('a change to many spans', () => {
  it('paints those near the screen at once and the rest over the next frames', async () => {
    const spans = section(1500);
    const turns: (() => void)[] = [];
    let painted = 0;
    const painter = createLevelPainter({
      spansOf: () => new Map([['la', spans]]),
      levelOf: () => 1,
      painted: () => painted++,
      firstOnScreen: () => spans[1000]!,
      slices: { yieldTo: () => new Promise<void>((resolve) => turns.push(resolve)), now: () => 0 },
    });
    painter.repaint(['la']);
    // The screen's spans now; none far above it yet.
    expect(spans.slice(1000, 1100).every((s) => s.dataset.level === '1')).toBe(true);
    expect(spans[0]!.dataset.level).toBe('0');
    expect(painted).toBe(0);
    while (turns.length > 0 || painter.job) {
      turns.shift()?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(spans.every((s) => s.dataset.level === '1')).toBe(true);
    expect(painted).toBe(1);
  });
});
