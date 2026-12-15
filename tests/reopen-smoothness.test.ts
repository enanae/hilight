/**
 * The work an opening does behind the book, kept from holding the page (12 Dec: lag after reopening the app):
 * a table's index made apart from the page and handed back, work that pauses only once its slice is spent, and a
 * repaint of a whole chapter that works out its words' levels in slices and can still be finished at once.
 */
import { describe, expect, it } from 'vitest';
import { indexFormTable, parseFormTable, tableFromIndex } from '../src/forms/table';
import { readTablesAside } from '../src/forms/index-aside';
import { createLevelPainter } from '../src/reader/level-paint';
import { slicePauses } from '../src/reader/slices';
import { SPANISH } from './fixtures/form-tables';

describe('a table read apart from the page', () => {
  it('answers as the table read in the page does, from its text and index alone', () => {
    const index = indexFormTable(SPANISH);
    // What a worker hands back: copies of the arrays, as a message carries them.
    const handed = tableFromIndex(SPANISH, { ...index, lines: index.lines.slice(), slots: index.slots.slice() });
    const here = parseFormTable(SPANISH);
    for (const word of ['fue', 'como', 'podía', 'casa', 'de', 'xyz', 'pod']) expect(handed.candidates(word)).toEqual(here.candidates(word));
    expect(handed.size).toEqual(here.size);
    expect(handed.formsOf('poder')).toEqual(here.formsOf('poder'));
  });

  it('is left to the page where there is no worker', async () => {
    expect(typeof Worker).toBe('undefined');
    expect(await readTablesAside([new Uint8Array([1, 2, 3])])).toBeNull();
  });
});

describe('slicePauses', () => {
  it('gives the browser a turn only once its slice is spent', async () => {
    let clock = 0;
    const pause = slicePauses(10, () => clock);
    clock = 9;
    expect(pause()).toBeUndefined();
    clock = 10;
    const turn = pause();
    expect(turn).toBeInstanceOf(Promise);
    await turn;
    // A new slice starts after the turn.
    expect(pause()).toBeUndefined();
  });
});

describe('a repaint of a whole chapter', () => {
  const page = (words: number) => {
    const spans = new Map<string, HTMLElement[]>();
    for (let i = 0; i < words; i++) {
      const span = document.createElement('span');
      span.dataset.word = `w${i}`;
      span.dataset.level = '0';
      spans.set(`w${i}`, [span]);
    }
    return spans;
  };

  it('works out its words’ levels in slices, not all at once', async () => {
    const spans = page(1000);
    let asked = 0;
    let painted = 0;
    const turns: (() => void)[] = [];
    let clock = 0;
    const painter = createLevelPainter({
      spansOf: () => spans,
      levelOf: () => {
        asked++;
        clock += 1;
        return 3;
      },
      painted: () => painted++,
      slices: { yieldTo: () => new Promise<void>((resolve) => turns.push(resolve)), now: () => clock },
    });
    painter.repaint([...spans.keys()]);
    expect(asked).toBe(0);
    turns.shift()!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(asked).toBeGreaterThan(0);
    expect(asked).toBeLessThan(1000);
    // A caller that needs every word now (settle) gets them painted at once.
    expect(painter.finish()).toBe(true);
    expect(asked).toBe(1000);
    expect([...spans.values()].every(([span]) => span!.dataset.level === '3')).toBe(true);
    expect(painter.job).toBeNull();
  });

  it('paints a change to a few words at once', () => {
    const spans = page(5);
    let painted = 0;
    const painter = createLevelPainter({ spansOf: () => spans, levelOf: () => 2, painted: () => painted++ });
    painter.repaint(['w1', 'w3']);
    expect(spans.get('w1')![0]!.dataset.level).toBe('2');
    expect(spans.get('w2')![0]!.dataset.level).toBe('0');
    expect(painted).toBe(1);
  });
});
